import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { ChatCircleDots, PaperPlaneRight, Trash, Plus } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

const CATEGORIES = ["general", "disasters", "climate", "agriculture", "water", "energy", "policy"];

export default function CommunityThreads() {
  const { user } = useAuth();
  const [threads, setThreads] = useState([]);
  const [selected, setSelected] = useState(null);
  const [thread, setThread] = useState(null);
  const [replies, setReplies] = useState([]);
  const [reply, setReply] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [draft, setDraft] = useState({ topic: "", body: "", category: "general" });

  const load = async () => {
    const { data } = await api.get(`/threads${filterCat ? `?category=${filterCat}` : ""}`);
    setThreads(data.threads || []);
  };
  useEffect(() => { load(); }, [filterCat]); // eslint-disable-line

  const open = async (t) => {
    setSelected(t);
    const { data } = await api.get(`/threads/${t.id}`);
    setThread(data.thread);
    setReplies(data.replies || []);
  };

  const create = async (e) => {
    e.preventDefault();
    if (!draft.topic || !draft.body) return toast.error("Topic + body required");
    const { data } = await api.post("/threads", draft);
    setNewOpen(false);
    setDraft({ topic: "", body: "", category: "general" });
    setThreads((t) => [data, ...t]);
    toast.success("Discussion posted");
  };

  const sendReply = async (e) => {
    e.preventDefault();
    if (!reply.trim()) return;
    const { data } = await api.post(`/threads/${selected.id}/replies`, { body: reply });
    setReplies((r) => [...r, data]);
    setReply("");
  };

  const remove = async (id) => {
    if (!window.confirm("Delete discussion?")) return;
    try { await api.delete(`/threads/${id}`); setSelected(null); setThread(null); load(); } catch { toast.error("Failed"); }
  };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <div>
          <div className="data-label">/// COMMUNITY · DISCUSSIONS</div>
          <h1 className="font-display text-3xl font-black uppercase tracking-tight">Talk · learn · coordinate</h1>
          <p className="text-[#8B949E] text-sm mt-1">Citizens, NGOs and researchers discussing planetary issues.</p>
        </div>
        <button onClick={() => setNewOpen((v) => !v)} data-testid="thread-new-toggle"
          className="bg-[#2979FF] hover:bg-blue-600 text-white px-4 py-2 font-mono uppercase tracking-widest text-xs flex items-center gap-2">
          <Plus size={14} /> {newOpen ? "Cancel" : "New thread"}
        </button>
      </div>

      {newOpen && (
        <form onSubmit={create} className="widget" data-testid="thread-form">
          <div className="widget-header"><span className="widget-title">NEW DISCUSSION</span></div>
          <label className="data-label">TOPIC</label>
          <input data-testid="thread-topic" value={draft.topic} onChange={(e) => setDraft({ ...draft, topic: e.target.value })} required className="w-full" />
          <label className="data-label mt-2">CATEGORY</label>
          <select data-testid="thread-category" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} className="w-full">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="data-label mt-2">BODY</label>
          <textarea data-testid="thread-body" rows={4} required value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} className="w-full" />
          <button data-testid="thread-submit" className="bg-[#2979FF] text-white font-mono uppercase tracking-widest text-xs py-3 mt-2">Post</button>
        </form>
      )}

      <div className="flex flex-wrap gap-2" data-testid="thread-filters">
        <button onClick={() => setFilterCat("")} className={`px-3 py-1 border font-mono text-[11px] uppercase tracking-widest ${!filterCat ? "border-[#2979FF] bg-[#1A1D24]" : "border-[#222631] text-[#8B949E]"}`}>All</button>
        {CATEGORIES.map((c) => (
          <button key={c} onClick={() => setFilterCat(c)} data-testid={`thread-filter-${c}`}
            className={`px-3 py-1 border font-mono text-[11px] uppercase tracking-widest ${filterCat === c ? "border-[#2979FF] bg-[#1A1D24]" : "border-[#222631] text-[#8B949E]"}`}>
            {c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Widget className="lg:col-span-1" title={`THREADS · ${threads.length}`} testid="thread-list">
          <div className="divide-y divide-[#222631] max-h-[65vh] overflow-y-auto">
            {threads.map((t) => (
              <button key={t.id} onClick={() => open(t)} data-testid={`thread-${t.id}`}
                className={`block w-full text-left py-2 hover:bg-[#1A1D24] -mx-2 px-2 ${selected?.id === t.id ? "bg-[#1A1D24]" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="font-mono text-sm truncate">{t.topic}</div>
                  <StatusPill tone="muted">{t.category}</StatusPill>
                </div>
                <div className="data-label mt-1 flex items-center gap-2">
                  <ChatCircleDots size={10} /> {t.replies ?? 0} · {t.user_name} · {new Date(t.created_at).toLocaleDateString()}
                </div>
              </button>
            ))}
            {threads.length === 0 && <div className="data-label p-2">NO DISCUSSIONS YET — START ONE.</div>}
          </div>
        </Widget>

        <Widget className="lg:col-span-2" title={thread?.topic?.toUpperCase() || "SELECT A THREAD"} testid="thread-detail"
          status={thread && <StatusPill tone="muted">{thread.category}</StatusPill>}
          action={thread && (thread.user_id === user?.id || user?.role === "admin") && (
            <button onClick={() => remove(thread.id)} className="text-[#FF3333] p-1 border border-[#222631]" data-testid="thread-delete">
              <Trash size={12} />
            </button>
          )}>
          {!thread && <span className="data-label">PICK A THREAD ON THE LEFT</span>}
          {thread && (
            <>
              <div className="border border-[#222631] p-3" data-testid="thread-body-view">
                <div className="font-mono text-sm">{thread.user_name} · {new Date(thread.created_at).toLocaleString()}</div>
                <pre className="whitespace-pre-wrap text-sm font-body mt-2 leading-relaxed">{thread.body}</pre>
              </div>
              <div className="divide-y divide-[#222631] max-h-[40vh] overflow-y-auto">
                {replies.map((r) => (
                  <div key={r.id} className="py-2" data-testid={`reply-${r.id}`}>
                    <div className="data-label">{r.user_name} · {new Date(r.created_at).toLocaleString()}</div>
                    <pre className="whitespace-pre-wrap text-sm font-body leading-relaxed">{r.body}</pre>
                  </div>
                ))}
                {replies.length === 0 && <div className="data-label py-2">NO REPLIES YET</div>}
              </div>
              <form onSubmit={sendReply} className="flex gap-2 mt-2" data-testid="reply-form">
                <input data-testid="reply-input" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Add a reply…" className="flex-1" />
                <button className="bg-[#2979FF] text-white px-4 font-mono uppercase tracking-widest text-xs flex items-center gap-2" data-testid="reply-send">
                  <PaperPlaneRight size={12} /> Reply
                </button>
              </form>
            </>
          )}
        </Widget>
      </div>
    </div>
  );
}
