"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import { Button, Label, Select } from "@/components/ui";

export function DatasetUploader({ modelId }: { modelId: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<"baseline" | "current" | "training" | "scoring" | "validation">("baseline");
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  async function onUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setError("Select a file");
    setLoading(true);
    setError(null);

    try {
      // 1. Get a signed upload destination from the server (knows the org id).
      setProgress("Preparing upload…");
      const initRes = await fetch(`/api/models/${modelId}/datasets/init`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name || file.name,
          kind,
          filename: file.name,
          file_size: file.size,
        }),
      });
      if (!initRes.ok) throw new Error((await initRes.json()).error ?? "init failed");
      const { datasetId, storagePath } = await initRes.json();

      // 2. Upload the file directly to Supabase Storage from the browser.
      setProgress("Uploading file…");
      const supabase = createClient();
      const { error: upErr } = await supabase.storage
        .from("datasets")
        .upload(storagePath, file, { upsert: false, contentType: "text/csv" });
      if (upErr) throw upErr;

      // 3. Ask the server to profile the dataset (runs analytics API).
      setProgress("Profiling dataset…");
      const profileRes = await fetch(`/api/models/${modelId}/datasets/${datasetId}/profile`, {
        method: "POST",
      });
      if (!profileRes.ok) throw new Error((await profileRes.json()).error ?? "profile failed");

      setProgress("Done");
      setFile(null);
      setName("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
      setProgress("");
    }
  }

  return (
    <form onSubmit={onUpload} className="flex flex-wrap items-end gap-3">
      <div className="flex-1 min-w-[200px]">
        <Label htmlFor="dataset-name">Dataset name</Label>
        <input
          id="dataset-name"
          className="w-full bg-white border border-ink-200 rounded-md px-3 py-2 text-sm"
          placeholder="Auto-generated from filename if blank"
          value={name} onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="w-36">
        <Label htmlFor="dataset-kind">Kind</Label>
        <Select id="dataset-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="baseline">Baseline</option>
          <option value="current">Current</option>
          <option value="training">Training</option>
          <option value="scoring">Scoring</option>
          <option value="validation">Validation</option>
        </Select>
      </div>
      <div className="flex-1 min-w-[200px]">
        <Label htmlFor="dataset-file">CSV file</Label>
        <input
          id="dataset-file"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="block w-full text-sm text-ink-700 file:mr-3 file:py-2 file:px-3 file:rounded file:border-0 file:text-xs file:bg-ink-100 file:text-ink-900 hover:file:bg-ink-200"
        />
      </div>
      <Button type="submit" disabled={loading || !file}>
        {loading ? progress || "Uploading…" : "Upload"}
      </Button>
      {error && <div className="w-full text-sm text-accent-red">{error}</div>}
    </form>
  );
}
