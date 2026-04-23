"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Label, Select } from "@/components/ui";

type Dataset = {
  id: string;
  name: string;
  kind: string;
  schema_json?: unknown;
};

type AnalysisType = "drift" | "fairness" | "explainability" | "llm_eval";

export function RunAnalysisButton({ modelId, datasets }: { modelId: string; datasets: Dataset[] }) {
  const router = useRouter();
  const [type, setType] = useState<AnalysisType>("drift");
  const [baselineId, setBaselineId] = useState("");
  const [currentId, setCurrentId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onRun() {
    setError(null);
    if (type === "drift") {
      if (!baselineId || !currentId) return setError("Select both datasets");
      if (baselineId === currentId) return setError("Baseline and current must differ");
    } else {
      if (!currentId) return setError("Select a dataset");
    }
    setLoading(true);
    const res = await fetch(`/api/models/${modelId}/analyses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        baseline_dataset_id: type === "drift" ? baselineId : null,
        current_dataset_id: currentId,
      }),
    });
    setLoading(false);
    if (!res.ok) {
      setError((await res.json()).error ?? "Failed");
      return;
    }
    const { analysisId } = await res.json();
    router.push(`/analyses/${analysisId}`);
  }

  if (datasets.length === 0) {
    return <p className="text-sm text-ink-500">Upload a dataset first to run an analysis.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-end">
        <div className="w-48">
          <Label>Analysis type</Label>
          <Select value={type} onChange={(e) => setType(e.target.value as AnalysisType)}>
            <option value="drift">Drift (PSI / KS)</option>
            <option value="fairness">Fair lending (AIR / SMD)</option>
            <option value="explainability">Explainability (SHAP)</option>
            <option value="llm_eval">LLM evaluation</option>
          </Select>
        </div>

        {type === "drift" && (
          <>
            <div className="w-56">
              <Label>Baseline dataset</Label>
              <Select value={baselineId} onChange={(e) => setBaselineId(e.target.value)}>
                <option value="">Select baseline…</option>
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.kind})</option>
                ))}
              </Select>
            </div>
            <div className="w-56">
              <Label>Current dataset</Label>
              <Select value={currentId} onChange={(e) => setCurrentId(e.target.value)}>
                <option value="">Select current…</option>
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.kind})</option>
                ))}
              </Select>
            </div>
          </>
        )}

        {type !== "drift" && (
          <div className="w-56">
            <Label>Dataset</Label>
            <Select value={currentId} onChange={(e) => setCurrentId(e.target.value)}>
              <option value="">Select dataset…</option>
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>{d.name} ({d.kind})</option>
              ))}
            </Select>
          </div>
        )}

        <Button onClick={onRun} disabled={loading}>
          {loading ? "Running…" : "Run analysis"}
        </Button>
      </div>
      {error && <p className="text-sm text-accent-red">{error}</p>}
    </div>
  );
}
