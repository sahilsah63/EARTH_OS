import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { MapPin, Trash } from "@phosphor-icons/react";
import { toast } from "sonner";

export default function Places() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ name: "", lat: "", lng: "", notes: "" });
  const [stats, setStats] = useState({});

  const load = async () => {
    const { data } = await api.get("/places");
    setList(data.places || []);
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    (async () => {
      const out = {};
      await Promise.all(list.map(async (p) => {
        try {
          const { data } = await api.get(`/earth/city-status?lat=${p.lat}&lng=${p.lng}`);
          out[p.id] = {
            temp: data.weather?.current?.temperature_2m,
            aqi: data.aqi?.current?.us_aqi,
            precip: data.weather?.current?.precipitation,
          };
        } catch {}
      }));
      setStats(out);
    })();
  }, [list]);

  const useGeo = () => {
    navigator.geolocation.getCurrentPosition(
      (p) => setForm((f) => ({ ...f, lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) })),
      () => toast.error("Geo blocked"));
  };

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post("/places", { ...form, lat: parseFloat(form.lat), lng: parseFloat(form.lng) });
      setForm({ name: "", lat: "", lng: "", notes: "" });
      load();
    } catch { toast.error("Failed"); }
  };

  const del = async (id) => { await api.delete(`/places/${id}`); load(); };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div>
        <div className="data-label">/// SAVED PLACES</div>
        <h1 className="font-display text-3xl font-black uppercase tracking-tight">My monitored locations</h1>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={create} className="widget" data-testid="place-form">
          <div className="widget-header"><span className="widget-title">ADD PLACE</span></div>
          <label className="data-label">NAME</label>
          <input data-testid="place-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full" />
          <div className="grid grid-cols-2 gap-2 mt-2">
            <div>
              <label className="data-label">LAT</label>
              <input data-testid="place-lat" required value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} className="w-full" />
            </div>
            <div>
              <label className="data-label">LNG</label>
              <input data-testid="place-lng" required value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} className="w-full" />
            </div>
          </div>
          <button type="button" onClick={useGeo} className="border border-[#222631] py-2 mt-2 hover:bg-[#1A1D24] font-mono text-xs uppercase tracking-widest" data-testid="place-use-geo">
            <MapPin size={12} className="inline mr-1" /> Use my location
          </button>
          <label className="data-label mt-2">NOTES</label>
          <textarea data-testid="place-notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full" />
          <button data-testid="place-submit" className="bg-[#2979FF] hover:bg-blue-600 text-white font-mono uppercase tracking-widest text-xs py-3 mt-3">SAVE PLACE</button>
        </form>

        <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          {list.map((p) => {
            const s = stats[p.id] || {};
            return (
              <Widget key={p.id} title={p.name.toUpperCase()} testid={`place-${p.id}`}
                status={<StatusPill tone={s.aqi == null ? "muted" : s.aqi <= 100 ? "stable" : "warning"}>AQI {s.aqi ?? "—"}</StatusPill>}
                action={
                  <button onClick={() => del(p.id)} className="text-[#FF3333] hover:bg-[#FF3333]/10 p-1 border border-[#222631]" data-testid={`place-del-${p.id}`}>
                    <Trash size={12} />
                  </button>
                }>
                <div className="grid grid-cols-3 gap-2">
                  <div><div className="data-label">TEMP</div><div className="font-mono">{s.temp ?? "—"}°</div></div>
                  <div><div className="data-label">AQI</div><div className="font-mono">{s.aqi ?? "—"}</div></div>
                  <div><div className="data-label">RAIN</div><div className="font-mono">{s.precip ?? 0}</div></div>
                </div>
                <div className="data-label">{p.lat?.toFixed?.(3)}, {p.lng?.toFixed?.(3)}</div>
                {p.notes && <div className="text-xs text-[#8B949E]">{p.notes}</div>}
              </Widget>
            );
          })}
          {list.length === 0 && <Widget title="NO PLACES SAVED" testid="no-places"><span className="data-label">ADD YOUR FIRST PLACE</span></Widget>}
        </div>
      </div>
    </div>
  );
}
