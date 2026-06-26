import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { MagnifyingGlass, ArrowsClockwise } from "@phosphor-icons/react";

const COMMODITIES = [
  "Onion", "Tomato", "Potato", "Wheat", "Paddy", "Rice", "Cotton", "Maize",
  "Soybean", "Mustard", "Groundnut", "Sugarcane", "Bengal Gram (Whole)",
  "Banana", "Mango", "Garlic", "Ginger", "Apple", "Coconut",
];
const STATES = [
  "", "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat",
  "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Keralam",
  "Madhya Pradesh", "Maharashtra", "Odisha", "Punjab", "Rajasthan",
  "Tamil Nadu", "Telangana", "Uttar Pradesh", "Uttrakhand", "West Bengal",
];

export default function MandiWidget() {
  const [commodity, setCommodity] = useState("Onion");
  const [state, setState] = useState("");
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({});
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("limit", "50");
      if (commodity) params.set("commodity", commodity);
      if (state) params.set("state", state);
      const { data } = await api.get(`/earth/mandi?${params.toString()}`);
      setRows(data.records || []);
      setMeta({ total: data.total, updated: data.updated });
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line

  const filtered = rows.filter((r) => r.modal_price != null);
  const sorted = [...filtered].sort((a, b) => a.modal_price - b.modal_price);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const median = sorted[Math.floor(sorted.length / 2)];

  return (
    <Widget
      title={`MANDI PRICES · ${commodity || "ALL"}${state ? " · " + state.toUpperCase() : ""}`}
      status={<StatusPill tone="info">DATA.GOV.IN</StatusPill>}
      action={
        <button onClick={load} data-testid="mandi-refresh"
          className="text-[11px] font-mono uppercase tracking-widest text-[#8B949E] hover:text-white flex items-center gap-1">
          <ArrowsClockwise size={12} /> Refresh
        </button>
      }
      testid="mandi-widget"
    >
      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="data-label">COMMODITY</div>
          <select data-testid="mandi-commodity" value={commodity} onChange={(e) => setCommodity(e.target.value)} className="w-full">
            <option value="">All</option>
            {COMMODITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <div className="data-label">STATE</div>
          <select data-testid="mandi-state" value={state} onChange={(e) => setState(e.target.value)} className="w-full">
            {STATES.map((s) => <option key={s} value={s}>{s || "All India"}</option>)}
          </select>
        </div>
      </div>
      <button onClick={load} data-testid="mandi-fetch"
        className="bg-[#2979FF] hover:bg-blue-600 text-white px-3 py-2 font-mono uppercase tracking-widest text-xs flex items-center gap-2 self-start">
        <MagnifyingGlass size={12} /> Fetch
      </button>

      {loading && <span className="data-label">FETCHING DATA.GOV.IN…</span>}

      {!loading && rows.length > 0 && (
        <>
          <div className="grid grid-cols-3 gap-2 mt-1">
            <div className="border border-[#222631] p-2">
              <div className="data-label">MIN MODAL ₹/q</div>
              <div className="font-mono text-lg">{min?.modal_price?.toLocaleString("en-IN")}</div>
              <div className="data-label truncate">{min?.market}, {min?.state}</div>
            </div>
            <div className="border border-[#222631] p-2">
              <div className="data-label">MEDIAN ₹/q</div>
              <div className="font-mono text-lg">{median?.modal_price?.toLocaleString("en-IN")}</div>
              <div className="data-label">SAMPLES {rows.length}</div>
            </div>
            <div className="border border-[#222631] p-2">
              <div className="data-label">MAX MODAL ₹/q</div>
              <div className="font-mono text-lg">{max?.modal_price?.toLocaleString("en-IN")}</div>
              <div className="data-label truncate">{max?.market}, {max?.state}</div>
            </div>
          </div>
          <div className="overflow-x-auto max-h-72 mt-1">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="text-left text-[#8B949E] border-b border-[#222631] sticky top-0 bg-[#0F1115]">
                  <th className="p-2">Market</th><th className="p-2">State</th><th className="p-2">Variety</th><th className="p-2">Min</th><th className="p-2">Modal</th><th className="p-2">Max</th><th className="p-2">Date</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 40).map((r, i) => (
                  <tr key={i} className="border-b border-[#222631]" data-testid={`mandi-row-${i}`}>
                    <td className="p-2 truncate max-w-[160px]">{r.market}</td>
                    <td className="p-2">{r.state}</td>
                    <td className="p-2">{r.variety}</td>
                    <td className="p-2">{r.min_price?.toLocaleString("en-IN")}</td>
                    <td className="p-2 text-[#00E676]">{r.modal_price?.toLocaleString("en-IN")}</td>
                    <td className="p-2">{r.max_price?.toLocaleString("en-IN")}</td>
                    <td className="p-2 text-[#8B949E]">{r.arrival_date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="data-label">SOURCE · DATA.GOV.IN · {meta.updated || "—"} · TOTAL ROWS {meta.total}</div>
        </>
      )}
      {!loading && rows.length === 0 && (
        <span className="data-label">NO MANDI DATA FOR THIS FILTER · TRY ANOTHER COMMODITY/STATE</span>
      )}
    </Widget>
  );
}
