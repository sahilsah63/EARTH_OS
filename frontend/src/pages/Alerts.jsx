import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { Bell, Trash } from "@phosphor-icons/react";
import { toast } from "sonner";

const TYPES = [
  { id: "flood", label: "Flood risk" },
  { id: "aqi", label: "Air quality" },
  { id: "heatwave", label: "Heatwave" },
  { id: "rainfall", label: "Heavy rainfall" },
  { id: "wildfire", label: "Wildfire nearby" },
  { id: "water_shortage", label: "Water shortage" },
];

export default function Alerts() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ type: "aqi", city: "", lat: "", lng: "", threshold: 100, enabled: true });

  const load = async () => {
    const { data } = await api.get("/alerts");
    setList(data.alerts || []);
  };
  useEffect(() => { load(); }, []);

  const useGeo = () => {
    if (!navigator.geolocation) return toast.error("Geo not available");
    navigator.geolocation.getCurrentPosition(
      (p) => setForm((f) => ({ ...f, lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) })),
      () => toast.error("Could not get location")
    );
  };

  const create = async (e) => {
    e.preventDefault();
    if (!form.city || !form.lat || !form.lng) return toast.error("Fill all fields");
    try {
      await api.post("/alerts", { ...form, lat: parseFloat(form.lat), lng: parseFloat(form.lng), threshold: parseFloat(form.threshold) });
      toast.success("Alert created");
      setForm({ ...form, city: "", lat: "", lng: "" });
      load();
    } catch { toast.error("Failed"); }
  };

  const del = async (id) => { await api.delete(`/alerts/${id}`); load(); };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div>
        <div className="data-label">/// SMART ALERTS</div>
        <h1 className="font-display text-3xl font-black uppercase tracking-tight">Threshold alerts</h1>
        <p className="text-[#8B949E] text-sm mt-1">Create custom alerts on real-time data. Triggered when thresholds breach.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={create} className="widget" data-testid="alert-form">
          <div className="widget-header">
            <span className="widget-title">NEW ALERT</span>
            <StatusPill tone="info"><Bell size={10} /> ACTIVE</StatusPill>
          </div>
          <label className="data-label">TYPE</label>
          <select data-testid="alert-type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full">
            {TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <label className="data-label mt-2">CITY</label>
          <input data-testid="alert-city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required className="w-full" />
          <div className="grid grid-cols-2 gap-2 mt-2">
            <div>
              <label className="data-label">LAT</label>
              <input data-testid="alert-lat" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} required className="w-full" />
            </div>
            <div>
              <label className="data-label">LNG</label>
              <input data-testid="alert-lng" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} required className="w-full" />
            </div>
          </div>
          <button type="button" onClick={useGeo} className="border border-[#222631] py-2 mt-2 hover:bg-[#1A1D24] font-mono text-xs uppercase tracking-widest" data-testid="alert-use-geo">Use my location</button>
          <label className="data-label mt-2">THRESHOLD (e.g. AQI 100, °C 40, mm 50)</label>
          <input data-testid="alert-threshold" type="number" value={form.threshold} onChange={(e) => setForm({ ...form, threshold: e.target.value })} className="w-full" />
          <button data-testid="alert-submit" className="bg-[#2979FF] hover:bg-blue-600 text-white font-mono uppercase tracking-widest text-xs py-3 mt-3">
            CREATE ALERT
          </button>
        </form>

        <Widget className="lg:col-span-2" title={`YOUR ALERTS · ${list.length}`} testid="alerts-list">
          {list.length === 0 && <span className="data-label">NO ALERTS YET</span>}
          {list.map((a) => (
            <div key={a.id} className="border border-[#222631] p-3 flex items-center justify-between" data-testid={`alert-${a.id}`}>
              <div>
                <div className="font-mono text-sm uppercase tracking-wider">{a.type} · {a.city}</div>
                <div className="data-label mt-1">{a.lat?.toFixed?.(2)}, {a.lng?.toFixed?.(2)} · THRESHOLD {a.threshold}</div>
              </div>
              <button onClick={() => del(a.id)} className="text-[#FF3333] hover:bg-[#FF3333]/10 p-2 border border-[#222631]" data-testid={`alert-del-${a.id}`}>
                <Trash size={14} />
              </button>
            </div>
          ))}
        </Widget>
      </div>
    </div>
  );
}
