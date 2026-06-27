import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";

export default function ForestTrendWidget() {
  const [country, setCountry] = useState("IN");
  const [series, setSeries] = useState([]);

  useEffect(() => {
    api.get(`/forest/trend?country=${country}`).then((r) => setSeries(r.data.series || []));
  }, [country]);

  const yrs = series.map((p) => p.year);
  const pcts = series.map((p) => p.pct);
  const minY = pcts.length ? Math.min(...pcts) : 0;
  const maxY = pcts.length ? Math.max(...pcts) : 100;
  const first = pcts[0], last = pcts[pcts.length - 1];
  const delta = first != null && last != null ? last - first : null;
  const W = 400, H = 120, P = 22;
  const x = (i) => P + (i / (Math.max(1, yrs.length - 1))) * (W - 2 * P);
  const y = (v) => H - P - ((v - minY) / (maxY - minY || 1)) * (H - 2 * P);

  return (
    <Widget title="FOREST COVER TREND"
      status={<StatusPill tone="info">WB AG.LND.FRST.ZS</StatusPill>}
      testid="forest-trend"
      action={
        <select value={country} onChange={(e) => setCountry(e.target.value)} className="text-[11px]" data-testid="forest-country">
          {[["IN", "India"], ["US", "USA"], ["BR", "Brazil"], ["ID", "Indonesia"], ["CN", "China"], ["CD", "DR Congo"], ["NO", "Norway"]].map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
      }>
      {pcts.length > 0 ? (
        <>
          <div className="flex items-end gap-4">
            <div>
              <div className="data-label">LATEST</div>
              <div className="font-mono text-2xl">{last?.toFixed(2)}%</div>
              <div className="data-label">{yrs[yrs.length - 1]}</div>
            </div>
            <div>
              <div className="data-label">CHANGE SINCE {yrs[0]}</div>
              <div className={`font-mono text-2xl ${delta > 0 ? "text-[#00E676]" : "text-[#FF6F00]"}`}>
                {delta > 0 ? "+" : ""}{delta?.toFixed(2)}%
              </div>
            </div>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
            <polyline
              fill="none"
              stroke="#00E676"
              strokeWidth="2"
              points={pcts.map((p, i) => `${x(i)},${y(p)}`).join(" ")}
            />
            {pcts.map((p, i) => (
              <circle key={i} cx={x(i)} cy={y(p)} r="2" fill="#00E676" />
            ))}
            <text x={P} y={12} fill="#8B949E" fontSize="9" fontFamily="monospace">{yrs[0]} → {yrs[yrs.length - 1]}</text>
          </svg>
        </>
      ) : <span className="data-label">LOADING…</span>}
    </Widget>
  );
}
