import { notFound } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { Card, CardBody, CardHeader, CardTitle, Button } from "@/components/ui";
import { formatDate, verdictClass, verdictLabel } from "@/lib/utils";
import { DriftView } from "./views/drift-view";
import { FairnessView } from "./views/fairness-view";
import { ExplainabilityView } from "./views/explainability-view";
import { LLMEvalView } from "./views/llm-eval-view";

export default async function AnalysisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, org } = await getSession();

  const { data: analysis } = await supabase
    .from("analyses")
    .select("*, models(id, name)")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!analysis) notFound();

  const typeLabel: Record<string, string> = {
    drift: "Drift analysis",
    fairness: "Fair lending analysis",
    explainability: "Explainability analysis",
    llm_eval: "LLM evaluation",
    performance: "Performance analysis",
  };

  return (
    <div className="max-w-6xl mx-auto p-8">
      <div className="mb-8">
        <Link href={`/models/${analysis.model_id}`} className="text-sm text-ink-500 hover:text-ink-900">
          ← Back to model
        </Link>
        <div className="flex items-start justify-between mt-2">
          <div>
            <p className="text-xs uppercase tracking-widest text-ink-500 mb-1">
              {analysis.models?.name}
            </p>
            <h1 className="font-serif text-4xl text-ink-900">
              {typeLabel[analysis.analysis_type] ?? analysis.analysis_type}
            </h1>
            <p className="text-sm text-ink-500 mt-2">
              Run {formatDate(analysis.created_at)}
              {analysis.completed_at && ` · Completed ${formatDate(analysis.completed_at)}`}
            </p>
          </div>
          <div className={`px-3 py-1.5 rounded border ${verdictClass(analysis.verdict)}`}>
            <div className="text-xs uppercase tracking-wider">Overall</div>
            <div className="font-serif text-2xl">{verdictLabel(analysis.verdict)}</div>
          </div>
        </div>
      </div>

      {analysis.status === "failed" && (
        <Card className="border-accent-red mb-6">
          <CardBody>
            <div className="text-sm text-accent-red">
              <strong>Analysis failed:</strong> {analysis.error_message}
            </div>
          </CardBody>
        </Card>
      )}

      {analysis.status === "running" && (
        <Card className="mb-6">
          <CardBody>
            <div className="text-sm text-ink-600">Analysis is running. Refresh in a moment.</div>
          </CardBody>
        </Card>
      )}

      {analysis.status === "completed" && analysis.analysis_type === "drift" && (
        <DriftView results={analysis.results} />
      )}
      {analysis.status === "completed" && analysis.analysis_type === "fairness" && (
        <FairnessView results={analysis.results} />
      )}
      {analysis.status === "completed" && analysis.analysis_type === "explainability" && (
        <ExplainabilityView results={analysis.results} />
      )}
      {analysis.status === "completed" && analysis.analysis_type === "llm_eval" && (
        <LLMEvalView results={analysis.results} />
      )}
    </div>
  );
}
