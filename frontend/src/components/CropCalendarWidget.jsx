import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";

const STATES = ["", "Punjab", "Haryana", "Uttar Pradesh", "Maharashtra", "Karnataka", "Tamil Nadu", "West Bengal", "Gujarat", "Rajasthan", "Madhya Pradesh", "Andhra Pradesh", "Telangana", "Bihar", "Odisha", "Keralam", "Assam"];

export default function CropCalendarWidget() {
  const [state, setState] = useState("Punjab");
  const [data, setData] = useState(null);

  const load = async () => {
    const { data } = await api.get(`/agri/crop-calendar${state ? `?state=${encodeURIComponent(state)}` : ""}`);
    setData(data);
  };
  useEffect(() => { load(); }, [state]); // eslint-disable-line

  return (
    <Widget title="CROP CALENDAR"
      status={<StatusPill tone="info">ICAR · MoAFW</StatusPill>}
      testid="crop-calendar-widget">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <div className="data-label">STATE</div>
          <select value={state} onChange={(e) => setState(e.target.value)} className="w-full" data-testid="crop-state">
            {STATES.map((s) => <option key={s} value={s}>{s || "All India"}</option>)}
          </select>
        </div>
        {data && (
          <div>
            <div className="data-label">ACTIVE</div>
            <StatusPill tone="warning">{data.active_season?.toUpperCase()}</StatusPill>
          </div>
        )}
      </div>
      {data?.seasons && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-2">
          {Object.entries(data.seasons).map(([season, crops]) => (
            <div key={season} className={`border p-2 ${data.active_season === season ? "border-[#2979FF] bg-[#1A1D24]" : "border-[#222631]"}`}>
              <div className="data-label">{season.toUpperCase()}</div>
              <ul className="font-mono text-sm mt-1 space-y-1">
                {crops.map((c) => <li key={c}>· {c}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Widget>
  );
}
