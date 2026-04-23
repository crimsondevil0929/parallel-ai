/**
 * Client for the private analytics service (FastAPI).
 * All calls authenticated via a shared internal key.
 */

const BASE_URL = process.env.ANALYTICS_API_URL ?? "http://localhost:8000";
const INTERNAL_KEY = process.env.ANALYTICS_INTERNAL_KEY ?? "dev-internal-key-change-me";

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Key": INTERNAL_KEY,
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Analytics ${path} failed (${res.status}): ${errText}`);
  }
  return (await res.json()) as T;
}

export type AnalysisResult = {
  status: "completed" | "failed";
  analysis_type: string;
  results: Record<string, unknown>;
  error?: string;
};

export const analytics = {
  profile: (dataset_url: string, sample_size = 10_000) =>
    post<AnalysisResult>("/profile", { dataset_url, sample_size }),

  drift: (args: {
    baseline_url: string;
    current_url: string;
    feature_names?: string[];
    n_bins?: number;
  }) => post<AnalysisResult>("/drift", args),

  fairness: (args: {
    dataset_url: string;
    protected_attributes: string[];
    outcome_column: string;
    score_column?: string | null;
    favorable?: unknown;
  }) => post<AnalysisResult>("/fairness", args),

  explainability: (args: {
    dataset_url: string;
    feature_names: string[];
    outcome_column: string;
    sample_size?: number;
  }) => post<AnalysisResult>("/explainability", args),

  llmEvals: (args: {
    dataset_url: string;
    prompt_column?: string;
    expected_column?: string;
    actual_column?: string;
    category_column?: string | null;
  }) => post<AnalysisResult>("/llm-evals", args),
};
