import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { Robot, Sparkle } from "@phosphor-icons/react";

const TABS = [
  { id: "earthquakes", label: "Earthquakes", endpoint: "/earth/earthquakes?period=all_week&min_mag=4" },
  { id: "wildfires", label: "Wildfires", endpoint: "/earth/wildfires?limit=60&days=14" },
  { id: "storms", label: "Severe Storms", endpoint: "/earth/storms?limit=60&days=14" },
  { id: "floods", label: "Floods", endpoint: "/earth/floods?limit=40&days=30" },
  { id: "volcanoes", label: "Volcanoes", endpoint: "/earth/volcanoes?limit=40&days=120" },
];

function fmtTime(t) {
  try {
    if (!t) return "—";
    const d = typeof t === "number" ? new Date(t) : new Date(t);
    return d.toUTCString().slice(5, 22);
  } catch { return "—"; }
}

export default function CrisisOS() {
  const [tab, setTab] = useState("earthquakes");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [aiAnalysis, setAiAnalysis] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    setSelected(null);
    setAiAnalysis("");
    const cfg = TABS.find((t) => t.id === tab);
    api.get(cfg.endpoint)
      .then((r) => {
        if (tab === "earthquakes") {
          setItems(r.data.events || []);
        } else {
          setItems((r.data.events || []).map((e) => {
            const geom = (e.geometry || []).slice(-1)[0];
            const c = geom?.coordinates;
            let lat = null, lng = null;
            if (Array.isArray(c)) {
              if (typeof c[0] === "number") { lng = c[0]; lat = c[1]; }
              else if (Array.isArray(c[0])) { lng = c[0][0]; lat = c[0][1]; }
            }
            return {
              id: e.id,
              title: e.title,
              place: e.title,
              time: geom?.date,
              lat, lng,
              sources: (e.sources || []).map((s) => s.url).filter(Boolean),
              link: e.link,
              category: (e.categories || [{}])[0]?.title,
            };
          }));
        }
      })
      .finally(() => setLoading(false));
  }, [tab]);

  const ask = async () => {
    if (!selected) return;
    setAiBusy(true); setAiAnalysis("");
    try {
      const { data } = await api.post("/ai/chat", {
        message: `Analyse this real event. Give risk level (1-5), likely causes, suggested actions for citizens & officials, data limitations. Be concise.`,
        context: selected,
      });
      setAiAnalysis(data.reply);
    } catch (e) {
      setAiAnalysis("AI analysis failed. Try again.");
    } finally { setAiBusy(false); }
  };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div>
        <div className="data-label">/// CRISIS OS · GLOBAL HAZARDS</div>
        <h1 className="font-display text-3xl sm:text-4xl font-black uppercase tracking-tight">
          Live disaster grid
        </h1>
        <p className="text-[#8B949E] text-sm mt-1">
          Sourced live from USGS Earthquake Catalog and NASA EONET. No demo data.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" data-testid="crisis-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            data-testid={`crisis-tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 border font-mono text-xs uppercase tracking-widest ${
              tab === t.id
                ? "border-[#2979FF] bg-[#1A1D24] text-white"
                : "border-[#222631] text-[#8B949E] hover:bg-[#1A1D24]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Widget className="lg:col-span-2" title={`${tab.toUpperCase()} · ${items.length} EVENTS`} testid="crisis-list">
          {loading && <span className="data-label">FETCHING…</span>}
          <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#222631]">
            {items.map((e) => (
              <button
                key={e.id}
                data-testid={`crisis-item-${e.id}`}
                onClick={() => setSelected(e)}
                className={`w-full text-left p-3 hover:bg-[#1A1D24] ${
                  selected?.id === e.id ? "bg-[#1A1D24]" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-sm">
                      {tab === "earthquakes" ? `M${e.mag} · ${e.place}` : e.title}
                    </div>
                    <div className="data-label mt-1">
                      {fmtTime(e.time)} · {e.lat?.toFixed?.(2) ?? "—"}, {e.lng?.toFixed?.(2) ?? "—"}
                    </div>
                  </div>
                  {tab === "earthquakes" && (
                    <StatusPill tone={e.mag >= 6 ? "critical" : e.mag >= 5 ? "warning" : "stable"}>
                      M{e.mag}
                    </StatusPill>
                  )}
                </div>
              </button>
            ))}
            {!loading && items.length === 0 && <div className="data-label p-3">NO EVENTS RETURNED</div>}
          </div>
        </Widget>

        <Widget title="EVENT DETAIL · AI ANALYSIS" status={<StatusPill tone="ai">CLAUDE 4.5</StatusPill>} testid="crisis-detail">
          {!selected && <span className="data-label">SELECT AN EVENT FROM THE LEFT</span>}
          {selected && (
            <div className="flex flex-col gap-3">
              <div>
                <div className="font-mono text-sm">{selected.title || selected.place}</div>
                <div className="data-label mt-1">{fmtTime(selected.time)} · {selected.category || "Seismic"}</div>
              </div>
              <div className="grid grid-cols-2 gap-2 border border-[#222631] p-2">
                <div>
                  <div className="data-label">LAT</div>
                  <div className="font-mono">{selected.lat?.toFixed?.(3) ?? "—"}</div>
                </div>
                <div>
                  <div className="data-label">LNG</div>
                  <div className="font-mono">{selected.lng?.toFixed?.(3) ?? "—"}</div>
                </div>
                {selected.mag != null && (
                  <>
                    <div>
                      <div className="data-label">MAG</div>
                      <div className="font-mono">{selected.mag}</div>
                    </div>
                    <div>
                      <div className="data-label">DEPTH</div>
                      <div className="font-mono">{selected.depth?.toFixed?.(0)} km</div>
                    </div>
                  </>
                )}
              </div>
              <button
                onClick={ask}
                disabled={aiBusy}
                data-testid="crisis-ai-analyse"
                className="flex items-center justify-center gap-2 bg-[#B388FF] hover:bg-purple-500 text-black font-mono uppercase tracking-widest text-xs py-2 disabled:opacity-50"
              >
                <Sparkle size={14} weight="fill" /> {aiBusy ? "ANALYSING…" : "AI ANALYSIS"}
              </button>
              {aiAnalysis && (
                <pre className="whitespace-pre-wrap text-sm font-body text-[#E6E8EC] border border-[#222631] p-2 leading-relaxed">
                  {aiAnalysis}
                </pre>
              )}
              <div className="flex flex-wrap gap-2 mt-1">
                {(selected.sources || []).slice(0, 4).map((s) => (
                  <a key={s} href={s} target="_blank" rel="noreferrer" className="text-[#2979FF] text-xs underline font-mono">
                    SOURCE ↗
                  </a>
                ))}
                {selected.url && (
                  <a href={selected.url} target="_blank" rel="noreferrer" className="text-[#2979FF] text-xs underline font-mono">
                    USGS ↗
                  </a>
                )}
              </div>
            </div>
          )}
        </Widget>
      </div>
    </div>
  );
}
