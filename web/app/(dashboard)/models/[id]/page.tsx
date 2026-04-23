import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { Card, CardBody, CardHeader, CardTitle, Button, Badge, Table, Th, Td } from "@/components/ui";
import { formatDate, formatNumber, verdictClass, verdictLabel } from "@/lib/utils";
import { DatasetUploader } from "./dataset-uploader";
import { RunAnalysisButton } from "./run-analysis-button";

export default async function ModelDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, org } = await getSession();

  const { data: model } = await supabase
    .from("models")
    .select("*")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!model) notFound();

  const [{ data: datasets }, { data: analyses }] = await Promise.all([
    supabase
      .from("datasets")
      .select("*")
      .eq("model_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("analyses")
      .select("id, analysis_type, status, verdict, created_at, completed_at, results")
      .eq("model_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  return (
    <div className="max-w-6xl mx-auto p-8">
      <div className="mb-8">
        <Link href="/models" className="text-sm text-ink-500 hover:text-ink-900">← All models</Link>
        <div className="flex items-start justify-between mt-2">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="font-serif text-4xl text-ink-900">{model.name}</h1>
              <Badge>{model.tier.replace("_", " ").toUpperCase()}</Badge>
              <Badge>{model.status}</Badge>
            </div>
            {model.business_use && (
              <p className="text-ink-600">{model.business_use}</p>
            )}
          </div>
          <div className="flex gap-2">
            <Link href={`/models/${id}/report`}>
              <Button variant="secondary">Generate SR 11-7 report</Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Model metadata strip */}
      <Card className="mb-8">
        <CardBody>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-sm">
            <MetaField label="Model type" value={model.model_type} />
            <MetaField label="Owner" value={model.owner_name || "—"} />
            <MetaField label="Threshold" value={formatNumber(model.threshold, 2)} />
            <MetaField label="Protected attrs" value={model.protected_attributes?.join(", ") || "—"} />
          </div>
          {model.compliance_regimes && model.compliance_regimes.length > 0 && (
            <div className="mt-4 pt-4 border-t border-ink-200">
              <div className="text-xs uppercase tracking-wider text-ink-500 mb-2">Compliance regimes</div>
              <div className="flex flex-wrap gap-2">
                {model.compliance_regimes.map((r: string) => <Badge key={r}>{r.replace(/_/g, " ")}</Badge>)}
              </div>
            </div>
          )}
          {model.description && (
            <div className="mt-4 pt-4 border-t border-ink-200 text-sm text-ink-700">
              {model.description}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Datasets */}
      <Card className="mb-8">
        <CardHeader className="flex items-center justify-between">
          <CardTitle>Datasets</CardTitle>
          <span className="text-xs text-ink-500">{datasets?.length ?? 0} uploaded</span>
        </CardHeader>
        <CardBody>
          <DatasetUploader modelId={id} />
          {datasets && datasets.length > 0 && (
            <div className="mt-6">
              <Table>
                <thead>
                  <tr><Th>Name</Th><Th>Kind</Th><Th>Rows</Th><Th>Columns</Th><Th>Uploaded</Th></tr>
                </thead>
                <tbody>
                  {datasets.map((d) => (
                    <tr key={d.id}>
                      <Td><span className="font-medium">{d.name}</span></Td>
                      <Td><Badge>{d.kind}</Badge></Td>
                      <Td className="data-num">{d.row_count?.toLocaleString() ?? "—"}</Td>
                      <Td className="data-num">{d.column_count ?? "—"}</Td>
                      <Td>{formatDate(d.created_at)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Run analysis */}
      <Card className="mb-8">
        <CardHeader><CardTitle>Run analysis</CardTitle></CardHeader>
        <CardBody>
          <RunAnalysisButton modelId={id} datasets={datasets ?? []} />
        </CardBody>
      </Card>

      {/* Analysis history */}
      <Card>
        <CardHeader><CardTitle>Analysis history</CardTitle></CardHeader>
        <CardBody className="p-0">
          {!analyses || analyses.length === 0 ? (
            <div className="p-8 text-center text-ink-500 text-sm">No analyses yet. Upload a dataset and run one above.</div>
          ) : (
            <Table>
              <thead>
                <tr><Th>Type</Th><Th>Status</Th><Th>Verdict</Th><Th>Created</Th><Th></Th></tr>
              </thead>
              <tbody>
                {analyses.map((a) => (
                  <tr key={a.id}>
                    <Td className="capitalize">{a.analysis_type.replace("_", " ")}</Td>
                    <Td className="capitalize">{a.status}</Td>
                    <Td>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium uppercase border ${verdictClass(a.verdict)}`}>
                        {verdictLabel(a.verdict)}
                      </span>
                    </Td>
                    <Td>{formatDate(a.created_at)}</Td>
                    <Td>
                      <Link href={`/analyses/${a.id}`}>
                        <Button variant="ghost" size="sm">View →</Button>
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function MetaField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-ink-500">{label}</div>
      <div className="text-ink-900 mt-0.5 capitalize">{value}</div>
    </div>
  );
}
