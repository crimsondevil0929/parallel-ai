"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Label, Select, Textarea, Card, CardBody, CardHeader, CardTitle } from "@/components/ui";

const COMPLIANCE_REGIMES = [
  { id: "SR_11_7", label: "SR 11-7 (Fed Model Risk Management)" },
  { id: "ECOA", label: "ECOA / Reg B (Fair Lending)" },
  { id: "FCRA", label: "FCRA (Fair Credit Reporting)" },
  { id: "HMDA", label: "HMDA (Home Mortgage Disclosure)" },
  { id: "1071", label: "§1071 (Small Business Lending)" },
  { id: "Colorado_AI_Act", label: "Colorado AI Act (SB 24-205)" },
  { id: "EU_AI_Act", label: "EU AI Act" },
  { id: "NIST_AI_RMF", label: "NIST AI RMF" },
];

export default function NewModelPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    description: "",
    tier: "tier_2",
    model_type: "classification",
    business_use: "",
    owner_name: "",
    owner_email: "",
    status: "development",
    favorable_outcome: "approved",
    threshold: 0.5,
    compliance_regimes: [] as string[],
    protected_attributes: "race,gender",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleRegime(id: string) {
    setForm((f) => ({
      ...f,
      compliance_regimes: f.compliance_regimes.includes(id)
        ? f.compliance_regimes.filter((r) => r !== id)
        : [...f.compliance_regimes, id],
    }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const payload = {
      ...form,
      protected_attributes: form.protected_attributes
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    const res = await fetch("/api/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setLoading(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Failed to create model");
      return;
    }
    const { model } = await res.json();
    router.push(`/models/${model.id}`);
    router.refresh();
  }

  return (
    <div className="max-w-3xl mx-auto p-8">
      <header className="mb-8">
        <p className="text-xs uppercase tracking-widest text-ink-500 mb-2">New model</p>
        <h1 className="font-serif text-4xl text-ink-900">Register a model</h1>
        <p className="text-ink-600 mt-2">Add a model to your SR 11-7 inventory.</p>
      </header>

      <form onSubmit={onSubmit} className="space-y-6">
        <Card>
          <CardHeader><CardTitle>Identity</CardTitle></CardHeader>
          <CardBody className="space-y-4">
            <div>
              <Label htmlFor="name">Model name</Label>
              <Input id="name" required placeholder="Underwriting v3"
                value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" rows={3} placeholder="What does this model do?"
                value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="business_use">Business use</Label>
              <Input id="business_use" placeholder="Credit underwriting, Fraud detection, KYC triage..."
                value={form.business_use} onChange={(e) => setForm({ ...form, business_use: e.target.value })} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader><CardTitle>Risk tiering</CardTitle></CardHeader>
          <CardBody className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="tier">SR 11-7 tier</Label>
                <Select id="tier" value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })}>
                  <option value="tier_1">Tier 1 — Material impact</option>
                  <option value="tier_2">Tier 2 — Moderate impact</option>
                  <option value="tier_3">Tier 3 — Low impact</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="model_type">Model type</Label>
                <Select id="model_type" value={form.model_type} onChange={(e) => setForm({ ...form, model_type: e.target.value })}>
                  <option value="classification">Classification</option>
                  <option value="regression">Regression</option>
                  <option value="ranking">Ranking</option>
                  <option value="llm">LLM / Generative</option>
                  <option value="clustering">Clustering</option>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="status">Lifecycle status</Label>
                <Select id="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="development">Development</option>
                  <option value="validation">Validation</option>
                  <option value="production">Production</option>
                  <option value="retired">Retired</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="threshold">Decision threshold</Label>
                <Input id="threshold" type="number" step="0.01" min="0" max="1"
                  value={form.threshold} onChange={(e) => setForm({ ...form, threshold: Number(e.target.value) })} />
              </div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader><CardTitle>Ownership</CardTitle></CardHeader>
          <CardBody className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="owner_name">Model owner name</Label>
              <Input id="owner_name" value={form.owner_name}
                onChange={(e) => setForm({ ...form, owner_name: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="owner_email">Model owner email</Label>
              <Input id="owner_email" type="email" value={form.owner_email}
                onChange={(e) => setForm({ ...form, owner_email: e.target.value })} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader><CardTitle>Compliance regimes</CardTitle></CardHeader>
          <CardBody>
            <div className="grid grid-cols-2 gap-3">
              {COMPLIANCE_REGIMES.map((r) => (
                <label key={r.id} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={form.compliance_regimes.includes(r.id)}
                    onChange={() => toggleRegime(r.id)} className="rounded border-ink-300" />
                  <span>{r.label}</span>
                </label>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader><CardTitle>Fairness configuration</CardTitle></CardHeader>
          <CardBody className="space-y-4">
            <div>
              <Label htmlFor="favorable_outcome">Favorable outcome value</Label>
              <Input id="favorable_outcome" placeholder="1 or 'approved'"
                value={form.favorable_outcome}
                onChange={(e) => setForm({ ...form, favorable_outcome: e.target.value })} />
              <p className="text-xs text-ink-500 mt-1">The value of the outcome column that represents a favorable decision.</p>
            </div>
            <div>
              <Label htmlFor="protected_attributes">Protected attributes</Label>
              <Input id="protected_attributes" placeholder="race, gender, age"
                value={form.protected_attributes}
                onChange={(e) => setForm({ ...form, protected_attributes: e.target.value })} />
              <p className="text-xs text-ink-500 mt-1">Comma-separated list — columns to monitor for disparate impact.</p>
            </div>
          </CardBody>
        </Card>

        {error && (
          <div className="text-sm text-accent-red bg-red-50 border border-red-200 rounded px-3 py-2">
            {error}
          </div>
        )}
        <div className="flex gap-3">
          <Button type="submit" disabled={loading}>{loading ? "Creating…" : "Create model"}</Button>
          <Button type="button" variant="secondary" onClick={() => router.back()}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}
