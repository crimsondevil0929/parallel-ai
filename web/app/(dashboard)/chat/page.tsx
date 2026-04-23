"use client";
import { useState, useRef, useEffect } from "react";
import { Card, CardBody, Button, Textarea } from "@/components/ui";

type Message = { role: "user" | "assistant"; content: string };

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [streaming, setStreaming] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function send() {
    const q = input.trim();
    if (!q || streaming) return;
    setInput("");
    setStreaming(true);
    setMessages((m) => [...m, { role: "user", content: q }, { role: "assistant", content: "" }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message: q }),
      });
      if (!res.body) throw new Error("No response body");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const chunk = JSON.parse(line);
            if (chunk.type === "text") {
              setMessages((m) => {
                const copy = [...m];
                copy[copy.length - 1] = {
                  role: "assistant",
                  content: copy[copy.length - 1].content + chunk.text,
                };
                return copy;
              });
            } else if (chunk.type === "done") {
              setSessionId(chunk.sessionId);
            } else if (chunk.type === "error") {
              setMessages((m) => {
                const copy = [...m];
                copy[copy.length - 1] = { role: "assistant", content: `Error: ${chunk.error}` };
                return copy;
              });
            }
          } catch { /* ignore partial JSON */ }
        }
      }
    } catch (err) {
      setMessages((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { role: "assistant", content: "Error contacting the assistant." };
        return copy;
      });
    } finally {
      setStreaming(false);
    }
  }

  const suggestions = [
    "Is my underwriting model SR 11-7 compliant?",
    "Explain the four-fifths rule with my data",
    "What do I need for Colorado AI Act June 2026?",
    "Draft the principal reasons for a denial letter",
  ];

  return (
    <div className="max-w-4xl mx-auto p-8 h-screen flex flex-col">
      <header className="mb-6">
        <p className="text-xs uppercase tracking-widest text-ink-500 mb-2">AI assistant</p>
        <h1 className="font-serif text-4xl text-ink-900">Ask Parallel</h1>
        <p className="text-ink-600 mt-1 text-sm">
          Grounded in your model inventory and the latest analyses.
        </p>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto mb-4 space-y-4 pr-2">
        {messages.length === 0 && (
          <div className="grid md:grid-cols-2 gap-2">
            {suggestions.map((s) => (
              <button key={s}
                onClick={() => setInput(s)}
                className="text-left bg-white border border-ink-200 rounded-lg p-3 text-sm text-ink-700 hover:border-ink-400 transition-colors">
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={
              m.role === "user"
                ? "bg-ink-900 text-ink-50 rounded-lg px-4 py-2.5 max-w-[80%] text-sm"
                : "bg-white border border-ink-200 rounded-lg px-4 py-3 max-w-[85%] text-sm leading-relaxed whitespace-pre-wrap"
            }>
              {m.content || (m.role === "assistant" && streaming ? "…" : "")}
            </div>
          </div>
        ))}
      </div>

      <Card>
        <CardBody className="p-3">
          <div className="flex gap-2 items-end">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
              }}
              placeholder="Ask about SR 11-7, fair lending, drift, or the Colorado AI Act…"
              rows={2}
              className="flex-1 border-0 focus:ring-0 resize-none"
            />
            <Button onClick={send} disabled={streaming || !input.trim()}>
              {streaming ? "…" : "Send"}
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
