import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase-server";
import { logAudit } from "@/lib/session";

/**
 * POST /api/models/:id/reports
 * Generates an SR 11-7 validation report using Claude, grounded in the model's
 * analysis history. Returns a markdown document and persists a report row.
 */

const SYSTEM_PROMPT = `You draft SR 11-7 model validation reports and fair-lending analyses for banks and fintech lenders.

Structure every validation report in this canonical SR 11-7 shape:

# Model Validation Report — [Model name]

## 1. Executive Summary
A 3-5 sentence summary of the model's purpose, the validation verdict, and any material findings.

## 2. Model Description
- Purpose and business use
- Model type (classification/regression/LLM)
- Lifecycle status
- Risk tier and rationale

## 3. Conceptual Soundness
Briefly address theoretical approach and input selection based on the protected attributes, feature list, and business use provided.

## 4. Ongoing Monitoring
Summarize drift findings. Cite specific PSI values for the worst-drifting features. State the threshold convention (PSI 0.10 / 0.25) and verdict.

## 5. Outcomes Analysis — Fair Lending
Summarize AIR and SMD findings across protected groups. State the four-fifths rule threshold. Call out any AIR < 0.80 explicitly.

## 6. Explainability / Adverse Action
Summarize SHAP global importance and identify the top principal reasons used in denial decisions for Reg B §1002.9 purposes.

## 7. LLM-Specific Risks (if applicable)
Report hallucination, jailbreak, and PII-leakage rates if an LLM eval was run.

## 8. Recommendations
Concrete next steps. Tier recommendations by severity (Immediate / Near-term / Monitor).

## 9. Attestation
End with: "This validation report was prepared with the assistance of Parallel AI and reviewed by [MODEL OWNER]. Prepared on [DATE]. This document is assistive analytical documentation, not legal or compliance advice."

Rules:
- Be specific — use actual numbers from the analyses provided.
- Do NOT invent metrics.
- Keep language formal and defensible.
- Use markdown.`;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: modelId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data: model } = await supabase
    .from("models")
    .select("*")
    .eq("id", modelId)
    .maybeSingle();
  if (!model) return NextResponse.json({ error: "not found" }, { status: 404 });

  // Pull the most recent analyses for this model
  const { data: analyses } = await supabase
    .from("analyses")
    .select("analysis_type, verdict, results, created_at")
    .eq("model_id", modelId)
    .eq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(10);

  // Pull datasets for context
  const { data: datasets } = await supabase
    .from("datasets")
    .select("name, kind, row_count, column_count")
    .eq("model_id", modelId);

  const context = {
    model: {
      name: model.name,
      description: model.description,
      business_use: model.business_use,
      tier: model.tier,
      status: model.status,
      model_type: model.model_type,
      protected_attributes: model.protected_attributes,
      compliance_regimes: model.compliance_regimes,
      owner: model.owner_name,
    },
    datasets: datasets ?? [],
    analyses: (analyses ?? []).map((a) => ({
      type: a.analysis_type,
      verdict: a.verdict,
      run_at: a.created_at,
      results: summarizeResults(a.analysis_type, a.results),
    })),
  };

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-6-20250929",
    max_tokens: 4000,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `Draft the full SR 11-7 validation report for this model using the data below.

Today's date: ${new Date().toISOString().slice(0, 10)}
Prepared by: ${user.email}

# Inputs

\`\`\`json
${JSON.stringify(context, null, 2)}
\`\`\`

Produce the complete report now.`,
      },
    ],
  });

  const markdown = response.content
    .filter((b) => b.type === "text")
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("\n");

  const { data: report, error: insErr } = await supabase
    .from("reports")
    .insert({
      organization_id: model.organization_id,
      model_id: modelId,
      report_type: "sr_11_7_validation",
      title: `SR 11-7 Validation — ${model.name}`,
      status: "draft",
      content_markdown: markdown,
      generated_by: user.id,
    })
    .select("*")
    .single();

  if (insErr || !report) {
    return NextResponse.json({ error: insErr?.message ?? "failed" }, { status: 500 });
  }

  await logAudit({
    orgId: model.organization_id,
    userId: user.id,
    userEmail: user.email,
    action: "report.generate",
    entityType: "report",
    entityId: report.id,
    changes: { model: model.name, type: "sr_11_7_validation" },
  });

  return NextResponse.json({ report });
}

/** Trim result payloads so we don't blow the Claude context budget. */
function summarizeResults(type: string, results: Record<string, unknown>): unknown {
  if (!results) return null;
  const r = results as Record<string, unknown>;

  if (type === "drift") {
    const features = (r.features as Array<Record<string, unknown>>) ?? [];
    return {
      overall_verdict: r.overall_verdict,
      worst_psi: r.worst_psi,
      n_features_failed: r.n_features_failed,
      n_features_warned: r.n_features_warned,
      top_drifted: features.slice(0, 5).map((f) => ({
        feature: f.feature, psi: f.psi, verdict: f.verdict,
      })),
      score_drift: r.score_drift,
    };
  }
  if (type === "fairness") {
    return {
      overall_verdict: r.overall_verdict,
      by_attribute: (r.by_attribute as Array<Record<string, unknown>>)?.map((a) => ({
        attribute: a.protected_attribute,
        reference_group: a.reference_group,
        verdict: a.overall_verdict,
        groups: (a.groups as Array<Record<string, unknown>>)?.map((g) => ({
          group: g.group,
          n: g.n,
          approval_rate: g.approval_rate,
          air: g.air,
          smd: g.smd,
          verdict: g.verdict,
        })),
      })),
    };
  }
  if (type === "explainability") {
    return {
      n_samples: r.n_samples_explained,
      top_features: (r.global_importance as Array<Record<string, unknown>>)?.slice(0, 6),
      adverse_reasons: (r.adverse_action_reasons as Array<Record<string, unknown>>)?.slice(0, 6),
    };
  }
  if (type === "llm_eval") {
    return { verdicts: r.verdicts, metrics: r.metrics };
  }
  return r;
}
