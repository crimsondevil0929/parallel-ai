import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase-server";

/**
 * POST /api/onboarding
 * Body: { orgName: string }
 *
 * Called immediately after sign-up. Creates an organization and adds the
 * current user as an owner. Uses the service-role client because the
 * organization doesn't exist yet (so RLS can't authorize it otherwise).
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { orgName } = await req.json();
  if (!orgName || typeof orgName !== "string") {
    return NextResponse.json({ error: "orgName required" }, { status: 400 });
  }

  const admin = createServiceClient();
  const slug =
    orgName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) +
    "-" +
    Math.random().toString(36).slice(2, 6);

  const { data: org, error: orgErr } = await admin
    .from("organizations")
    .insert({ name: orgName, slug })
    .select("id, name, slug")
    .single();

  if (orgErr || !org) {
    return NextResponse.json({ error: orgErr?.message ?? "org insert failed" }, { status: 500 });
  }

  const { error: memErr } = await admin.from("memberships").insert({
    organization_id: org.id,
    user_id: user.id,
    role: "owner",
  });

  if (memErr) {
    return NextResponse.json({ error: memErr.message }, { status: 500 });
  }

  await admin.from("audit_logs").insert({
    organization_id: org.id,
    user_id: user.id,
    user_email: user.email,
    action: "org.create",
    entity_type: "organization",
    entity_id: org.id,
    changes: { name: orgName },
  });

  return NextResponse.json({ ok: true, org });
}
