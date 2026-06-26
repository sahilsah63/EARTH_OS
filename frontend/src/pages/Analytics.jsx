import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { ArrowsClockwise, Sparkle } from "@phosphor-icons/react";
import { useAuth } from "@/contexts/AuthContext";

const METRICS = [
  { id: "aqi", label: "Air Quality (US AQI)", unit: "AQI", colorize: aqiColor, range: [0, 300] },
  { id: "temperature", label: "Temperature", unit: "°C", colorize: tempColor, range: [-10, 50] },
  { id: "rainfall", label: "Rainfall (now)", unit: "mm", colorize: rainColor, range: [0, 60] },
];

function aqiColor(v) {
  if (v == null) return "#222631";
  if (v <= 50) return "#00E676";
  if (v <= 100) return "#A5E000";
  if (v <= 150) return "#FFAB00";
  if (v <= 200) return "#FF6F00";
  if (v <= 300) return "#FF3333";
  return "#7A0090";
}
function tempColor(t) {
  if (t == null) return "#222631";
  const x = Math.max(-10, Math.min(50, t));
  const ratio = (x + 10) / 60;
  const r = Math.round(60 + ratio * 195);
  const g = Math.round(100 - Math.abs(ratio - 0.5) * 80);
  const b = Math.round(255 - ratio * 230);
  return `rgb(${r},${g},${b})`;
}
function rainColor(v) {
  if (v == null) return "#222631";
  if (v < 1) return "#1A1D24";
  if (v < 5) return "#00B8FF";
  if (v < 15) return "#2979FF";
  if (v < 30) return "#B388FF";
  return "#FF3333";
}

