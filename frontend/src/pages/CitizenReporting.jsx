import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { Camera, MapPin, ThumbsUp, Trash } from "@phosphor-icons/react";
import { toast } from "sonner";

const CATEGORIES = [
  { id: "garbage", label: "Garbage" },
  { id: "water_leakage", label: "Water Leakage" },
  { id: "road_damage", label: "Road Damage" },
  { id: "flood", label: "Flood" },
  { id: "fire", label: "Fire" },
  { id: "illegal_dumping", label: "Illegal Dumping" },
  { id: "tree_cutting", label: "Tree Cutting" },
];

async function fileToBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

export default function CitizenReporting() {
  const [form, setForm] = useState({
    category: "garbage", description: "", lat: "", lng: "", location_name: "", photo_base64: "",
  });
  const [reports, setReports] = useState([]);
  const [mine, setMine] = useState(false);
  const [busy, setBusy] = useState(false);

  const fetchReports = async () => {
    const { data } = await api.get(`/reports?limit=80${mine ? "&mine=true" : ""}`);
    setReports(data.reports || []);
  };
  useEffect(() => { fetchReports(); }, [mine]); // eslint-disable-line

  const useGeo = () => {
    if (!navigator.geolocation) return toast.error("Geolocation not available");
    navigator.geolocation.getCurrentPosition(
      (p) => setForm((f) => ({ ...f, lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) })),
      () => toast.error("Could not get your location")
    );
  };

  const onPhoto = async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    if (f.size > 3_000_000) return toast.error("Photo must be < 3 MB");
    const b64 = await fileToBase64(f);
    setForm((s) => ({ ...s, photo_base64: b64 }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.lat || !form.lng) return toast.error("Location is required");
    setBusy(true);
    try {
      await api.post("/reports", {
        ...form, lat: parseFloat(form.lat), lng: parseFloat(form.lng),
      });
      toast.success("Report submitted. AI triaged priority.");
      setForm({ category: "garbage", description: "", lat: "", lng: "", location_name: "", photo_base64: "" });
      fetchReports();
    } catch (err) {
      toast.error("Failed to submit");
    } finally { setBusy(false); }
  };

  const upvote = async (id) => {
    try { await api.post(`/reports/${id}/upvote`); fetchReports(); } catch {}
  };

  const remove = async (id) => {
    if (!window.confirm("Delete this report?")) return;
    try { await api.delete(`/reports/${id}`); fetchReports(); toast.success("Deleted"); }
    catch { toast.error("Cannot delete"); }
  };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div>
        <div className="data-label">/// CITIZEN INTELLIGENCE</div>
        <h1 className="font-display text-3xl font-black uppercase tracking-tight">Submit a report</h1>
        <p className="text-[#8B949E] text-sm mt-1">
          Help build a planetary ground-truth dataset. AI categorises and prioritises every report.
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={submit} className="widget lg:col-span-1" data-testid="report-form">
          <div className="widget-header">
            <span className="widget-title">NEW REPORT</span>
            <StatusPill tone="info">AI · TRIAGE</StatusPill>
          </div>

          <label className="data-label">CATEGORY</label>
          <select
            data-testid="report-category"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="w-full"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>

          <label className="data-label mt-2">DESCRIPTION</label>
          <textarea
            data-testid="report-description"
            rows={3}
            required
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full"
          />

          <label className="data-label mt-2">LOCATION NAME (OPTIONAL)</label>
          <input
            data-testid="report-location-name"
            value={form.location_name}
            onChange={(e) => setForm({ ...form, location_name: e.target.value })}
            className="w-full"
            placeholder="Sector 17, Chandigarh"
          />

          <div className="grid grid-cols-2 gap-2 mt-2">
            <div>
              <label className="data-label">LAT</label>
              <input data-testid="report-lat" required value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} className="w-full" />
            </div>
            <div>
              <label className="data-label">LNG</label>
              <input data-testid="report-lng" required value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} className="w-full" />
            </div>
          </div>
          <button type="button" onClick={useGeo} data-testid="report-use-geo" className="border border-[#222631] hover:bg-[#1A1D24] py-2 mt-2 font-mono text-xs uppercase tracking-widest flex items-center justify-center gap-2">
            <MapPin size={14} /> Use my location
          </button>

          <label className="data-label mt-2">PHOTO (≤3MB)</label>
          <input data-testid="report-photo" type="file" accept="image/*" onChange={onPhoto} className="w-full" />
          {form.photo_base64 && (
            <img src={form.photo_base64} alt="" className="max-h-48 object-cover border border-[#222631]" />
          )}

          <button
            type="submit"
            disabled={busy}
            data-testid="report-submit"
            className="bg-[#2979FF] hover:bg-blue-600 text-white font-mono uppercase tracking-widest text-xs py-3 mt-2 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Camera size={14} /> {busy ? "SUBMITTING…" : "FILE REPORT"}
          </button>
        </form>

        <Widget className="lg:col-span-2" title="FIELD REPORTS · LIVE FEED" testid="report-feed"
          action={
            <button
              data-testid="report-toggle-mine"
              onClick={() => setMine((v) => !v)}
              className="text-[11px] font-mono uppercase tracking-widest text-[#8B949E] hover:text-white"
            >
              {mine ? "ALL" : "MINE"}
            </button>
          }
        >
          {reports.length === 0 && <span className="data-label">NO REPORTS YET</span>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[70vh] overflow-y-auto">
            {reports.map((r) => (
              <div key={r.id} className="border border-[#222631] p-3 flex flex-col gap-2" data-testid={`report-${r.id}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs uppercase tracking-widest">{r.category}</div>
                    <div className="text-sm mt-1">{r.description}</div>
                  </div>
                  <StatusPill tone={r.priority === "high" ? "critical" : r.priority === "medium" ? "warning" : "stable"}>
                    {r.priority?.toUpperCase()}
                  </StatusPill>
                </div>
                {r.photo_base64 && <img src={r.photo_base64} alt="" className="max-h-40 object-cover border border-[#222631]" />}
                <div className="data-label">
                  {r.location_name ? r.location_name + " · " : ""}
                  {r.lat?.toFixed?.(3)}, {r.lng?.toFixed?.(3)} · {new Date(r.created_at).toLocaleString()}
                </div>
                <div className="flex items-center justify-between">
                  <button onClick={() => upvote(r.id)} className="flex items-center gap-1 text-[11px] font-mono text-[#8B949E] hover:text-[#00E676]" data-testid={`report-upvote-${r.id}`}>
                    <ThumbsUp size={12} /> {r.upvotes ?? 0}
                  </button>
                  <button onClick={() => remove(r.id)} className="flex items-center gap-1 text-[11px] font-mono text-[#8B949E] hover:text-[#FF3333]" data-testid={`report-delete-${r.id}`}>
                    <Trash size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Widget>
      </div>
    </div>
  );
}
