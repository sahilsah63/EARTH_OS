import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { Download, MagnifyingGlass, Sparkle, FilePdf } from "@phosphor-icons/react";
import { toast } from "sonner";

const QUERIES = [
  { id: "quakes", label: "Earthquakes (24h, ≥4)", endpoint: "/earth/earthquakes?period=all_day&min_mag=4" },
  { id: "wildfires", label: "Wildfires (14d)", endpoint: "/earth/wildfires?limit=80&days=14" },
  { id: "storms", label: "Severe storms (14d)", endpoint: "/earth/storms?limit=80&days=14" },
  { id: "indicators", label: "Global indicators (WB)", endpoint: "/earth/global-indicators" },
  { id: "india", label: "India city snapshot", endpoint: "/earth/india-status" },
];

function toCSV(rows) {
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]);
  const head = keys.join(",");
  const body = rows.map((r) =>
    keys.map((k) => {
      const v = r[k];
      if (v == null) return "";
      const s = typeof v === "object" ? JSON.stringify(v) : String(v);
      return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(",")
  ).join("\n");
  return head + "\n" + body;
}

export default function Research() {
  const [q, setQ] = useState("quakes");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [ai, setAi] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const run = async () => {
    setLoading(true); setRows([]); setAi("");
    try {
      const cfg = QUERIES.find((x) => x.id === q);
      const { data } = await api.get(cfg.endpoint);
      const list = data.events || data.indicators || data.cities || [];
      setRows(list);
    } catch { toast.error("Query failed"); } finally { setLoading(false); }
  };
  useEffect(() => { run(); }, [q]); // eslint-disable-line

  const csv = () => {
    if (!rows.length) return;
    const blob = new Blob([toCSV(rows)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `earthos_${q}.csv`; a.click(); URL.revokeObjectURL(url);
  };

  const pdf = () => {
    if (!rows.length) return;
    const win = window.open("", "_blank");
    if (!win) return toast.error("Popup blocked");
    const keys = Object.keys(rows[0]).slice(0, 8);
    const cfg = QUERIES.find((x) => x.id === q);
    win.document.write(`<!doctype html><html><head><title>Earth OS · ${cfg.label}</title>
      <style>
        body{font-family:'IBM Plex Mono',monospace;color:#111;padding:24px}
        h1{font-family:'Chivo',sans-serif;text-transform:uppercase;letter-spacing:-.02em;margin:0 0 4px}
        .meta{color:#666;font-size:11px;margin-bottom:16px}
        table{border-collapse:collapse;width:100%;font-size:11px}
        th,td{border:1px solid #ccc;padding:6px;text-align:left;vertical-align:top}
        th{background:#111;color:#fff;text-transform:uppercase;font-size:9px;letter-spacing:.1em}
        .ai{border:1px solid #ccc;padding:12px;margin:12px 0;background:#fafafa;white-space:pre-wrap}
      </style></head><body>
      <h1>EARTH OS · ${cfg.label}</h1>
      <div class="meta">Generated ${new Date().toUTCString()} · ${rows.length} rows · earthos.app</div>
      ${ai ? `<div class="ai"><strong>AI ANALYSIS</strong>\n${ai.replace(/</g, "&lt;")}</div>` : ""}
      <table><thead><tr>${keys.map((k) => `<th>${k}</th>`).join("")}</tr></thead>
      <tbody>${rows.slice(0, 200).map((r) => `<tr>${keys.map((k) => `<td>${typeof r[k] === "object" ? JSON.stringify(r[k]) : (r[k] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table>
      <script>setTimeout(()=>window.print(),300)</script>
      </body></html>`);
    win.document.close();
  };

  const summarise = async () => {
    setAiBusy(true); setAi("");
    try {
      const sample = rows.slice(0, 30);
      const { data } = await api.post("/ai/chat", {
        message: `Summarise this dataset for a researcher. 5 bullets max with concrete numbers.`,
        context: { query: q, rows: sample },
      });
      setAi(data.reply);
    } catch { toast.error("AI failed"); } finally { setAiBusy(false); }
  };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div>
        <div className="data-label">/// RESEARCH HUB</div>
        <h1 className="font-display text-3xl font-black uppercase tracking-tight">Open datasets · CSV · AI</h1>
      </div>

      <div className="flex flex-wrap gap-2 items-end">
        <div className="flex flex-col">
          <span className="data-label">QUERY</span>
          <select value={q} onChange={(e) => setQ(e.target.value)} className="min-w-[260px]" data-testid="research-query">
            {QUERIES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </div>
        <button onClick={run} className="bg-[#2979FF] hover:bg-blue-600 text-white px-4 py-2 font-mono uppercase tracking-widest text-xs flex items-center gap-2" data-testid="research-run">
          <MagnifyingGlass size={14} /> Run
        </button>
        <button onClick={csv} disabled={!rows.length} className="border border-[#222631] hover:bg-[#1A1D24] px-4 py-2 font-mono uppercase tracking-widest text-xs flex items-center gap-2 disabled:opacity-50" data-testid="research-csv">
          <Download size={14} /> Export CSV
        </button>
        <button onClick={pdf} disabled={!rows.length} className="border border-[#222631] hover:bg-[#1A1D24] px-4 py-2 font-mono uppercase tracking-widest text-xs flex items-center gap-2 disabled:opacity-50" data-testid="research-pdf">
          <FilePdf size={14} /> Export PDF
        </button>
        <button onClick={summarise} disabled={!rows.length || aiBusy} className="bg-[#B388FF] hover:bg-purple-500 text-black px-4 py-2 font-mono uppercase tracking-widest text-xs flex items-center gap-2 disabled:opacity-50" data-testid="research-ai">
          <Sparkle size={14} weight="fill" /> {aiBusy ? "ANALYSING…" : "AI SUMMARY"}
        </button>
      </div>

      {ai && (
        <Widget title="AI ANALYSIS" status={<StatusPill tone="ai">CLAUDE 4.5</StatusPill>}>
          <pre className="whitespace-pre-wrap text-sm font-body leading-relaxed">{ai}</pre>
        </Widget>
      )}

      <Widget title={`${q.toUpperCase()} · ${rows.length} ROWS`} testid="research-results">
        {loading && <span className="data-label">FETCHING…</span>}
        {!loading && rows.length > 0 && (
          <div className="overflow-x-auto max-h-[60vh]">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="text-left text-[#8B949E] border-b border-[#222631] sticky top-0 bg-[#0F1115]">
                  {Object.keys(rows[0]).slice(0, 8).map((k) => <th key={k} className="p-2">{k}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 200).map((r, i) => (
                  <tr key={i} className="border-b border-[#222631]">
                    {Object.keys(rows[0]).slice(0, 8).map((k) => (
                      <td key={k} className="p-2 truncate max-w-[180px]">
                        {typeof r[k] === "object" ? JSON.stringify(r[k]) : String(r[k] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Widget>
    </div>
  );
}