export default function Analytics() {
  const [metric, setMetric] = useState("aqi");
  const [heatmap, setHeatmap] = useState([]);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(14);
  const [forecast, setForecast] = useState(null);
  const [selectedCity, setSelectedCity] = useState(null);
  const [ai, setAi] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    setLoading(true);
    api.get(`/earth/heatmap?metric=${metric}`)
      .then((r) => setHeatmap(r.data.cities || []))
      .finally(() => setLoading(false));
  }, [metric]);

  useEffect(() => {
    const lat = selectedCity?.lat ?? user?.lat ?? 28.6139;
    const lng = selectedCity?.lng ?? user?.lng ?? 77.2090;
    api.get(`/earth/forecast?lat=${lat}&lng=${lng}&days=${days}`)
      .then((r) => setForecast(r.data));
  }, [selectedCity?.lat, selectedCity?.lng, days, user]);

  const askAI = async () => {
    if (!heatmap.length) return;
    setAiBusy(true); setAi("");
    try {
      const ranked = [...heatmap]
        .filter((c) => c.value != null)
        .sort((a, b) => b.value - a.value)
        .slice(0, 10);
      const { data } = await api.post("/ai/chat", {
        message: `Analyse this ${metric.toUpperCase()} heatmap across Indian cities. Give 4 bullets: top 3 hotspots, regional pattern (north/south/east/west), suggested actions, data caveats.`,
        context: { metric, ranked },
      });
      setAi(data.reply);
    } catch (e) {
      setAi("AI unavailable. Top up Emergent LLM Key budget to enable.");
    } finally { setAiBusy(false); }
  };

  const m = METRICS.find((x) => x.id === metric);

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <div>
          <div className="data-label">/// ANALYTICS</div>
          <h1 className="font-display text-3xl font-black uppercase tracking-tight">Heatmaps & forecasts</h1>
          <p className="text-[#8B949E] text-sm mt-1">25 major Indian cities · Open-Meteo · live now.</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill tone="info">LIVE</StatusPill>
          <button onClick={() => setMetric(metric)} className="border border-[#222631] hover:bg-[#1A1D24] p-2" title="Refresh" data-testid="analytics-refresh">
            <ArrowsClockwise size={14} />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" data-testid="analytics-metric-tabs">
        {METRICS.map((x) => (
          <button
            key={x.id}
            data-testid={`analytics-metric-${x.id}`}
            onClick={() => setMetric(x.id)}
            className={`px-3 py-2 border font-mono text-xs uppercase tracking-widest ${
              metric === x.id ? "border-[#2979FF] bg-[#1A1D24] text-white" : "border-[#222631] text-[#8B949E] hover:bg-[#1A1D24]"
            }`}
          >
            {x.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Widget className="lg:col-span-2" title={`HEATMAP · ${m.label.toUpperCase()}`} testid="analytics-heatmap"
          action={
            <button onClick={askAI} disabled={aiBusy} data-testid="analytics-ai"
              className="text-[11px] font-mono uppercase tracking-widest text-[#B388FF] hover:text-white flex items-center gap-1 disabled:opacity-50">
              <Sparkle size={12} weight="fill" /> {aiBusy ? "ANALYSING…" : "AI INSIGHTS"}
            </button>
          }>
          {loading && <span className="data-label">FETCHING LIVE DATA…</span>}
          <div className="grid grid-cols-5 gap-1" data-testid="heatmap-grid">
            {heatmap.map((c) => (
              <button
                key={c.name}
                data-testid={`heatmap-cell-${c.name.toLowerCase().replace(/\s+/g, "-")}`}
                onClick={() => setSelectedCity(c)}
                className={`p-2 border text-left transition-all hover:scale-[1.03] ${
                  selectedCity?.name === c.name ? "border-white" : "border-[#222631]"
                }`}
                style={{ background: m.colorize(c.value) + "30" }}
              >
                <div className="font-mono text-[10px] uppercase tracking-wider truncate">{c.name}</div>
                <div className="font-mono text-base" style={{ color: m.colorize(c.value) }}>
                  {c.value != null ? Number(c.value).toFixed(metric === "rainfall" ? 1 : 0) : "—"}
                </div>
                <div className="data-label">{m.unit}</div>
              </button>
            ))}
          </div>
          <Legend metric={m} />
          {ai && (
            <div className="border border-[#222631] p-3 mt-2">
              <div className="data-label mb-2">AI INSIGHTS</div>
              <pre className="whitespace-pre-wrap text-sm font-body leading-relaxed">{ai}</pre>
            </div>
          )}
        </Widget>

        <Widget title={`FORECAST · ${selectedCity?.name?.toUpperCase() || user?.city?.toUpperCase() || "DELHI"} · ${days}d`} testid="analytics-forecast"
          action={
            <select data-testid="forecast-days" value={days} onChange={(e) => setDays(Number(e.target.value))} className="text-[11px]">
              {[3, 7, 10, 14, 16].map((d) => <option key={d} value={d}>{d}d</option>)}
            </select>
          }>
          {!forecast && <span className="data-label">LOADING…</span>}
          {forecast?.daily && (
            <>
              <ForecastChart daily={forecast.daily} />
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-2">
                {forecast.daily.time?.slice(0, days).map((t, i) => (
                  <div key={t} className="border border-[#222631] p-2" data-testid={`forecast-day-${i}`}>
                    <div className="data-label">{new Date(t).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</div>
                    <div className="font-mono text-lg">
                      <span style={{ color: tempColor(forecast.daily.temperature_2m_max[i]) }}>
                        {Math.round(forecast.daily.temperature_2m_max[i])}°
                      </span>
                      <span className="text-[#8B949E]"> / {Math.round(forecast.daily.temperature_2m_min[i])}°</span>
                    </div>
                    <div className="data-label">
                      {(forecast.daily.precipitation_sum[i] ?? 0).toFixed(1)}mm · {forecast.daily.wind_speed_10m_max[i]?.toFixed(0)} km/h
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </Widget>
      </div>
    </div>
  );
}

function Legend({ metric }) {
  const steps = metric.id === "aqi"
    ? [["0-50", "#00E676"], ["50-100", "#A5E000"], ["100-150", "#FFAB00"], ["150-200", "#FF6F00"], ["200+", "#FF3333"]]
    : metric.id === "temperature"
      ? [["<10°", "#3C64FF"], ["10-25°", "#A0B4FF"], ["25-32°", "#FFD680"], ["32-38°", "#FF7A38"], ["38°+", "#FF3333"]]
      : [["0", "#1A1D24"], ["1-5", "#00B8FF"], ["5-15", "#2979FF"], ["15-30", "#B388FF"], ["30+", "#FF3333"]];
  return (
    <div className="flex flex-wrap items-center gap-2 mt-2">
      <span className="data-label">LEGEND</span>
      {steps.map(([l, c]) => (
        <span key={l} className="flex items-center gap-1 font-mono text-[10px] text-[#8B949E]">
          <span className="w-3 h-3" style={{ background: c }} />
          {l}
        </span>
      ))}
    </div>
  );
}

function ForecastChart({ daily }) {
  const W = 480, H = 160, P = 24;
  const maxT = Math.max(...daily.temperature_2m_max);
  const minT = Math.min(...daily.temperature_2m_min);
  const maxP = Math.max(...(daily.precipitation_sum || [1]), 1);
  const span = maxT - minT || 1;
  const x = (i) => P + (i / (daily.time.length - 1)) * (W - 2 * P);
  const y = (v) => H - P - ((v - minT) / span) * (H - 2 * P);
  const maxLine = daily.temperature_2m_max.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const minLine = daily.temperature_2m_min.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <line x1={P} y1={H - P} x2={W - P} y2={H - P} stroke="#222631" />
      {/* precipitation bars */}
      {daily.precipitation_sum?.map((v, i) => {
        const h = ((v ?? 0) / maxP) * (H - 2 * P) * 0.5;
        return (
          <rect key={i} x={x(i) - 4} y={H - P - h} width="8" height={h} fill="#2979FF" opacity="0.35" />
        );
      })}
      <polyline points={maxLine} fill="none" stroke="#FF6F00" strokeWidth="2" />
      <polyline points={minLine} fill="none" stroke="#A0B4FF" strokeWidth="2" />
      {daily.temperature_2m_max.map((v, i) => (
        <circle key={`mx${i}`} cx={x(i)} cy={y(v)} r="2.5" fill="#FF6F00" />
      ))}
      {daily.temperature_2m_min.map((v, i) => (
        <circle key={`mn${i}`} cx={x(i)} cy={y(v)} r="2.5" fill="#A0B4FF" />
      ))}
      <text x={P} y={14} fill="#8B949E" fontSize="9" fontFamily="monospace">MAX °C</text>
      <text x={P + 60} y={14} fill="#A0B4FF" fontSize="9" fontFamily="monospace">MIN °C</text>
      <text x={P + 120} y={14} fill="#2979FF" fontSize="9" fontFamily="monospace">PRECIP mm (bars)</text>
    </svg>
  );
}
