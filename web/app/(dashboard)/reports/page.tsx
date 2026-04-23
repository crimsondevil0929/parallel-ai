import Link from "next/link";
import { getSession } from "@/lib/session";
import { Card, CardBody, Badge, Table, Th, Td, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export default async function ReportsPage() {
  const { supabase, org } = await getSession();
  const { data: reports } = await supabase
    .from("reports")
    .select("id, title, report_type, status, generated_at, model_id, models(name)")
    .eq("organization_id", org.id)
    .order("generated_at", { ascending: false });

  type Row = {
    id: string; title: string; report_type: string; status: string;
    generated_at: string; model_id: string; models: { name: string } | null;
  };

  return (
    <div className="max-w-6xl mx-auto p-8">
      <header className="mb-8">
        <p className="text-xs uppercase tracking-widest text-ink-500 mb-2">Reports</p>
        <h1 className="font-serif text-4xl text-ink-900">Generated reports</h1>
        <p className="text-ink-600 mt-2">SR 11-7 validation reports, fair-lending summaries, and quarterly packets.</p>
      </header>

      {!reports || reports.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              title="No reports yet"
              description="Open any model and click 'Generate SR 11-7 report' to create one."
            />
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody className="p-0">
            <Table>
              <thead>
                <tr><Th>Title</Th><Th>Type</Th><Th>Model</Th><Th>Status</Th><Th>Generated</Th><Th></Th></tr>
              </thead>
              <tbody>
                {(reports as unknown as Row[]).map((r) => (
                  <tr key={r.id}>
                    <Td className="font-medium">{r.title}</Td>
                    <Td className="capitalize text-xs">{r.report_type.replace(/_/g, " ")}</Td>
                    <Td>{r.models?.name ?? "—"}</Td>
                    <Td><Badge>{r.status}</Badge></Td>
                    <Td>{formatDate(r.generated_at)}</Td>
                    <Td>
                      {r.model_id && (
                        <Link href={`/models/${r.model_id}/report`}
                          className="text-ink-700 hover:text-ink-900 text-sm underline underline-offset-4">Open →</Link>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
