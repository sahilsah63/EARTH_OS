import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";

function sstColor(t) {
  if (t == null) return "#222631";
  // 0–35 °C scale → blue to red
  const x = Math.max(0, Math.min(35, t)) / 35;
  const r = Math.round(40 + x * 215);
  const g = Math.round(80 - x * 60);
  const b = Math.round(220 - x * 200);
  return `rgb(${r},${g},${b})`;
}

export default function SSTWidget() {
  const [grid, setGrid] = useState([]);
  const [hist, setHist] = useState(null);
  const [region, setRegion] = useState({ name: "Bay of Bengal", lat: 15, lng: 88 });

  useEffect(() => {
    api.get("/earth/sst-grid").then((r) => setGrid(r.data.points || []));
  }, []);
  useEffect(() => {
    api.get(`/earth/sst?lat=${region.lat}&lng=${region.lng}&days=7`).then((r) => setHist(r.data));
  }, [region.lat, region.lng]);

  return (
    <Widget
      title="SEA SURFACE TEMPERATURE"
      status={<StatusPill tone="info">OPEN-METEO MARINE · NOAA</StatusPill>}
      testid="sst-widget"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <div className="data-label mb-1">SST GRID (LIVE)</div>
          <div className="grid grid-cols-3 gap-1">
            {grid.map((p) => (
              <button
                key={p.name}
                data-testid={`sst-region-${p.name.replace(/\W+/g, "-").toLowerCase()}`}
                onClick={() => setRegion(p)}
                className={`border p-2 text-left flex flex-col gap-1 hover:scale-[1.02] transition-transform ${region.name === p.name ? "border-[#2979FF]" : "border-[#222631]"}`}
                style={{ background: sstColor(p.sst) + "30" }}
              >
                <span className="font-mono text-[10px] uppercase tracking-wider">{p.name}</span>
                <span className="font-mono text-base" style={{ color: sstColor(p.sst) }}>
                  {p.sst != null ? `${p.sst.toFixed(1)}°C` : "—"}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="data-label mb-1">{region.name.toUpperCase()} · NOW + 7d</div>
          {hist?.summary && (
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div className="border border-[#222631] p-2">
                <div className="data-label">CURRENT SST</div>
                <div className="font-mono text-xl">{hist.summary.current_sst?.toFixed(1)}°C</div>
              </div>
              <div className="border border-[#222631] p-2">
                <div className="data-label">WAVE HEIGHT</div>
                <div className="font-mono text-xl">{hist.summary.current_wave_height?.toFixed(1)} m</div>
              </div>
            </div>
          )}
          {hist?.daily?.wave_height_max?.length > 0 && (
            <div className="border border-[#222631] p-2">
              <div className="data-label mb-2">DAILY WAVE HEIGHT MAX (m)</div>
              <Sparkline values={hist.daily.wave_height_max} labels={hist.daily.time} />
            </div>
          )}
        </div>
      </div>
    </Widget>
  );
}

function Sparkline({ values, labels }) {
  if (!values?.length) return null;
  const W = 280, H = 80, P = 10;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const pts = values.map((v, i) => {
    const x = P + (i / (values.length - 1)) * (W - 2 * P);
    const y = H - P - ((v - min) / (max - min || 1)) * (H - 2 * P);
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <polyline points={pts} fill="none" stroke="#2979FF" strokeWidth="2" />
      {values.map((v, i) => {
        const x = P + (i / (values.length - 1)) * (W - 2 * P);
        const y = H - P - ((v - min) / (max - min || 1)) * (H - 2 * P);
        return <circle key={i} cx={x} cy={y} r="2.5" fill="#2979FF" />;
      })}
      <text x={P} y={12} fill="#8B949E" fontSize="9" fontFamily="monospace">
        {labels?.[0]?.slice(5)} → {labels?.[labels.length - 1]?.slice(5)}
      </text>
    </svg>
  );
}
