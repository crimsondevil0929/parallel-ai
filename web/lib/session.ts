import { redirect } from "next/navigation";
import { createClient } from "./supabase-server";

export type Org = {
  id: string;
  name: string;
  slug: string;
  plan: "starter" | "growth" | "enterprise";
};

export type Membership = {
  role: "owner" | "admin" | "member" | "viewer";
  organizations: Org;
};

/**
 * Get the current user and their active organization.
 * Uses the first org the user belongs to (multi-org switching can be added later).
 */
export async function getSession() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase
    .from("memberships")
    .select("role, organizations(id, name, slug, plan)")
    .eq("user_id", user.id)
    .limit(1);

  const m = memberships?.[0] as unknown as Membership | undefined;
  if (!m) {
    // User has no org yet — send them through onboarding.
    redirect("/onboarding");
  }

  return {
    user,
    org: m.organizations,
    role: m.role,
    supabase,
  };
}

/**
 * Write an audit log entry. Fails silently (we never block the user flow
 * because of an audit error).
 */
export async function logAudit(opts: {
  orgId: string;
  userId: string;
  userEmail?: string;
  action: string;
  entityType: string;
  entityId?: string;
  changes?: Record<string, unknown>;
}) {
  try {
    const supabase = await createClient();
    await supabase.from("audit_logs").insert({
      organization_id: opts.orgId,
      user_id: opts.userId,
      user_email: opts.userEmail,
      action: opts.action,
      entity_type: opts.entityType,
      entity_id: opts.entityId ?? null,
      changes: opts.changes ?? {},
    });
  } catch (err) {
    console.error("Audit log failed:", err);
  }
}
