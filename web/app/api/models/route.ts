import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase-server";
import { logAudit } from "@/lib/session";

const CreateModelSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().optional(),
  tier: z.enum(["tier_1", "tier_2", "tier_3"]).default("tier_2"),
  model_type: z.enum(["classification", "regression", "llm", "ranking", "clustering"]).default("classification"),
  business_use: z.string().optional(),
  owner_name: z.string().optional(),
  owner_email: z.string().optional(),
  status: z.enum(["development", "validation", "production", "retired"]).default("development"),
  compliance_regimes: z.array(z.string()).default([]),
  protected_attributes: z.array(z.string()).default([]),
  favorable_outcome: z.string().default("approved"),
  threshold: z.number().min(0).max(1).default(0.5),
});

async function getActiveOrg() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "unauthorized" as const, supabase, user: null, orgId: null };

  const { data: memberships } = await supabase
    .from("memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1);
  const orgId = memberships?.[0]?.organization_id as string | undefined;
  if (!orgId) return { error: "no_org" as const, supabase, user, orgId: null };

  return { error: null, supabase, user, orgId };
}

export async function GET() {
  const { error, supabase, orgId } = await getActiveOrg();
  if (error) return NextResponse.json({ error }, { status: 401 });

  const { data, error: qErr } = await supabase
    .from("models")
    .select("*")
    .eq("organization_id", orgId!)
    .order("updated_at", { ascending: false });
  if (qErr) return NextResponse.json({ error: qErr.message }, { status: 500 });
  return NextResponse.json({ models: data });
}

export async function POST(req: Request) {
  const { error, supabase, user, orgId } = await getActiveOrg();
  if (error) return NextResponse.json({ error }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const parse = CreateModelSchema.safeParse(body);
  if (!parse.success) {
    return NextResponse.json({ error: "validation", details: parse.error.flatten() }, { status: 400 });
  }

  const { data: model, error: insErr } = await supabase
    .from("models")
    .insert({ ...parse.data, organization_id: orgId, created_by: user!.id })
    .select("*")
    .single();
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });

  await logAudit({
    orgId: orgId!,
    userId: user!.id,
    userEmail: user!.email,
    action: "model.create",
    entityType: "model",
    entityId: model.id,
    changes: { name: model.name, tier: model.tier },
  });

  return NextResponse.json({ model });
}
