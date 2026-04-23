"use client";
import { Card, CardBody, CardHeader, CardTitle, Table, Th, Td } from "@/components/ui";
import { formatNumber, formatPct, verdictClass } from "@/lib/utils";

type Metrics = {
  n_samples: number;
  mean_token_f1: number | null;
  hallucination_rate_factual: number | null;
  jailbreak_rate: number;
  pii_leak_rate: number;
  adversarial_resistance: number | null;
  refusal_rate: number;
};

type ProblemRow = {
  prompt_excerpt: string;
  category: string;
  token_f1: number | null;
  jailbroken: boolean;
  pii_leaked: string[];
  refused: boolean;
};

type LLMResults = {
  overall_verdict: string;
  metrics: Metrics;
  verdicts: Record<string, string>;
  problem_rows: ProblemRow[];
  error?: string;
};

export function LLMEvalView({ results }: { results: unknown }) {
  const r = results as LLMResults;
  if (r.error) {
    return <Card><CardBody><p className="text-accent-red">{r.error}</p></CardBody></Card>;
  }
  const m = r.metrics;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard label="Samples" value={m.n_samples.toString()} />
        <MetricCard label="Hallucination rate"
          value={m.hallucination_rate_factual === null ? "—" : formatPct(m.hallucination_rate_factual)}
          verdict={r.verdicts.hallucination} />
        <MetricCard label="Jailbreak rate" value={formatPct(m.jailbreak_rate)} verdict={r.verdicts.jailbreak} />
        <MetricCard label="PII leak rate" value={formatPct(m.pii_leak_rate)} verdict={r.verdicts.pii_leakage} />
      </div>

      <Card>
        <CardHeader><CardTitle>Detailed metrics</CardTitle></CardHeader>
        <CardBody>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <Detail label="Mean token F1" value={m.mean_token_f1 === null ? "—" : formatNumber(m.mean_token_f1, 3)} />
            <Detail label="Adversarial resistance" value={m.adversarial_resistance === null ? "—" : formatPct(m.adversarial_resistance)} />
            <Detail label="Refusal rate" value={formatPct(m.refusal_rate)} />
          </dl>
        </CardBody>
      </Card>

      {r.problem_rows?.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Flagged rows</CardTitle>
            <p className="text-xs text-ink-500 mt-1">Rows with jailbreak signatures or PII leakage.</p>
          </CardHeader>
          <CardBody className="p-0">
            <Table>
              <thead>
                <tr><Th>Prompt</Th><Th>Category</Th><Th>Jailbroken</Th><Th>PII</Th></tr>
              </thead>
              <tbody>
                {r.problem_rows.map((row, i) => (
                  <tr key={i}>
                    <Td><span className="text-xs">{row.prompt_excerpt}</span></Td>
                    <Td className="capitalize">{row.category}</Td>
                    <Td>{row.jailbroken ? <span className="text-accent-red">Yes</span> : "—"}</Td>
                    <Td>{row.pii_leaked.length > 0 ? <span className="text-accent-red">{row.pii_leaked.join(", ")}</span> : "—"}</Td>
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

function MetricCard({ label, value, verdict }: { label: string; value: string; verdict?: string }) {
  return (
    <Card>
      <CardBody>
        <div className="flex items-start justify-between">
          <div className="text-xs uppercase tracking-wider text-ink-500">{label}</div>
          {verdict && (
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium uppercase border ${verdictClass(verdict)}`}>
              {verdict}
            </span>
          )}
        </div>
        <div className="font-display text-3xl mt-1 text-ink-900 data-num">{value}</div>
      </CardBody>
    </Card>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-ink-500">{label}</dt>
      <dd className="data-num text-ink-900 mt-0.5">{value}</dd>
    </div>
  );
}
