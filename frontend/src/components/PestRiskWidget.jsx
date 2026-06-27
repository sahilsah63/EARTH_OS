import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { useAuth } from "@/contexts/AuthContext";

function tone(level) {
  return { HIGH: "critical", MEDIUM: "warning", WATCH: "warning", LOW: "stable" }[level] || "muted";
}

export default function PestRiskWidget() {
  const { user } = useAuth();
  const [lat, setLat] = useState(user?.lat ?? 28.6139);
  const [lng, setLng] = useState(user?.lng ?? 77.209);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async (la, ln) => {
    setLoading(true);
    try {
      const { data } = await api.get(`/agri/pest-risk?lat=${la}&lng=${ln}`);
      setData(data);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(lat, lng); }, []); // eslint-disable-line

  const useGeo = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((p) => {
      setLat(p.coords.latitude); setLng(p.coords.longitude);
      load(p.coords.latitude, p.coords.longitude);
    });
  };

  return (
    <Widget title="PEST PRESSURE FORECAST"
      status={<StatusPill tone="info">ICAR THRESHOLDS + OPEN-METEO</StatusPill>}
      testid="pest-risk-widget"
      action={
        <button onClick={useGeo} className="text-[11px] font-mono uppercase tracking-widest text-[#8B949E] hover:text-white" data-testid="pest-geo">
          Use my location
        </button>
      }>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <div className="data-label">LAT</div>
          <input data-testid="pest-lat" value={lat} onChange={(e) => setLat(e.target.value)} className="w-full" />
        </div>
        <div>
          <div className="data-label">LNG</div>
          <input data-testid="pest-lng" value={lng} onChange={(e) => setLng(e.target.value)} className="w-full" />
        </div>
        <button onClick={() => load(lat, lng)} data-testid="pest-fetch"
          className="bg-[#2979FF] text-white px-3 font-mono text-xs uppercase tracking-widest self-end">
          Re-evaluate
        </button>
      </div>
      {loading && <span className="data-label">EVALUATING…</span>}
      {data && (
        <>
          <div className="grid grid-cols-3 gap-2">
            <div className="border border-[#222631] p-2">
              <div className="data-label">TEMP</div>
              <div className="font-mono text-lg">{data.inputs.temperature_c}°C</div>
            </div>
            <div className="border border-[#222631] p-2">
              <div className="data-label">HUMIDITY</div>
              <div className="font-mono text-lg">{data.inputs.humidity_pct}%</div>
            </div>
            <div className="border border-[#222631] p-2">
              <div className="data-label">RAIN 7D</div>
              <div className="font-mono text-lg">{data.inputs.rainfall_7d_mm}mm</div>
            </div>
          </div>
          <div className="divide-y divide-[#222631]">
            {data.risks.map((r) => (
              <div key={r.pest} className="py-2 flex items-start justify-between gap-2" data-testid={`pest-${r.pest.toLowerCase().replace(/\W+/g, "-")}`}>
                <div>
                  <div className="font-mono text-sm">{r.pest}</div>
                  <div className="text-xs text-[#8B949E] max-w-md">{r.why}</div>
                </div>
                <StatusPill tone={tone(r.level)}>{r.level}</StatusPill>
              </div>
            ))}
          </div>
        </>
      )}
    </Widget>
  );
}
