import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { useAuth } from "@/contexts/AuthContext";

const SEV = {
  extreme: { tone: "critical", color: "#FF3333" },
  severe: { tone: "critical", color: "#FF6F00" },
  moderate: { tone: "warning", color: "#FFAB00" },
  normal: { tone: "stable", color: "#00E676" },
  wet: { tone: "info", color: "#00B8FF" },
  flood_risk: { tone: "critical", color: "#B388FF" },
  unknown: { tone: "muted", color: "#8B949E" },
};

export default function DroughtWidget() {
  const { user } = useAuth();
  const [lat, setLat] = useState(user?.lat ?? 20.5937);
  const [lng, setLng] = useState(user?.lng ?? 78.9629);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = async (la, ln) => {
    setLoading(true);
    try {
      const { data } = await api.get(`/water/drought-risk?lat=${la}&lng=${ln}`);
      setData(data);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(lat, lng); }, []); // eslint-disable-line

  const sev = SEV[data?.severity] || SEV.unknown;

  return (
    <Widget title="DROUGHT / FLOOD RISK · 90-DAY SPI PROXY"
      status={<StatusPill tone="info">ERA5 ARCHIVE</StatusPill>}
      testid="drought-widget">
      <div className="grid grid-cols-3 gap-2">
        <div>
          <div className="data-label">LAT</div>
          <input data-testid="drought-lat" value={lat} onChange={(e) => setLat(e.target.value)} className="w-full" />
        </div>
        <div>
          <div className="data-label">LNG</div>
          <input data-testid="drought-lng" value={lng} onChange={(e) => setLng(e.target.value)} className="w-full" />
        </div>
        <button onClick={() => load(lat, lng)} data-testid="drought-fetch"
          className="bg-[#2979FF] text-white px-3 font-mono text-xs uppercase tracking-widest self-end">
          Evaluate
        </button>
      </div>
      {loading && <span className="data-label">PULLING 5-YEAR BASELINE…</span>}
      {data && (
        <>
          <div className="grid grid-cols-3 gap-2 mt-2">
            <div className="border border-[#222631] p-2">
              <div className="data-label">CURRENT 90D</div>
              <div className="font-mono text-lg">{data.current_rain_mm}mm</div>
            </div>
            <div className="border border-[#222631] p-2">
              <div className="data-label">BASELINE</div>
              <div className="font-mono text-lg">{data.baseline_mean_mm ?? "—"}mm</div>
            </div>
            <div className="border border-[#222631] p-2" style={{ borderColor: sev.color }}>
              <div className="data-label">RATIO</div>
              <div className="font-mono text-lg" style={{ color: sev.color }}>{data.ratio ?? "—"}</div>
            </div>
          </div>
          <div className="border p-3 mt-2" style={{ borderColor: sev.color, background: sev.color + "10" }} data-testid="drought-label">
            <div className="data-label">SEVERITY</div>
            <div className="font-display text-xl font-bold uppercase tracking-tight" style={{ color: sev.color }}>{data.label}</div>
            <div className="text-xs text-[#8B949E] mt-1">{data.source}</div>
          </div>
        </>
      )}
    </Widget>
  );
}
