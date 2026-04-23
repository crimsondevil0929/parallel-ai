import { getSession } from "@/lib/session";
import { Card, CardBody, Table, Th, Td } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export default async function AuditLogPage() {
  const { supabase, org } = await getSession();
  const { data: logs } = await supabase
    .from("audit_logs")
    .select("id, action, entity_type, entity_id, user_email, changes, created_at")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .limit(200);

  return (
    <div className="max-w-6xl mx-auto p-8">
      <header className="mb-8">
        <p className="text-xs uppercase tracking-widest text-ink-500 mb-2">Compliance</p>
        <h1 className="font-serif text-4xl text-ink-900">Audit log</h1>
        <p className="text-ink-600 mt-2">Complete event history. SR 11-7 requires full traceability of model changes.</p>
      </header>

      <Card>
        <CardBody className="p-0">
          <Table>
            <thead>
              <tr><Th>When</Th><Th>Actor</Th><Th>Action</Th><Th>Entity</Th><Th>Details</Th></tr>
            </thead>
            <tbody>
              {(logs ?? []).map((l) => (
                <tr key={l.id}>
                  <Td className="whitespace-nowrap text-xs">{formatDate(l.created_at)}</Td>
                  <Td className="text-xs">{l.user_email ?? "—"}</Td>
                  <Td><code className="text-xs bg-ink-100 px-1.5 py-0.5 rounded">{l.action}</code></Td>
                  <Td className="text-xs">{l.entity_type}</Td>
                  <Td className="text-xs text-ink-500">
                    {l.changes && Object.keys(l.changes).length > 0 ? (
                      <code className="font-mono text-[11px]">{JSON.stringify(l.changes)}</code>
                    ) : "—"}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {(!logs || logs.length === 0) && (
            <div className="p-8 text-center text-ink-500 text-sm">No audit entries yet.</div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
