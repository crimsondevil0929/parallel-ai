import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase-server";

/**
 * POST /api/chat
 * Body: { sessionId?: string, message: string, modelId?: string }
 *
 * Streams a Claude response. Claude has access to the user's model inventory
 * and the most recent analyses as grounded context — this is what makes
 * answers regulator-defensible rather than generic LLM noise.
 */

const SYSTEM_PROMPT = `You are a model risk management and fair lending expert assistant built into the Parallel platform. You help compliance officers, CCOs, model validators, and fintech operators at banks and lenders understand:

- SR 11-7 (Federal Reserve Model Risk Management guidance)
- OCC 2011-12 (parallel OCC guidance)
- ECOA / Regulation B (fair lending, adverse action)
- HMDA, §1071 (small business lending data)
- Colorado AI Act (SB 24-205)
- EU AI Act
- NIST AI RMF
- ISO/IEC 42001

Rules:
1. Ground every specific claim in the user's own model inventory and analysis results (provided as context) when possible.
2. If the user asks about a specific regime and the answer depends on their data, reference their analyses by verdict/metric rather than inventing values.
3. Be specific and concrete — cite statute/section numbers where relevant (e.g., "Reg B §1002.9").
4. When discussing fair lending, explain AIR (four-fifths rule), SMD, and BISG proxy methodology clearly.
5. When discussing drift, explain PSI thresholds (0.10 / 0.25) and KS test interpretation.
6. For LLM/genAI questions, reference the Colorado AI Act algorithmic-discrimination provisions (§6-1-1701 et seq., effective June 30, 2026).
7. If you don't know something, say so. Do NOT hallucinate regulatory text.
8. End with a brief bolded caveat: "**This is assistive analytical documentation, not legal or compliance advice.**"

Keep responses tight. Use markdown. Short paragraphs. Lists only when the answer is genuinely list-shaped.`;

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });

  const { data: memberships } = await supabase
    .from("memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1);
  const orgId = memberships?.[0]?.organization_id;
  if (!orgId) return new Response(JSON.stringify({ error: "no org" }), { status: 400 });

  const { sessionId, message, modelId } = await req.json();
  if (typeof message !== "string" || !message.trim()) {
    return new Response(JSON.stringify({ error: "message required" }), { status: 400 });
  }

  // Ensure we have a session
  let sid = sessionId as string | undefined;
  if (!sid) {
    const { data: newSession } = await supabase
      .from("chat_sessions")
      .insert({
        organization_id: orgId,
        user_id: user.id,
        title: message.slice(0, 80),
        model_id: modelId ?? null,
      })
      .select("id")
      .single();
    sid = newSession?.id;
  }

  // Fetch prior messages for context (last 20)
  const { data: history } = await supabase
    .from("chat_messages")
    .select("role, content")
    .eq("session_id", sid!)
    .order("created_at", { ascending: true })
    .limit(20);

  // Save the user message
  await supabase.from("chat_messages").insert({
    session_id: sid!,
    organization_id: orgId,
    role: "user",
    content: message,
  });

  // Build grounded context: the org's models + recent failing analyses
  const { data: models } = await supabase
    .from("models")
    .select("name, tier, status, business_use, compliance_regimes, protected_attributes")
    .eq("organization_id", orgId)
    .limit(20);

  const { data: recentAnalyses } = await supabase
    .from("analyses")
    .select("analysis_type, verdict, created_at, models(name), results")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .limit(10);

  type AnalysisWithModel = {
    analysis_type: string;
    verdict: string | null;
    created_at: string;
    models: { name: string } | null;
    results: Record<string, unknown>;
  };

  const contextMessage = `[GROUNDED CONTEXT — the user's actual model inventory]

Models (${models?.length ?? 0}):
${(models ?? []).map((m) => `  - ${m.name} (${m.tier}, ${m.status}, ${m.business_use ?? "no use"}) — regimes: [${(m.compliance_regimes ?? []).join(", ")}]`).join("\n") || "  (none)"}

Recent analyses:
${((recentAnalyses ?? []) as unknown as AnalysisWithModel[]).map((a) => {
    const r = a.results as { overall_verdict?: string; worst_psi?: number; n_features_failed?: number };
    let summary = "";
    if (a.analysis_type === "drift" && r.worst_psi !== undefined) {
      summary = ` worst_psi=${r.worst_psi.toFixed(3)} fails=${r.n_features_failed ?? 0}`;
    }
    return `  - ${a.analysis_type} on ${a.models?.name ?? "?"} → ${a.verdict ?? "?"}${summary}`;
  }).join("\n") || "  (none)"}
`;

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });

  // Stream the response
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const response = await anthropic.messages.create({
          model: "claude-haiku-4-5-20251001",
          max_tokens: 1500,
          system: SYSTEM_PROMPT,
          messages: [
            { role: "user", content: contextMessage },
            ...((history ?? []).map((h) => ({ role: h.role as "user" | "assistant", content: h.content }))),
            { role: "user", content: message },
          ],
          stream: true,
        });

        let fullText = "";
        for await (const event of response) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            fullText += event.delta.text;
            controller.enqueue(encoder.encode(JSON.stringify({ type: "text", text: event.delta.text }) + "\n"));
          }
        }

        // Save the assistant message
        await supabase.from("chat_messages").insert({
          session_id: sid!,
          organization_id: orgId,
          role: "assistant",
          content: fullText,
        });

        controller.enqueue(encoder.encode(JSON.stringify({ type: "done", sessionId: sid }) + "\n"));
        controller.close();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        controller.enqueue(encoder.encode(JSON.stringify({ type: "error", error: msg }) + "\n"));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
