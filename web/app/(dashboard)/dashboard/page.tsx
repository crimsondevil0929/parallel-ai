import Link from "next/link";
import { getSession } from "@/lib/session";
import { Card, CardBody, Badge, Button, EmptyState } from "@/components/ui";
import { formatDate, verdictClass, verdictLabel } from "@/lib/utils";

export default async function DashboardPage() {
  const { supabase, org } = await getSession();

  const [{ data: models }, { data: analyses }, { data: reports }] = await Promise.all([
    supabase
      .from("models")
      .select("id, name, tier, status, updated_at")
      .eq("organization_id", org.id)
      .order("updated_at", { ascending: false })
      .limit(5),
    supabase
      .from("analyses")
      .select("id, analysis_type, verdict, status, created_at, model_id, models(name)")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("reports")
      .select("id")
      .eq("organization_id", org.id),
  ]);

  // KPIs
  const totalModels = models?.length ?? 0;
  const tier1Count = models?.filter((m) => m.tier === "tier_1").length ?? 0;
  const productionCount = models?.filter((m) => m.status === "production").length ?? 0;
  const failingAnalyses = analyses?.filter((a) => a.verdict === "fail").length ?? 0;

  type AnalysisRow = {
    id: string;
    analysis_type: string;
    verdict: string | null;
    status: string;
    created_at: string;
    model_id: string;
    models: { name: string } | null;
  };

  return (
    <div className="max-w-6xl mx-auto p-8">
      <header className="mb-8">
        <p className="text-xs uppercase tracking-widest text-ink-500 mb-2">Overview</p>
        <h1 className="font-serif text-4xl text-ink-900">Welcome to {org.name}</h1>
        <p className="text-ink-600 mt-2">Your model governance dashboard.</p>
      </header>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
        <KpiCard label="Models" value={totalModels.toString()} sub="under governance" />
        <KpiCard label="Tier 1" value={tier1Count.toString()} sub="high-impact models" />
        <KpiCard label="Production" value={productionCount.toString()} sub="actively deployed" />
        <KpiCard label="Alerts" value={failingAnalyses.toString()} sub="failing analyses" tone={failingAnalyses > 0 ? "warn" : "ok"} />
      </div>

      {/* Recent models */}
      <section className="mb-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-serif text-2xl text-ink-900">Recent models</h2>
          <Link href="/models"><Button variant="ghost" size="sm">View all →</Button></Link>
        </div>
        {!models || models.length === 0 ? (
          <Card>
            <CardBody>
              <EmptyState
                title="No models yet"
                description="Register your first ML model to begin drift, fairness, and explainability monitoring."
                action={<Link href="/models/new"><Button>Register a model</Button></Link>}
              />
            </CardBody>
          </Card>
        ) : (
          <div className="grid gap-3">
            {models.map((m) => (
              <Link key={m.id} href={`/models/${m.id}`}>
                <Card className="hover:border-ink-400 transition-colors cursor-pointer">
                  <CardBody className="flex items-center justify-between">
                    <div>
                      <div className="font-medium text-ink-900">{m.name}</div>
                      <div className="text-xs text-ink-500 mt-1">
                        Updated {formatDate(m.updated_at)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="default">{m.tier.replace("_", " ").toUpperCase()}</Badge>
                      <Badge variant="default">{m.status}</Badge>
                    </div>
                  </CardBody>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Recent analyses */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-serif text-2xl text-ink-900">Recent analyses</h2>
          <Link href="/analyses"><Button variant="ghost" size="sm">View all →</Button></Link>
        </div>
        <Card>
          <CardBody className="p-0">
            {!analyses || analyses.length === 0 ? (
              <div className="p-8 text-center text-ink-500 text-sm">No analyses yet.</div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink-200 text-left">
                    <th className="px-5 py-3 text-xs uppercase tracking-wider text-ink-500 font-medium">Type</th>
                    <th className="px-5 py-3 text-xs uppercase tracking-wider text-ink-500 font-medium">Model</th>
                    <th className="px-5 py-3 text-xs uppercase tracking-wider text-ink-500 font-medium">Status</th>
                    <th className="px-5 py-3 text-xs uppercase tracking-wider text-ink-500 font-medium">Verdict</th>
                    <th className="px-5 py-3 text-xs uppercase tracking-wider text-ink-500 font-medium">Run at</th>
                  </tr>
                </thead>
                <tbody>
                  {(analyses as unknown as AnalysisRow[]).map((a) => (
                    <tr key={a.id} className="border-b border-ink-100 last:border-0 hover:bg-ink-50">
                      <td className="px-5 py-3 capitalize">{a.analysis_type.replace("_", " ")}</td>
                      <td className="px-5 py-3">{a.models?.name ?? "—"}</td>
                      <td className="px-5 py-3 capitalize">{a.status}</td>
                      <td className="px-5 py-3">
                        <span className={`px-2 py-0.5 rounded text-xs font-medium uppercase border ${verdictClass(a.verdict)}`}>
                          {verdictLabel(a.verdict)}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-ink-500">{formatDate(a.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>
      </section>
    </div>
  );
}

function KpiCard({
  label, value, sub, tone = "ok",
}: { label: string; value: string; sub: string; tone?: "ok" | "warn" }) {
  return (
    <Card>
      <CardBody>
        <div className="text-xs uppercase tracking-wider text-ink-500">{label}</div>
        <div className={`font-display text-5xl mt-2 ${tone === "warn" ? "text-accent-red" : "text-ink-900"}`}>
          {value}
        </div>
        <div className="text-xs text-ink-500 mt-1">{sub}</div>
      </CardBody>
    </Card>
  );
}
