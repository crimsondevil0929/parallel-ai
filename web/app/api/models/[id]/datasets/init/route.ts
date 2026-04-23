import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase-server";
import { logAudit } from "@/lib/session";

const InitSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(["training", "validation", "scoring", "baseline", "current"]),
  filename: z.string().min(1),
  file_size: z.number().int().nonnegative().max(50 * 1024 * 1024), // 50MB cap
});

/**
 * POST /api/models/:id/datasets/init
 * Reserves a dataset row and returns the storage path under which the browser
 * should upload the CSV. Using {org}/{model}/{dataset}/ keeps files RLS-isolated.
 */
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
    .select("id, organization_id")
    .eq("id", modelId)
    .maybeSingle();
  if (!model) return NextResponse.json({ error: "model not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const parse = InitSchema.safeParse(body);
  if (!parse.success) {
    return NextResponse.json({ error: "validation", details: parse.error.flatten() }, { status: 400 });
  }

  const { data: dataset, error: insErr } = await supabase
    .from("datasets")
    .insert({
      organization_id: model.organization_id,
      model_id: modelId,
      name: parse.data.name,
      kind: parse.data.kind,
      file_size_bytes: parse.data.file_size,
      uploaded_by: user.id,
    })
    .select("*")
    .single();
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });

  // Storage path: {organization_id}/{model_id}/{dataset_id}/{sanitized_filename}
  const safeName = parse.data.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${model.organization_id}/${modelId}/${dataset.id}/${safeName}`;

  await supabase.from("datasets").update({ storage_path: storagePath }).eq("id", dataset.id);

  await logAudit({
    orgId: model.organization_id,
    userId: user.id,
    userEmail: user.email,
    action: "dataset.init",
    entityType: "dataset",
    entityId: dataset.id,
    changes: { name: parse.data.name, kind: parse.data.kind, filename: parse.data.filename },
  });

  return NextResponse.json({ datasetId: dataset.id, storagePath });
}
