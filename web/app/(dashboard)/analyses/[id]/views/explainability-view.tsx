"use client";
import { Card, CardBody, CardHeader, CardTitle, Table, Th, Td } from "@/components/ui";
import { formatNumber } from "@/lib/utils";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

type FeatureImportance = { feature: string; importance: number };
type AdverseReason = { feature: string; avg_contribution: number };
type LocalExample = {
  row_index: number;
  prediction_proba: number;
  true_outcome: number;
  top_reasons: Array<{
    feature: string;
    value: string | number;
    shap_value: number;
    direction: string;
  }>;
};

type ExplainResults = {
  n_samples_explained: number;
  model_type: string;
  global_importance: FeatureImportance[];
  adverse_action_reasons: AdverseReason[];
  local_examples: LocalExample[];
  error?: string;
};

export function ExplainabilityView({ results }: { results: unknown }) {
  const r = results as ExplainResults;
  if (r.error) {
    return <Card><CardBody><p className="text-accent-red">{r.error}</p></CardBody></Card>;
  }

  const chartData = r.global_importance.slice(0, 10);

  return (
    <div className="space-y-6">
      <Card>
        <CardBody>
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink-700">
              <strong>{r.n_samples_explained}</strong> samples explained via {r.model_type}
            </span>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader><CardTitle>Global feature importance</CardTitle></CardHeader>
        <CardBody>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 20, bottom: 5, left: 80 }}>
                <CartesianGrid strokeDasharray="2 4" stroke="#D8D4C6" horizontal={false} />
                <XAxis type="number" stroke="#5F5A46" tick={{ fontSize: 12 }} />
                <YAxis dataKey="feature" type="category" stroke="#5F5A46" tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{ background: "#fff", border: "1px solid #D8D4C6", borderRadius: 6 }}
                  formatter={(v: number) => formatNumber(v, 4)}
                />
                <Bar dataKey="importance" fill="#1A1814" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardBody>
      </Card>

      {r.adverse_action_reasons?.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Top adverse-action reasons</CardTitle>
            <p className="text-xs text-ink-500 mt-1">
              Average SHAP contribution to denial decisions in the sample.
              These inform Reg B adverse-action notices.
            </p>
          </CardHeader>
          <CardBody className="p-0">
            <Table>
              <thead><tr><Th>Rank</Th><Th>Feature</Th><Th>Avg SHAP contribution</Th></tr></thead>
              <tbody>
                {r.adverse_action_reasons.map((a, i) => (
                  <tr key={a.feature}>
                    <Td className="data-num">{i + 1}</Td>
                    <Td><span className="font-medium">{a.feature}</span></Td>
                    <Td className="data-num">{formatNumber(a.avg_contribution, 4)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Example local explanations</CardTitle>
          <p className="text-xs text-ink-500 mt-1">Per-applicant SHAP attribution for the top reasons.</p>
        </CardHeader>
        <CardBody className="space-y-4">
          {r.local_examples.map((ex) => (
            <div key={ex.row_index} className="border border-ink-200 rounded p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="text-sm text-ink-700">
                  Row {ex.row_index} · predicted probability <span className="data-num font-medium">{formatNumber(ex.prediction_proba, 3)}</span>
                  <span className="text-ink-500"> · actual outcome {ex.true_outcome}</span>
                </div>
              </div>
              <div className="space-y-1.5">
                {ex.top_reasons.map((reason) => (
                  <div key={reason.feature} className="flex items-center gap-2 text-sm">
                    <div className="w-40 truncate font-medium">{reason.feature}</div>
                    <div className="w-24 text-ink-500 data-num">{String(reason.value).slice(0, 10)}</div>
                    <div className="flex-1 flex items-center gap-2">
                      <div className="w-32 h-2 bg-ink-100 rounded-full relative overflow-hidden">
                        <div
                          className={`absolute top-0 h-2 ${reason.shap_value >= 0 ? "bg-accent-green left-1/2" : "bg-accent-red right-1/2"}`}
                          style={{ width: `${Math.min(50, Math.abs(reason.shap_value) * 200)}%` }}
                        />
                        <div className="absolute left-1/2 top-0 w-px h-2 bg-ink-400" />
                      </div>
                      <span className={`data-num text-xs ${reason.shap_value >= 0 ? "text-accent-green" : "text-accent-red"}`}>
                        {reason.shap_value >= 0 ? "+" : ""}{formatNumber(reason.shap_value, 3)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
