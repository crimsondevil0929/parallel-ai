import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase-server";
import { analytics } from "@/lib/analytics-client";

/**
 * POST /api/models/:id/datasets/:datasetId/profile
 * After the browser has uploaded the CSV, profile it via the analytics API.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string; datasetId: string }> },
) {
  const { id: modelId, datasetId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data: dataset } = await supabase
    .from("datasets")
    .select("*, models(organization_id)")
    .eq("id", datasetId)
    .eq("model_id", modelId)
    .maybeSingle();
  if (!dataset) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!dataset.storage_path) return NextResponse.json({ error: "no file uploaded" }, { status: 400 });

  // Generate a short-lived signed URL for the analytics service to fetch the CSV.
  // We use the service client here because the analytics API is backend-to-backend.
  const admin = createServiceClient();
  const { data: signed, error: signErr } = await admin.storage
    .from("datasets")
    .createSignedUrl(dataset.storage_path, 600); // 10 min
  if (signErr || !signed) return NextResponse.json({ error: "sign url failed" }, { status: 500 });

  let profileResult;
  try {
    profileResult = await analytics.profile(signed.signedUrl);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "profile failed" }, { status: 502 });
  }

  if (profileResult.status === "failed") {
    return NextResponse.json({ error: profileResult.error }, { status: 500 });
  }

  // Persist row/column counts and schema
  const r = profileResult.results as {
    row_count: number;
    column_count: number;
    schema: unknown;
  };
  await supabase
    .from("datasets")
    .update({
      row_count: r.row_count,
      column_count: r.column_count,
      schema_json: r.schema,
    })
    .eq("id", datasetId);

  return NextResponse.json({ ok: true, profile: r });
}
