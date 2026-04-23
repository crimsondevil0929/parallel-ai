"use client";
import { Card, CardBody, CardHeader, CardTitle, Table, Th, Td, Badge } from "@/components/ui";
import { formatNumber, formatPct, verdictClass } from "@/lib/utils";

type Group = {
  group: string;
  is_reference: boolean;
  n: number;
  approvals: number;
  approval_rate: number;
  air: number | null;
  air_verdict: string | null;
  smd: number | null;
  smd_verdict: string | null;
  verdict: string;
};

type AttrReport = {
  protected_attribute: string;
  reference_group: string;
  reference_approval_rate: number;
  overall_verdict: string;
  groups: Group[];
};

type FairnessResults = {
  overall_verdict: string;
  by_attribute: AttrReport[];
};

export function FairnessView({ results }: { results: unknown }) {
  const r = results as FairnessResults;
  if (!r?.by_attribute) {
    return <Card><CardBody>No fairness results available.</CardBody></Card>;
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardBody>
          <div className="text-sm text-ink-700 leading-relaxed">
            <strong>Four-fifths rule:</strong> AIR &lt; 0.80 is a prima facie adverse-impact concern under EEOC guidance.
            Standardized Mean Difference (SMD) &gt; 0.25 in model score indicates scoring disparity requiring review.
          </div>
        </CardBody>
      </Card>

      {r.by_attribute.map((attr) => (
        <Card key={attr.protected_attribute}>
          <CardHeader className="flex items-center justify-between">
            <div>
              <CardTitle>{attr.protected_attribute}</CardTitle>
              <p className="text-xs text-ink-500 mt-1">
                Reference: {attr.reference_group} ({formatPct(attr.reference_approval_rate)} approval)
              </p>
            </div>
            <span className={`px-2 py-0.5 rounded text-xs font-medium uppercase border ${verdictClass(attr.overall_verdict)}`}>
              {attr.overall_verdict}
            </span>
          </CardHeader>
          <CardBody className="p-0">
            <Table>
              <thead>
                <tr>
                  <Th>Group</Th><Th>N</Th><Th>Approvals</Th><Th>Approval rate</Th>
                  <Th>AIR</Th><Th>SMD</Th><Th>Verdict</Th>
                </tr>
              </thead>
              <tbody>
                {attr.groups.map((g) => (
                  <tr key={g.group}>
                    <Td>
                      <span className="font-medium">{g.group}</span>
                      {g.is_reference && <Badge className="ml-2">reference</Badge>}
                    </Td>
                    <Td className="data-num">{g.n.toLocaleString()}</Td>
                    <Td className="data-num">{g.approvals.toLocaleString()}</Td>
                    <Td className="data-num">{formatPct(g.approval_rate)}</Td>
                    <Td className="data-num">
                      {g.air !== null ? (
                        <span className={g.air_verdict === "fail" ? "text-accent-red font-medium" :
                                         g.air_verdict === "warn" ? "text-accent-amber font-medium" : ""}>
                          {formatNumber(g.air, 3)}
                        </span>
                      ) : "—"}
                    </Td>
                    <Td className="data-num">
                      {g.smd !== null ? (
                        <span className={g.smd_verdict === "fail" ? "text-accent-red font-medium" :
                                         g.smd_verdict === "warn" ? "text-accent-amber font-medium" : ""}>
                          {formatNumber(g.smd, 3)}
                        </span>
                      ) : "—"}
                    </Td>
                    <Td>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium uppercase border ${verdictClass(g.verdict)}`}>
                        {g.verdict}
                      </span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
