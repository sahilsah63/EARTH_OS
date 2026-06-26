import React, { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { StatusPill } from "@/components/StatusDot";
import { PaperPlaneRight, Robot, User as UserIcon, Sparkle } from "@phosphor-icons/react";
import { toast } from "sonner";

const SUGGESTIONS = [
  "Why are floods increasing in Assam?",
  "Show countries facing water stress.",
  "Compare Uttar Pradesh and Maharashtra on agriculture.",
  "Explain today's biggest disaster.",
  "What is air quality risk in Delhi this week?",
  "How is renewable energy adoption changing globally?",
];

export default function AIAssistant() {
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    api.get("/ai/history").then((r) => {
      const hist = (r.data.messages || []).flatMap((m) => [
        { role: "user", text: m.user_message, ts: m.created_at },
        { role: "ai", text: m.reply, ts: m.created_at },
      ]);
      setMsgs(hist);
    }).catch(() => {});
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  const send = async (text) => {
    const q = (text ?? input).trim();
    if (!q) return;
    setInput("");
    setMsgs((m) => [...m, { role: "user", text: q }]);
    setBusy(true);
    try {
      const { data } = await api.post("/ai/chat", { message: q, session_id: sessionId });
      setSessionId(data.session_id);
      setMsgs((m) => [...m, { role: "ai", text: data.reply }]);
    } catch (e) {
      const detail = e?.response?.data?.detail || "";
      const isBudget = String(detail).toLowerCase().includes("budget");
      const msg = isBudget
        ? "AI is temporarily unavailable — Emergent LLM Key budget exhausted. Add balance from Profile → Universal Key → Add Balance to resume."
        : "Sorry, AI service error. Please retry.";
      toast.error(msg);
      setMsgs((m) => [...m, { role: "ai", text: msg }]);
    } finally { setBusy(false); }
  };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4 h-[calc(100vh-48px)]">
      <div className="flex items-end justify-between">
        <div>
          <div className="data-label">/// EARTH OS · AI ASSISTANT</div>
          <h1 className="font-display text-3xl font-black uppercase tracking-tight">
            Claude Sonnet 4.5 · Planetary intel
          </h1>
        </div>
        <StatusPill tone="ai">ONLINE</StatusPill>
      </div>

      <div className="flex-1 border border-[#222631] bg-[#0F1115] overflow-y-auto p-4 flex flex-col gap-4" data-testid="ai-chat-window">
        {msgs.length === 0 && (
          <div className="flex flex-col gap-3">
            <div className="data-label">SUGGESTED QUERIES</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  data-testid={`ai-suggestion-${s.slice(0, 14).replace(/\W+/g, "-")}`}
                  onClick={() => send(s)}
                  className="border border-[#222631] hover:bg-[#1A1D24] text-left p-3 font-mono text-xs uppercase tracking-wider"
                >
                  <Sparkle size={14} weight="fill" className="inline mr-2 text-[#B388FF]" />
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}>
            {m.role === "ai" && (
              <div className="w-7 h-7 border border-[#B388FF] flex items-center justify-center shrink-0">
                <Robot size={14} color="#B388FF" />
              </div>
            )}
            <div
              className={`max-w-[80%] border p-3 ${
                m.role === "user"
                  ? "border-[#2979FF] bg-[#1A1D24]"
                  : "border-[#222631] bg-[#05050a]"
              }`}
            >
              <pre className="whitespace-pre-wrap font-body text-sm leading-relaxed">{m.text}</pre>
            </div>
            {m.role === "user" && (
              <div className="w-7 h-7 border border-[#2979FF] flex items-center justify-center shrink-0">
                <UserIcon size={14} color="#2979FF" />
              </div>
            )}
          </div>
        ))}
        {busy && <div className="data-label">AI THINKING…</div>}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); send(); }}
        className="flex gap-2 border border-[#222631] bg-[#0F1115] p-2"
        data-testid="ai-input-form"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          data-testid="ai-input"
          placeholder="Ask Earth OS anything…"
          className="flex-1"
        />
        <button
          data-testid="ai-send-button"
          disabled={busy}
          className="bg-[#2979FF] hover:bg-blue-600 px-4 text-white font-mono text-xs uppercase tracking-widest flex items-center gap-2 disabled:opacity-50"
        >
          <PaperPlaneRight size={14} /> Send
        </button>
      </form>
    </div>
  );
}
