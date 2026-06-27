import React, { useEffect, useState } from "react";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { api } from "@/lib/api";
import { Sparkle } from "@phosphor-icons/react";
import { toast } from "sonner";

// NASA GIBS provides global daily satellite tile imagery (no key needed).
// We render before/after using two dates of TRUE_COLOR layer.
const TILE_LAYERS = [
  { id: "true_color", label: "Visible (True Color)", layer: "MODIS_Terra_CorrectedReflectance_TrueColor" },
  { id: "fires", label: "Active Fires", layer: "MODIS_Fires_Thermal_Anomalies_Day" },
  { id: "ndvi", label: "Vegetation (NDVI)", layer: "MODIS_Terra_NDVI_8Day" },
];

function gibsUrl(layer, date) {
  // EPSG3857 web mercator tile path for NASA GIBS
  return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${layer}/default/${date}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;
}
function ymd(d) {
  const x = new Date(d);
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, "0")}-${String(x.getUTCDate()).padStart(2, "0")}`;
}

export default function Satellite() {
  const [layer, setLayer] = useState("true_color");
  const [today, setToday] = useState(ymd(Date.now() - 1 * 24 * 3600 * 1000));
  const [past, setPast] = useState(ymd(Date.now() - 30 * 24 * 3600 * 1000));
  const [ai, setAi] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const lay = TILE_LAYERS.find((l) => l.id === layer);

  // Build a single-tile preview using zoom 3, tile (4,3) over India
  const preview = (date) => {
    const z = 3, x = 5, y = 3; // India region approx
    return gibsUrl(lay.layer, date).replace("{z}", z).replace("{x}", x).replace("{y}", y);
  };

  const runCompare = async () => {
    setAiBusy(true); setAi("");
    try {
      const { data } = await api.post("/satellite/compare", {
        layer, before: past, after: today, region: "Indian subcontinent",
      });
      setAi(data.analysis || "");
    } catch (e) {
      const detail = e?.response?.data?.detail || "";
      const budget = String(detail).toLowerCase().includes("budget");
      toast.error(budget
        ? "AI unavailable — top up Emergent LLM Key budget."
        : "Compare failed.");
    } finally { setAiBusy(false); }
  };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <div>
          <div className="data-label">/// SATELLITE INTELLIGENCE</div>
          <h1 className="font-display text-3xl font-black uppercase tracking-tight">Before · After</h1>
          <p className="text-[#8B949E] text-sm mt-1">Source: NASA GIBS daily global imagery. No API key required.</p>
        </div>
        <StatusPill tone="info">NASA · GIBS</StatusPill>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3" data-testid="sat-controls">
        <div>
          <div className="data-label">LAYER</div>
          <select value={layer} onChange={(e) => setLayer(e.target.value)} className="w-full" data-testid="sat-layer">
            {TILE_LAYERS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </div>
        <div>
          <div className="data-label">BEFORE DATE</div>
          <input type="date" value={past} onChange={(e) => setPast(e.target.value)} className="w-full" data-testid="sat-before-date" />
        </div>
        <div>
          <div className="data-label">AFTER DATE</div>
          <input type="date" value={today} onChange={(e) => setToday(e.target.value)} className="w-full" data-testid="sat-after-date" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Widget title={`BEFORE · ${past}`} testid="sat-before">
          <img src={preview(past)} alt="before" className="w-full border border-[#222631]" />
          <span className="data-label">REGION · INDIAN SUBCONTINENT</span>
        </Widget>
        <Widget title={`AFTER · ${today}`} testid="sat-after">
          <img src={preview(today)} alt="after" className="w-full border border-[#222631]" />
          <span className="data-label">REGION · INDIAN SUBCONTINENT</span>
        </Widget>
      </div>

      <Widget title="AI DETECTION (PROVENANCE)" testid="sat-ai"
        action={
          <button onClick={runCompare} disabled={aiBusy} data-testid="sat-ai-compare"
            className="bg-[#B388FF] hover:bg-purple-500 text-black px-3 py-1 font-mono uppercase tracking-widest text-xs flex items-center gap-1 disabled:opacity-50">
            <Sparkle size={12} weight="fill" /> {aiBusy ? "ANALYSING…" : "AI compare"}
          </button>
        }>
        {!ai && (
          <p className="text-sm text-[#8B949E]">
            AI change-detection between two GIBS frames. Compare flood, fire, construction, mining, forest change and urban expansion.
          </p>
        )}
        {ai && <pre className="whitespace-pre-wrap font-body text-sm leading-relaxed" data-testid="sat-ai-output">{ai}</pre>}
      </Widget>
    </div>
  );
}
