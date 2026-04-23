import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase-server";
import { analytics } from "@/lib/analytics-client";
import { logAudit } from "@/lib/session";

const RunSchema = z.object({
  type: z.enum(["drift", "fairness", "explainability", "llm_eval"]),
  baseline_dataset_id: z.string().uuid().nullable().optional(),
  current_dataset_id: z.string().uuid(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: modelId } = await params;
  const supabase = await createClient();
  const admin = createServiceClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parse = RunSchema.safeParse(await req.json().catch(() => null));
  if (!parse.success) {
    return NextResponse.json({ error: "validation", details: parse.error.flatten() }, { status: 400 });
  }
  const { type, baseline_dataset_id, current_dataset_id } = parse.data;

  const { data: model } = await supabase
    .from("models")
    .select("*")
    .eq("id", modelId)
    .maybeSingle();
  if (!model) return NextResponse.json({ error: "model not found" }, { status: 404 });

  // Fetch datasets so we know their storage paths and schemas
  const { data: datasets } = await supabase
    .from("datasets")
    .select("id, storage_path, schema_json")
    .in("id", [baseline_dataset_id, current_dataset_id].filter(Boolean) as string[]);

  const findDs = (id: string | null | undefined) => datasets?.find((d) => d.id === id);
  const currentDs = findDs(current_dataset_id);
  if (!currentDs?.storage_path) return NextResponse.json({ error: "current dataset missing" }, { status: 400 });

  // Create the analysis row (pending)
  const { data: analysis, error: insErr } = await supabase
    .from("analyses")
    .insert({
      organization_id: model.organization_id,
      model_id: modelId,
      analysis_type: type,
      baseline_dataset_id: baseline_dataset_id ?? null,
      current_dataset_id,
      status: "running",
      started_at: new Date().toISOString(),
      created_by: user.id,
    })
    .select("*")
    .single();
  if (insErr || !analysis) return NextResponse.json({ error: insErr?.message ?? "insert failed" }, { status: 500 });

  // Signed URLs for the analytics service
  async function signUrl(path: string) {
    const { data, error } = await admin.storage.from("datasets").createSignedUrl(path, 600);
    if (error || !data) throw new Error(`sign failed: ${error?.message}`);
    return data.signedUrl;
  }

  try {
    const currentUrl = await signUrl(currentDs.storage_path);

    let result;
    if (type === "drift") {
      const baselineDs = findDs(baseline_dataset_id);
      if (!baselineDs?.storage_path) throw new Error("baseline dataset missing");
      const baselineUrl = await signUrl(baselineDs.storage_path);

      // Infer feature columns: numeric columns from the baseline schema
      type SchemaCol = { name: string; dtype?: string };
      const baselineSchema = (baselineDs.schema_json ?? []) as SchemaCol[];
      const featureNames = baselineSchema
        .map((c) => c.name)
        .filter((n) => !["score", "prediction", "prediction_probability", "approved", "outcome", "label", "applicant_id"].includes(n))
        .filter((n) => !(model.protected_attributes as string[])?.includes(n));

      result = await analytics.drift({
        baseline_url: baselineUrl,
        current_url: currentUrl,
        feature_names: featureNames.length > 0 ? featureNames : undefined,
      });
    } else if (type === "fairness") {
      const favorableRaw = model.favorable_outcome;
      const favorable = favorableRaw === "1" || favorableRaw === "true" ? 1 : favorableRaw;
      result = await analytics.fairness({
        dataset_url: currentUrl,
        protected_attributes: (model.protected_attributes ?? []) as string[],
        outcome_column: "approved",
        score_column: "score",
        favorable,
      });
    } else if (type === "explainability") {
      type SchemaCol = { name: string; dtype?: string };
      const schema = (currentDs.schema_json ?? []) as SchemaCol[];
      const featureNames = schema
        .map((c) => c.name)
        .filter((n) => !["score", "prediction", "approved", "outcome", "label", "applicant_id"].includes(n))
        .filter((n) => !(model.protected_attributes as string[])?.includes(n));
      result = await analytics.explainability({
        dataset_url: currentUrl,
        feature_names: featureNames,
        outcome_column: "approved",
        sample_size: 500,
      });
    } else {
      result = await analytics.llmEvals({ dataset_url: currentUrl });
    }

    const verdict = (result.results as { overall_verdict?: string })?.overall_verdict ?? null;

    await supabase
      .from("analyses")
      .update({
        status: result.status === "completed" ? "completed" : "failed",
        results: result.results,
        verdict,
        error_message: result.error ?? null,
        completed_at: new Date().toISOString(),
      })
      .eq("id", analysis.id);

    await logAudit({
      orgId: model.organization_id,
      userId: user.id,
      userEmail: user.email,
      action: `analysis.${type}`,
      entityType: "analysis",
      entityId: analysis.id,
      changes: { verdict },
    });

    return NextResponse.json({ analysisId: analysis.id, verdict });
  } catch (err) {
    await supabase
      .from("analyses")
      .update({
        status: "failed",
        error_message: err instanceof Error ? err.message : String(err),
        completed_at: new Date().toISOString(),
      })
      .eq("id", analysis.id);
    return NextResponse.json({ error: err instanceof Error ? err.message : "unknown" }, { status: 502 });
  }
}
