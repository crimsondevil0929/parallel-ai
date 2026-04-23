"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Card, CardBody, CardHeader, CardTitle, Button } from "@/components/ui";

type Report = {
  id: string;
  title: string;
  content_markdown: string;
  generated_at: string;
};

export default function GenerateReportPage() {
  const params = useParams();
  const modelId = params.id as string;
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/models/${modelId}/reports`, { method: "POST" });
    setLoading(false);
    if (!res.ok) {
      setError((await res.json()).error ?? "Failed");
      return;
    }
    const { report: r } = await res.json();
    setReport(r);
  }

  function downloadMarkdown() {
    if (!report) return;
    const blob = new Blob([report.content_markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.title.replace(/\s+/g, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function printPDF() {
    window.print();
  }

  return (
    <div className="max-w-4xl mx-auto p-8">
      <div className="mb-6 print:hidden">
        <Link href={`/models/${modelId}`} className="text-sm text-ink-500 hover:text-ink-900">
          ← Back to model
        </Link>
        <div className="flex items-start justify-between mt-2">
          <div>
            <p className="text-xs uppercase tracking-widest text-ink-500 mb-1">Report</p>
            <h1 className="font-serif text-4xl text-ink-900">SR 11-7 Validation Report</h1>
            <p className="text-ink-600 mt-2 text-sm max-w-2xl">
              Claude drafts the report grounded in this model's analyses. Review carefully before signing.
            </p>
          </div>
          <div className="flex gap-2">
            {!report && <Button onClick={generate} disabled={loading}>{loading ? "Drafting…" : "Generate report"}</Button>}
            {report && <Button onClick={downloadMarkdown} variant="secondary">Download .md</Button>}
            {report && <Button onClick={printPDF}>Print / Save PDF</Button>}
          </div>
        </div>
      </div>

      {error && (
        <Card className="border-accent-red mb-4 print:hidden">
          <CardBody className="text-sm text-accent-red">{error}</CardBody>
        </Card>
      )}

      {loading && !report && (
        <Card>
          <CardBody className="py-12 text-center text-ink-500">
            Drafting report with Claude Sonnet — usually takes 20-40 seconds.
          </CardBody>
        </Card>
      )}

      {report && (
        <Card>
          <CardBody>
            <article className="prose prose-sm max-w-none report-content">
              <div dangerouslySetInnerHTML={{ __html: markdownToHtml(report.content_markdown) }} />
            </article>
          </CardBody>
        </Card>
      )}

      <style jsx global>{`
        .report-content h1 { font-family: 'Instrument Serif', serif; font-size: 2.5rem; margin-top: 0; margin-bottom: 1rem; color: #1A1814; }
        .report-content h2 { font-family: 'Instrument Serif', serif; font-size: 1.75rem; margin-top: 2rem; margin-bottom: 0.75rem; color: #1A1814; border-bottom: 1px solid #D8D4C6; padding-bottom: 0.25rem; }
        .report-content h3 { font-size: 1.25rem; margin-top: 1.5rem; color: #1A1814; }
        .report-content p, .report-content li { line-height: 1.7; color: #2A2720; }
        .report-content ul, .report-content ol { padding-left: 1.5rem; margin: 0.75rem 0; }
        .report-content li { margin-bottom: 0.25rem; }
        .report-content strong { color: #1A1814; }
        @media print {
          .report-content h2 { page-break-after: avoid; }
          aside, nav { display: none !important; }
          body { background: white !important; }
        }
      `}</style>
    </div>
  );
}

/** Minimal markdown → HTML. Not a full parser — just handles the shapes Claude produces. */
function markdownToHtml(md: string): string {
  const escape = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const lines = md.split("\n");
  let html = "";
  let inList = false;
  let inOrderedList = false;

  const closeList = () => {
    if (inList) { html += "</ul>"; inList = false; }
    if (inOrderedList) { html += "</ol>"; inOrderedList = false; }
  };

  for (const line of lines) {
    if (/^#{1}\s/.test(line)) { closeList(); html += `<h1>${inline(line.replace(/^#\s/, ""))}</h1>`; continue; }
    if (/^#{2}\s/.test(line)) { closeList(); html += `<h2>${inline(line.replace(/^##\s/, ""))}</h2>`; continue; }
    if (/^#{3}\s/.test(line)) { closeList(); html += `<h3>${inline(line.replace(/^###\s/, ""))}</h3>`; continue; }
    if (/^\s*[-*]\s/.test(line)) {
      if (!inList) { closeList(); html += "<ul>"; inList = true; }
      html += `<li>${inline(line.replace(/^\s*[-*]\s/, ""))}</li>`;
      continue;
    }
    if (/^\s*\d+\.\s/.test(line)) {
      if (!inOrderedList) { closeList(); html += "<ol>"; inOrderedList = true; }
      html += `<li>${inline(line.replace(/^\s*\d+\.\s/, ""))}</li>`;
      continue;
    }
    if (line.trim() === "") { closeList(); continue; }
    closeList();
    html += `<p>${inline(line)}</p>`;
  }
  closeList();

  function inline(text: string): string {
    return escape(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  return html;
}
