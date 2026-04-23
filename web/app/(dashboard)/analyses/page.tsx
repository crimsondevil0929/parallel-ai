import Link from "next/link";
import { getSession } from "@/lib/session";
import { Card, CardBody, Table, Th, Td } from "@/components/ui";
import { formatDate, verdictClass, verdictLabel } from "@/lib/utils";

export default async function AnalysesPage() {
  const { supabase, org } = await getSession();
  const { data: analyses } = await supabase
    .from("analyses")
    .select("id, analysis_type, status, verdict, created_at, models(id, name)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .limit(100);

  type Row = {
    id: string; analysis_type: string; status: string; verdict: string | null;
    created_at: string; models: { name: string } | null;
  };

  return (
    <div className="max-w-6xl mx-auto p-8">
      <header className="mb-8">
        <p className="text-xs uppercase tracking-widest text-ink-500 mb-2">History</p>
        <h1 className="font-serif text-4xl text-ink-900">All analyses</h1>
      </header>

      <Card>
        <CardBody className="p-0">
          <Table>
            <thead>
              <tr>
                <Th>Type</Th><Th>Model</Th><Th>Status</Th><Th>Verdict</Th><Th>Created</Th><Th></Th>
              </tr>
            </thead>
            <tbody>
              {(analyses as unknown as Row[] ?? []).map((a) => (
                <tr key={a.id}>
                  <Td className="capitalize">{a.analysis_type.replace("_", " ")}</Td>
                  <Td>{a.models?.name ?? "—"}</Td>
                  <Td className="capitalize">{a.status}</Td>
                  <Td>
                    <span className={`px-2 py-0.5 rounded text-xs font-medium uppercase border ${verdictClass(a.verdict)}`}>
                      {verdictLabel(a.verdict)}
                    </span>
                  </Td>
                  <Td>{formatDate(a.created_at)}</Td>
                  <Td><Link href={`/analyses/${a.id}`} className="text-ink-700 hover:text-ink-900 text-sm underline underline-offset-4">View →</Link></Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {(!analyses || analyses.length === 0) && (
            <div className="p-8 text-center text-ink-500 text-sm">No analyses yet.</div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
