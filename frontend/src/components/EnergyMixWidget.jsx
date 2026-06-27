import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";

const COUNTRIES = [
  ["IN", "India"], ["US", "United States"], ["CN", "China"], ["DE", "Germany"],
  ["BR", "Brazil"], ["GB", "United Kingdom"], ["FR", "France"], ["JP", "Japan"],
  ["NO", "Norway"], ["AU", "Australia"], ["ZA", "South Africa"], ["RU", "Russia"],
];

const COLOR = {
  "EG.ELC.RNEW.ZS": "#00E676",
  "EG.ELC.FOSL.ZS": "#FF6F00",
  "EG.ELC.HYRO.ZS": "#00B8FF",
  "EG.ELC.NUCL.ZS": "#B388FF",
};

export default function EnergyMixWidget() {
  const [country, setCountry] = useState("IN");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/energy/mix?country=${country}`);
      setData(data);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [country]); // eslint-disable-line

  const inds = data?.indicators || [];
  const pct = inds.filter((i) => i.code.endsWith(".ZS") && COLOR[i.code]);
  const total = pct.reduce((s, i) => s + (i.value || 0), 0);

  return (
    <Widget title="ELECTRICITY MIX"
      status={<StatusPill tone="info">WORLD BANK</StatusPill>}
      testid="energy-mix-widget"
      action={
        <select value={country} onChange={(e) => setCountry(e.target.value)} className="text-[11px]" data-testid="energy-country">
          {COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
      }>
      {loading && <span className="data-label">LOADING WORLD BANK…</span>}
      {pct.length > 0 && (
        <>
          <div className="h-3 flex w-full overflow-hidden border border-[#222631]">
            {pct.map((i) => (
              <div key={i.code} style={{ width: `${(i.value / (total || 100)) * 100}%`, background: COLOR[i.code] }} title={`${i.label}: ${i.value.toFixed(1)}%`} />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 mt-1">
            {pct.map((i) => (
              <div key={i.code} className="flex items-center gap-2 text-xs">
                <span className="w-3 h-3" style={{ background: COLOR[i.code] }} />
                <span className="font-mono">{i.label.replace(" electricity", "").replace(" output", "")}</span>
                <span className="font-mono ml-auto">{i.value?.toFixed(1)}%</span>
                <span className="data-label">{i.year}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="grid grid-cols-2 gap-2 mt-2">
        {inds.filter((i) => !i.code.endsWith(".ZS")).map((i) => (
          <div key={i.code} className="border border-[#222631] p-2">
            <div className="data-label">{i.label}</div>
            <div className="font-mono text-lg">{Number(i.value).toLocaleString(undefined, { maximumFractionDigits: 1 })}</div>
            <div className="data-label">YEAR {i.year}</div>
          </div>
        ))}
      </div>
    </Widget>
  );
}
