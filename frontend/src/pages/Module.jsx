import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget, Metric } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { useAuth } from "@/contexts/AuthContext";
import { Sparkle } from "@phosphor-icons/react";
import MandiWidget from "@/components/MandiWidget";
import SSTWidget from "@/components/SSTWidget";
import PestRiskWidget from "@/components/PestRiskWidget";
import CropCalendarWidget from "@/components/CropCalendarWidget";
import DroughtWidget from "@/components/DroughtWidget";
import EnergyMixWidget from "@/components/EnergyMixWidget";
import CoralRiskWidget from "@/components/CoralRiskWidget";
import ForestTrendWidget from "@/components/ForestTrendWidget";
import { toast } from "sonner";

const MODULE_DEFS = {
  agriculture: {
    title: "Agriculture Brain",
    intro: "Crop calendar, mandi prices, pest pressure and weather forecasts.",
    sections: [
      { id: "rainfall", title: "Rainfall (7d forecast)", endpoint: (lat, lng) => `/earth/weather?lat=${lat}&lng=${lng}` },
    ],
  },
  water: {
    title: "Water OS",
    intro: "Drought / flood risk, rainfall, river hazards and citizen-reported leaks.",
    sections: [
      { id: "rainfall", title: "Rainfall Analysis (7d)", endpoint: (lat, lng) => `/earth/weather?lat=${lat}&lng=${lng}` },
      { id: "flood", title: "Flood Risk (EONET)", endpoint: () => `/earth/floods?limit=20&days=30` },
      { id: "leaks", title: "Leakage Reports (citizen)", endpoint: () => `/reports?category=water_leakage&limit=20` },
    ],
  },
  forest: {
    title: "Forest Guardian",
    intro: "Wildfire activity, deforestation alerts and protected-area trends.",
    sections: [
      { id: "fires", title: "Active Wildfires (EONET)", endpoint: () => `/earth/wildfires?limit=40&days=14` },
      { id: "treecut", title: "Tree-cutting Reports", endpoint: () => `/reports?category=tree_cutting&limit=20` },
    ],
  },
  energy: {
    title: "Energy Brain",
    intro: "Country electricity mix, renewables share and consumption per capita.",
    sections: [
      { id: "renew", title: "Global Renewable Snapshot", endpoint: () => `/earth/global-indicators` },
    ],
  },
  supply: {
    title: "Supply Twin",
    intro: "Active storms disrupting shipping lanes and global supply chains.",
    sections: [
      { id: "storms", title: "Storms on Shipping Lanes", endpoint: () => `/earth/storms?limit=30&days=14` },
      { id: "ports_disasters", title: "Port-affecting Disasters (EONET)", endpoint: () => `/earth/disasters?status=open&limit=20&days=14` },
    ],
  },
  ocean: {
    title: "Ocean Brain",
    intro: "Sea-surface temperature, coral bleaching risk and active storm paths.",
    sections: [
      { id: "storms", title: "Active Storms (EONET)", endpoint: () => `/earth/storms?limit=40&days=14` },
    ],
  },
  earth: {
    title: "Earth Intelligence",
    intro: "Cross-domain planetary indicators powered by World Bank open data.",
    sections: [
      { id: "global", title: "Global Indicators", endpoint: () => `/earth/global-indicators` },
      { id: "india", title: "India Cities Snapshot", endpoint: () => `/earth/india-status` },
    ],
  },
  community: {
    title: "Community",
    intro: "Public reports, volunteers and discussions.",
    sections: [
      { id: "public", title: "Public Reports Feed", endpoint: () => `/reports?limit=30` },
    ],
  },
  organization: {
    title: "Organization Portal",
    intro: "Team dashboards for NGOs and businesses operating in the field.",
    sections: [
      { id: "team_reports", title: "Reports submitted by team", endpoint: () => `/reports?mine=true&limit=30` },
    ],
  },
  government: {
    title: "Government Portal",
    intro: "District-level signals for decision makers.",
    sections: [
      { id: "incidents", title: "Active Incidents (EONET)", endpoint: () => `/earth/disasters?limit=20&days=14` },
      { id: "reports", title: "Citizen Reports", endpoint: () => `/reports?limit=40` },
    ],
  },
};

