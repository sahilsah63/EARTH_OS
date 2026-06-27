import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget, Metric } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import {
  Pulse, Drop, ArrowRight, MapPin, Lightning, Plant, Globe as GlobeIcon,
  Robot, Newspaper,
} from "@phosphor-icons/react";

function aqiTone(aqi) {
  if (aqi == null) return "muted";
  if (aqi <= 50) return "stable";
  if (aqi <= 100) return "warning";
  return "critical";
}
function aqiLabel(aqi) {
  if (aqi == null) return "—";
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Moderate";
  if (aqi <= 150) return "Unhealthy (sens.)";
  if (aqi <= 200) return "Unhealthy";
  if (aqi <= 300) return "Very unhealthy";
  return "Hazardous";
}

const DEFAULT_LOC = { name: "Delhi", lat: 28.6139, lng: 77.209 };

export default function Dashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [loc] = useState({
    name: user?.city || DEFAULT_LOC.name,
    lat: user?.lat ?? DEFAULT_LOC.lat,
    lng: user?.lng ?? DEFAULT_LOC.lng,
  });
  const [city, setCity] = useState(null);
  const [quakes, setQuakes] = useState([]);
  const [disasters, setDisasters] = useState([]);
  const [briefing, setBriefing] = useState("");
  const [briefingLoading, setBriefingLoading] = useState(true);
  const [india, setIndia] = useState([]);
  const [triggers, setTriggers] = useState([]);

  useEffect(() => {
    api.get(`/earth/city-status?lat=${loc.lat}&lng=${loc.lng}`).then((r) => setCity(r.data)).catch(() => {});
    api.get("/earth/earthquakes?period=all_day&min_mag=4").then((r) => setQuakes(r.data.events || [])).catch(() => {});
    api.get("/earth/disasters?status=open&limit=8&days=7").then((r) => setDisasters(r.data.events || [])).catch(() => {});
    api.get("/earth/india-status").then((r) => setIndia(r.data.cities || [])).catch(() => {});
    api.get("/alerts/check").then((r) => {
      const trg = r.data.triggered || [];
      setTriggers(trg);
      if (trg.length && "Notification" in window && Notification.permission === "granted") {
        trg.slice(0, 3).forEach((t) => {
          try {
            new Notification(`Earth OS · ${t.type.toUpperCase()} alert`, {
              body: `${t.city}: ${t.type} at ${Number(t.value).toFixed(1)} (threshold ${t.threshold})`,
              icon: "/favicon.ico",
            });
          } catch {}
        });
      }
    }).catch(() => {});
    api.get("/ai/briefing")
      .then((r) => setBriefing(r.data.briefing || ""))
      .catch((e) => {
        const detail = e?.response?.data?.detail || "";
        const budget = String(detail).toLowerCase().includes("budget");
        setBriefing(budget
          ? "AI briefing unavailable — Emergent LLM Key budget exhausted. Add balance from Profile → Universal Key → Add Balance to resume Claude-powered briefings."
          : "AI briefing temporarily unavailable. Try again shortly.");
      })
      .finally(() => setBriefingLoading(false));
  }, [loc.lat, loc.lng]);

  const w = city?.weather?.current;
  const a = city?.aqi?.current;
  const aqi = a?.us_aqi;
  const topQuake = quakes[0];
  const criticalDisaster = disasters[0];

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <div>
          <div className="data-label">/// EARTH OS COMMAND CENTRE</div>
          <h1 className="font-display text-3xl sm:text-4xl font-black uppercase tracking-tight mt-1">
            Operator: {user?.name || "Guest"}
          </h1>
          <p className="data-label mt-1">
            HOME · {loc.name} · {loc.lat.toFixed(2)}, {loc.lng.toFixed(2)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill tone="stable">LIVE</StatusPill>
          <StatusPill tone={criticalDisaster ? "warning" : "stable"}>
            {disasters.length} ACTIVE EVENTS
          </StatusPill>
          {topQuake && topQuake.mag >= 6 && (
            <StatusPill tone="critical">QUAKE M{topQuake.mag}</StatusPill>
          )}
        </div>
      </div>

      {/* Triggered alerts banner */}
      {triggers.length > 0 && (
        <div className="border border-[#FFAB00] bg-[#FFAB00]/10 p-3" data-testid="triggered-alerts-banner">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="pulse-dot" style={{ background: "#FFAB00", color: "#FFAB00" }} />
              <span className="font-mono text-sm uppercase tracking-widest">
                {triggers.length} smart alert{triggers.length > 1 ? "s" : ""} triggered
              </span>
            </div>
            <a href="/app/alerts" className="text-[#FFAB00] font-mono text-xs uppercase tracking-widest hover:underline">Manage →</a>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-2">
            {triggers.slice(0, 3).map((t) => (
              <div key={t.alert_id} className="border border-[#FFAB00]/50 p-2" data-testid={`trigger-${t.alert_id}`}>
                <div className="font-mono text-sm">{t.type.toUpperCase()} · {t.city}</div>
                <div className="data-label">VALUE {Number(t.value).toFixed(1)} · THRESHOLD {t.threshold}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Emergency banner */}
      {topQuake?.mag >= 6 && (
        <div
          className="border border-[#FF3333] bg-[#FF3333]/10 p-3 flex items-center justify-between"
          data-testid="emergency-banner"
        >
          <div className="flex items-center gap-3">
            <span className="pulse-dot" style={{ background: "#FF3333", color: "#FF3333" }} />
            <span className="font-mono text-sm">
              CRITICAL · M{topQuake.mag} · {topQuake.place}
            </span>
          </div>
          <a
            href={topQuake.url}
            target="_blank"
            rel="noreferrer"
            className="text-[#FF3333] font-mono text-xs uppercase tracking-widest hover:underline"
          >
            Source ↗
          </a>
        </div>
      )}

      {/* Top metrics row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4" data-testid="metrics-row">
        <Widget title="LOCAL TEMP" status={<StatusPill tone="info">{loc.name}</StatusPill>} testid="widget-temp">
          <Metric label="Now" value={w?.temperature_2m ?? "—"} unit="°C" testid="metric-temp" />
          <span className="data-label">FEELS · WIND {w?.wind_speed_10m ?? "—"} km/h</span>
        </Widget>
        <Widget title="AIR QUALITY" status={<StatusPill tone={aqiTone(aqi)}>{aqiLabel(aqi)}</StatusPill>} testid="widget-aqi">
          <Metric label="US AQI" value={aqi ?? "—"} testid="metric-aqi" />
          <span className="data-label">PM2.5 {a?.pm2_5 ?? "—"} µg/m³</span>
        </Widget>
        <Widget title="ACTIVE DISASTERS" status={<StatusPill tone="warning">EONET</StatusPill>} testid="widget-disasters">
          <Metric label="Open events (7d)" value={disasters.length} testid="metric-disasters" />
          <span className="data-label">{disasters[0]?.title?.slice(0, 36) || "—"}</span>
        </Widget>
        <Widget title="SEISMIC · 24H" status={<StatusPill tone={topQuake?.mag >= 5 ? "warning" : "stable"}>USGS</StatusPill>} testid="widget-quakes">
          <Metric label="Magnitude ≥ 4" value={quakes.length} testid="metric-quakes" />
          <span className="data-label">{topQuake ? `TOP M${topQuake.mag} · ${topQuake.place.slice(0, 28)}` : "—"}</span>
        </Widget>
      </div>

      {/* AI Briefing & Disasters */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Widget
          className="lg:col-span-2"
          title="AI BRIEFING · CLAUDE SONNET 4.5"
          status={<StatusPill tone="ai">ON-DEMAND</StatusPill>}
          action={
            <button
              data-testid="open-ai-button"
              onClick={() => nav("/app/ai")}
              className="text-[11px] font-mono uppercase tracking-widest text-[#B388FF] hover:text-white"
            >
              Open chat →
            </button>
          }
          testid="widget-ai-briefing"
        >
          {briefingLoading ? (
            <div className="data-label">SUMMARISING TODAY'S PLANET…</div>
          ) : (
            <pre className="whitespace-pre-wrap font-body text-sm text-[#E6E8EC] leading-relaxed">
              {briefing}
            </pre>
          )}
        </Widget>

        <Widget title="OPEN DISASTERS · EONET" testid="widget-active-disasters">
          {disasters.slice(0, 6).map((d) => (
            <a
              key={d.id}
              href={d.link}
              target="_blank"
              rel="noreferrer"
              className="flex items-start justify-between gap-2 border-t border-dashed border-[#222631] pt-2 hover:bg-[#1A1D24] -mx-2 px-2"
            >
              <div className="flex flex-col">
                <span className="text-sm">{d.title}</span>
                <span className="data-label">{d.category}</span>
              </div>
              <ArrowRight size={14} className="text-[#8B949E] mt-1" />
            </a>
          ))}
          {disasters.length === 0 && <span className="data-label">NO OPEN EVENTS RETURNED</span>}
        </Widget>
      </div>

      {/* India + Quick links */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Widget className="lg:col-span-2" title="INDIA STATUS · KEY CITIES" testid="widget-india">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {india.map((c) => (
              <div key={c.name} className="border border-[#222631] p-3" data-testid={`india-city-${c.name.toLowerCase()}`}>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm">{c.name}</span>
                  <StatusPill tone={aqiTone(c.aqi)}>{aqiLabel(c.aqi)}</StatusPill>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-2 text-center">
                  <div>
                    <div className="data-label">TEMP</div>
                    <div className="font-mono">{c.temp ?? "—"}°</div>
                  </div>
                  <div>
                    <div className="data-label">AQI</div>
                    <div className="font-mono">{c.aqi ?? "—"}</div>
                  </div>
                  <div>
                    <div className="data-label">RAIN</div>
                    <div className="font-mono">{c.precip ?? 0}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Widget>

        <Widget title="QUICK NAV" testid="widget-quicknav">
          {[
            { i: GlobeIcon, label: "3D Globe", to: "/app/globe" },
            { i: Pulse, label: "CrisisOS", to: "/app/crisis" },
            { i: Robot, label: "AI Assistant", to: "/app/ai" },
            { i: Plant, label: "Agriculture", to: "/app/agriculture" },
            { i: Drop, label: "Water OS", to: "/app/water" },
            { i: Lightning, label: "Energy", to: "/app/energy" },
            { i: Newspaper, label: "Research Hub", to: "/app/research" },
            { i: MapPin, label: "Citizen Report", to: "/app/report" },
          ].map((x) => {
            const Icon = x.i;
            return (
              <button
                key={x.to}
                data-testid={`quicknav-${x.label.toLowerCase().replace(/\s+/g, "-")}`}
                onClick={() => nav(x.to)}
                className="flex items-center justify-between border-t border-dashed border-[#222631] pt-2 hover:bg-[#1A1D24] -mx-2 px-2 text-left"
              >
                <div className="flex items-center gap-2">
                  <Icon size={14} />
                  <span className="font-mono text-xs uppercase tracking-wider">{x.label}</span>
                </div>
                <ArrowRight size={12} className="text-[#8B949E]" />
              </button>
            );
          })}
        </Widget>
      </div>
    </div>
  );
}
