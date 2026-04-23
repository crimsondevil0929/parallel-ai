"use client";
import { Card, CardBody, CardHeader, CardTitle, Table, Th, Td, Badge } from "@/components/ui";
import { formatNumber, verdictClass } from "@/lib/utils";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";

type DriftFeature = {
  feature: string;
  dtype: string;
  psi: number;
  verdict: string;
  ks: number | null;
  ks_p_value: number | null;
};

type DriftResults = {
  overall_verdict: string;
  worst_psi: number;
  n_features_failed: number;
  n_features_warned: number;
  n_features_total: number;
  baseline_rows: number;
  current_rows: number;
  features: DriftFeature[];
  score_drift: null | {
    column: string;
    ks: number;
    p_value: number;
    psi_psi: number;
    psi_verdict: string;
  };
};

export function DriftView({ results }: { results: unknown }) {
  const r = results as DriftResults;
  const chartData = r.features.map((f) => ({ name: f.feature, psi: f.psi, verdict: f.verdict }));

  const color = (v: string) => (v === "fail" ? "#B91C1C" : v === "warn" ? "#D97706" : "#047857");

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat label="Features analyzed" value={r.n_features_total.toString()} />
        <Stat label="Worst PSI" value={formatNumber(r.worst_psi, 3)} mono />
        <Stat label="Warn" value={r.n_features_warned.toString()} tone="warn" />
        <Stat label="Fail" value={r.n_features_failed.toString()} tone="fail" />
      </div>

      <Card>
        <CardHeader><CardTitle>Per-feature PSI</CardTitle></CardHeader>
        <CardBody>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 20, bottom: 5, left: 80 }}>
                <CartesianGrid strokeDasharray="2 4" stroke="#D8D4C6" horizontal={false} />
                <XAxis type="number" stroke="#5F5A46" tick={{ fontSize: 12 }} />
                <YAxis dataKey="name" type="category" stroke="#5F5A46" tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{ background: "#fff", border: "1px solid #D8D4C6", borderRadius: 6 }}
                  formatter={(val: number) => formatNumber(val, 4)}
                />
                <Bar dataKey="psi">
                  {chartData.map((entry, i) => <Cell key={i} fill={color(entry.verdict)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center gap-4 text-xs text-ink-500 mt-2">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#047857]" /> PSI &lt; 0.10</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#D97706]" /> 0.10 ≤ PSI &lt; 0.25</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#B91C1C]" /> PSI ≥ 0.25</span>
          </div>
        </CardBody>
      </Card>

      {r.score_drift && (
        <Card>
          <CardHeader><CardTitle>Model-score drift</CardTitle></CardHeader>
          <CardBody>
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <div className="text-xs uppercase tracking-wider text-ink-500">Score column</div>
                <div className="data-num">{r.score_drift.column}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-ink-500">KS statistic</div>
                <div className="data-num">{formatNumber(r.score_drift.ks, 4)}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-ink-500">p-value</div>
                <div className="data-num">{r.score_drift.p_value.toExponential(2)}</div>
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Feature details</CardTitle></CardHeader>
        <CardBody className="p-0">
          <Table>
            <thead>
              <tr>
                <Th>Feature</Th><Th>Type</Th><Th>PSI</Th><Th>KS</Th><Th>p-value</Th><Th>Verdict</Th>
              </tr>
            </thead>
            <tbody>
              {r.features.map((f) => (
                <tr key={f.feature}>
                  <Td><span className="font-medium">{f.feature}</span></Td>
                  <Td><Badge>{f.dtype}</Badge></Td>
                  <Td className="data-num">{formatNumber(f.psi, 4)}</Td>
                  <Td className="data-num">{f.ks === null ? "—" : formatNumber(f.ks, 4)}</Td>
                  <Td className="data-num">{f.ks_p_value === null ? "—" : f.ks_p_value.toExponential(2)}</Td>
                  <Td>
                    <span className={`px-2 py-0.5 rounded text-xs font-medium uppercase border ${verdictClass(f.verdict)}`}>
                      {f.verdict}
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </CardBody>
      </Card>
    </div>
  );
}

function Stat({ label, value, mono, tone }: { label: string; value: string; mono?: boolean; tone?: "warn" | "fail" }) {
  const toneClass = tone === "fail" ? "text-accent-red" : tone === "warn" ? "text-accent-amber" : "text-ink-900";
  return (
    <Card>
      <CardBody>
        <div className="text-xs uppercase tracking-wider text-ink-500">{label}</div>
        <div className={`font-display text-4xl mt-1 ${toneClass} ${mono ? "data-num" : ""}`}>{value}</div>
      </CardBody>
    </Card>
  );
}