export default function Module({ slug }) {
  const def = MODULE_DEFS[slug];
  const { user } = useAuth();
  const lat = user?.lat ?? 28.6139;
  const lng = user?.lng ?? 77.209;
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [ai, setAi] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    if (!def) return;
    setLoading(true);
    Promise.all(
      def.sections.map(async (s) => {
        if (!s.endpoint) return [s.id, null];
        try {
          const url = s.endpoint(lat, lng);
          const { data } = await api.get(url);
          return [s.id, data];
        } catch (e) {
          return [s.id, { error: true }];
        }
      })
    ).then((entries) => {
      setData(Object.fromEntries(entries));
      setLoading(false);
    });
  }, [slug]); // eslint-disable-line

  const askAI = async () => {
    setAiBusy(true); setAi("");
    try {
      const { data: r } = await api.post("/ai/chat", {
        message: `Give me an analyst's brief for the ${def.title} module. 5 bullets max, focus on current global signals and one India-specific signal. Be concrete.`,
        context: { module: slug },
      });
      setAi(r.reply);
    } catch { toast.error("AI failed"); } finally { setAiBusy(false); }
  };

  if (!def) return <div className="p-6 data-label">UNKNOWN MODULE</div>;

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <div>
          <div className="data-label">/// {slug.toUpperCase()}</div>
          <h1 className="font-display text-3xl font-black uppercase tracking-tight">{def.title}</h1>
          <p className="text-[#8B949E] text-sm mt-1">{def.intro}</p>
        </div>
        <button onClick={askAI} disabled={aiBusy} data-testid="module-ai-brief"
          className="bg-[#B388FF] hover:bg-purple-500 text-black px-4 py-2 font-mono uppercase tracking-widest text-xs flex items-center gap-2 disabled:opacity-50">
          <Sparkle size={14} weight="fill" /> {aiBusy ? "ANALYSING…" : "AI BRIEF"}
        </button>
      </div>

      {ai && (
        <Widget title="AI ANALYST BRIEF" status={<StatusPill tone="ai">CLAUDE 4.5</StatusPill>} testid="module-ai">
          <pre className="whitespace-pre-wrap text-sm font-body leading-relaxed">{ai}</pre>
        </Widget>
      )}

      {slug === "agriculture" && (
        <>
          <MandiWidget />
          <PestRiskWidget />
          <CropCalendarWidget />
        </>
      )}
      {slug === "water" && <DroughtWidget />}
      {slug === "forest" && <ForestTrendWidget />}
      {slug === "energy" && <EnergyMixWidget />}
      {slug === "ocean" && (
        <>
          <SSTWidget />
          <CoralRiskWidget />
        </>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {def.sections.map((s) => (
          <ModuleSection key={s.id} section={s} data={data[s.id]} loading={loading} slug={slug} />
        ))}
      </div>
    </div>
  );
}

function ModuleSection({ section, data, loading, slug }) {
  return (
    <Widget title={section.title} testid={`module-${slug}-${section.id}`}>
      {loading && <span className="data-label">LOADING…</span>}
      {!loading && !data && <span className="data-label">DATASET PENDING · COMING SOON</span>}
      {data?.error && <span className="data-label">UPSTREAM ERROR</span>}
      {data?.indicators && (
        <div className="grid grid-cols-2 gap-2">
          {data.indicators.map((i) => (
            <div key={i.code} className="border border-[#222631] p-2">
              <div className="data-label">{i.label}</div>
              <div className="font-mono text-lg">{Number(i.value).toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
              <div className="data-label">YEAR {i.year}</div>
            </div>
          ))}
        </div>
      )}
      {data?.cities && (
        <div className="grid grid-cols-2 gap-2">
          {data.cities.map((c) => (
            <div key={c.name} className="border border-[#222631] p-2">
              <div className="font-mono">{c.name}</div>
              <div className="data-label">TEMP {c.temp ?? "—"}° · AQI {c.aqi ?? "—"}</div>
            </div>
          ))}
        </div>
      )}
      {data?.events && (
        <div className="divide-y divide-[#222631]">
          {data.events.slice(0, 6).map((e) => (
            <a key={e.id} href={e.link || e.url} target="_blank" rel="noreferrer" className="block py-2 hover:bg-[#1A1D24] -mx-2 px-2">
              <div className="font-mono text-sm">{e.title || e.place}</div>
              <div className="data-label mt-1">{e.category?.title || e.category || "—"}</div>
            </a>
          ))}
        </div>
      )}
      {data?.reports && (
        <div className="divide-y divide-[#222631] max-h-72 overflow-y-auto">
          {data.reports.slice(0, 10).map((r) => (
            <div key={r.id} className="py-2 -mx-2 px-2">
              <div className="font-mono text-xs uppercase">{r.category}</div>
              <div className="text-sm">{r.description}</div>
              <div className="data-label">{new Date(r.created_at).toLocaleDateString()}</div>
            </div>
          ))}
        </div>
      )}
      {data?.daily && (
        <div className="grid grid-cols-4 gap-2 text-center">
          {(data.daily.time || []).map((d, i) => (
            <div key={d} className="border border-[#222631] p-2">
              <div className="data-label">{new Date(d).toLocaleDateString(undefined, { weekday: "short" })}</div>
              <div className="font-mono">{data.daily.temperature_2m_max?.[i]}°/{data.daily.temperature_2m_min?.[i]}°</div>
              <div className="data-label">{data.daily.precipitation_sum?.[i] ?? 0}mm</div>
            </div>
          ))}
        </div>
      )}
    </Widget>
  );
}
