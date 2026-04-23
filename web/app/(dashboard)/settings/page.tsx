import { getSession } from "@/lib/session";
import { Card, CardBody, CardHeader, CardTitle, Badge } from "@/components/ui";

export default async function SettingsPage() {
  const { supabase, org, user, role } = await getSession();
  const { data: members } = await supabase
    .from("memberships")
    .select("role, user_id, profiles(email, full_name)")
    .eq("organization_id", org.id);

  type Member = { role: string; user_id: string; profiles: { email: string; full_name: string | null } | null };

  return (
    <div className="max-w-3xl mx-auto p-8">
      <header className="mb-8">
        <p className="text-xs uppercase tracking-widest text-ink-500 mb-2">Settings</p>
        <h1 className="font-serif text-4xl text-ink-900">Organization settings</h1>
      </header>

      <Card className="mb-6">
        <CardHeader><CardTitle>Organization</CardTitle></CardHeader>
        <CardBody>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs uppercase tracking-wider text-ink-500">Name</dt>
              <dd className="text-ink-900 mt-0.5">{org.name}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-ink-500">Plan</dt>
              <dd className="text-ink-900 mt-0.5 capitalize">{org.plan}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-ink-500">Slug</dt>
              <dd className="font-mono text-xs text-ink-700 mt-0.5">{org.slug}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-ink-500">Your role</dt>
              <dd className="text-ink-900 mt-0.5 capitalize">{role}</dd>
            </div>
          </dl>
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader><CardTitle>Account</CardTitle></CardHeader>
        <CardBody>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs uppercase tracking-wider text-ink-500">Email</dt>
              <dd className="text-ink-900 mt-0.5">{user.email}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-ink-500">User ID</dt>
              <dd className="font-mono text-xs text-ink-500 mt-0.5">{user.id}</dd>
            </div>
          </dl>
        </CardBody>
      </Card>

      <Card>
        <CardHeader><CardTitle>Members</CardTitle></CardHeader>
        <CardBody className="p-0">
          <div className="divide-y divide-ink-100">
            {((members ?? []) as unknown as Member[]).map((m) => (
              <div key={m.user_id} className="px-5 py-3 flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-ink-900">
                    {m.profiles?.full_name ?? m.profiles?.email ?? m.user_id}
                  </div>
                  <div className="text-xs text-ink-500">{m.profiles?.email}</div>
                </div>
                <Badge>{m.role}</Badge>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
