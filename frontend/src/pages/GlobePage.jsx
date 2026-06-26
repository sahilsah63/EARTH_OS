import React, { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";

const LAYERS = [
  { id: "earthquakes", label: "Earthquakes", color: "#FF3333" },
  { id: "wildfires", label: "Wildfires", color: "#FFAB00" },
  { id: "storms", label: "Severe Storms", color: "#2979FF" },
  { id: "floods", label: "Floods", color: "#00B8FF" },
  { id: "volcanoes", label: "Volcanoes", color: "#B388FF" },
];

export default function GlobePage() {
  const ref = useRef(null);
  const viewerRef = useRef(null);
  const layerStoreRef = useRef({});
  const [active, setActive] = useState({
    earthquakes: true, wildfires: true, storms: true, floods: true, volcanoes: true,
  });
  const [counts, setCounts] = useState({});
  const [error, setError] = useState("");

  // init Cesium
  useEffect(() => {
    let cancel = false;
    const tryInit = () => {
      if (cancel) return;
      const Cesium = window.Cesium;
      if (!Cesium || !ref.current) {
        setTimeout(tryInit, 200);
        return;
      }
      try {
        Cesium.Ion.defaultAccessToken = "";
        const viewer = new Cesium.Viewer(ref.current, {
          baseLayer: Cesium.ImageryLayer.fromProviderAsync(
            Cesium.OpenStreetMapImageryProvider.fromUrl
              ? Promise.resolve(Cesium.OpenStreetMapImageryProvider.fromUrl("https://tile.openstreetmap.org/"))
              : Promise.resolve(new Cesium.OpenStreetMapImageryProvider({ url: "https://tile.openstreetmap.org/" }))
          ),
          baseLayerPicker: false,
          geocoder: false,
          timeline: false,
          animation: false,
          fullscreenButton: false,
          homeButton: false,
          sceneModePicker: false,
          navigationHelpButton: false,
          selectionIndicator: false,
          infoBox: true,
          shouldAnimate: true,
          requestRenderMode: false,
        });
        viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString("#05050a");
        viewer.scene.backgroundColor = Cesium.Color.fromCssColorString("#05050a");
        viewer.scene.skyAtmosphere.show = true;
        viewer.scene.fog.enabled = true;
        viewerRef.current = viewer;
      } catch (e) {
        setError(`Globe init error: ${e.message}`);
      }
    };
    tryInit();
    return () => {
      cancel = true;
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.destroy();
        viewerRef.current = null;
      }
    };
  }, []);

  // load layers
  useEffect(() => {
    const Cesium = window.Cesium;
    if (!Cesium) return;
    const wait = setInterval(() => {
      if (viewerRef.current) {
        clearInterval(wait);
        loadAll();
      }
    }, 200);
    async function loadAll() {
      try {
        const [qres, wres, sres, fres, vres] = await Promise.all([
          api.get("/earth/earthquakes?period=all_week&min_mag=4"),
          api.get("/earth/wildfires?limit=80&days=10"),
          api.get("/earth/storms?limit=60&days=10"),
          api.get("/earth/floods?limit=40&days=30"),
          api.get("/earth/volcanoes?limit=40&days=120"),
        ]);
        addPoints("earthquakes", qres.data.events || [], "#FF3333", (e) => ({
          lat: e.lat, lng: e.lng, label: `M${e.mag} · ${e.place}`, size: 6 + (e.mag || 0) * 1.5,
        }));
        addEonet("wildfires", wres.data.events || [], "#FFAB00");
        addEonet("storms", sres.data.events || [], "#2979FF");
        addEonet("floods", fres.data.events || [], "#00B8FF");
        addEonet("volcanoes", vres.data.events || [], "#B388FF");
        setCounts({
          earthquakes: qres.data.events?.length || 0,
          wildfires: wres.data.events?.length || 0,
          storms: sres.data.events?.length || 0,
          floods: fres.data.events?.length || 0,
          volcanoes: vres.data.events?.length || 0,
        });
      } catch (e) {
        setError("Failed to load some layers.");
      }
    }
    function addPoints(layer, items, color, mapper) {
      const Cesium = window.Cesium;
      const viewer = viewerRef.current;
      if (!viewer) return;
      const ds = new Cesium.CustomDataSource(layer);
      items.forEach((e) => {
        const m = mapper(e);
        if (m.lat == null || m.lng == null) return;
        ds.entities.add({
          position: Cesium.Cartesian3.fromDegrees(m.lng, m.lat),
          point: {
            pixelSize: m.size || 8,
            color: Cesium.Color.fromCssColorString(color).withAlpha(0.85),
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 0.5,
            heightReference: Cesium.HeightReference.NONE,
          },
          name: m.label,
          description: m.desc || m.label,
        });
      });
      viewer.dataSources.add(ds);
      layerStoreRef.current[layer] = ds;
    }
    function addEonet(layer, events, color) {
      addPoints(layer, events, color, (ev) => {
        const geom = (ev.geometry || []).slice(-1)[0];
        let lat = null, lng = null;
        const c = geom?.coordinates;
        if (Array.isArray(c)) {
          if (typeof c[0] === "number") { lng = c[0]; lat = c[1]; }
          else if (Array.isArray(c[0])) { lng = c[0][0]; lat = c[0][1]; }
        }
        return { lat, lng, label: ev.title, size: 9 };
      });
    }
    return () => clearInterval(wait);
  }, []);

  // toggle visibility
  useEffect(() => {
    Object.entries(layerStoreRef.current).forEach(([k, ds]) => {
      if (ds) ds.show = !!active[k];
    });
  }, [active]);

  const toggle = (id) => setActive((a) => ({ ...a, [id]: !a[id] }));

  return (
    <div className="relative h-[calc(100vh-48px)] flex" data-testid="globe-page">
      <div className="flex-1 relative">
        <div ref={ref} className="absolute inset-0" data-testid="globe-canvas" />
        {error && (
          <div className="absolute top-4 left-4 border border-[#FF3333] bg-[#0F1115] p-2 text-[#FF3333] font-mono text-xs">
            {error}
          </div>
        )}
        <div className="absolute top-4 left-4 border border-[#222631] bg-[#0F1115]/90 p-3 flex flex-col gap-2 max-w-xs" data-testid="globe-stats">
          <div className="data-label">REALTIME · GLOBAL</div>
          <div className="grid grid-cols-2 gap-2">
            {LAYERS.map((l) => (
              <div key={l.id} className="flex flex-col">
                <span className="data-label" style={{ color: l.color }}>{l.label}</span>
                <span className="font-mono">{counts[l.id] ?? "—"}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <aside className="w-72 border-l border-[#222631] bg-[#0F1115] p-4 flex flex-col gap-3 overflow-y-auto">
        <div>
          <div className="data-label">LAYERS</div>
          <h2 className="font-display font-bold uppercase tracking-tight">Globe controls</h2>
        </div>
        {LAYERS.map((l) => (
          <button
            key={l.id}
            data-testid={`globe-layer-${l.id}`}
            onClick={() => toggle(l.id)}
            className={`flex items-center justify-between border p-2 text-left ${
              active[l.id] ? "border-[#2979FF] bg-[#1A1D24]" : "border-[#222631] hover:bg-[#1A1D24]"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="w-3 h-3" style={{ background: l.color }} />
              <span className="font-mono text-xs uppercase tracking-wider">{l.label}</span>
            </div>
            <span className="font-mono text-[10px] text-[#8B949E]">{counts[l.id] ?? "—"}</span>
          </button>
        ))}

        <Widget title="HOW TO USE" testid="globe-help">
          <ul className="text-xs text-[#8B949E] list-disc list-inside leading-relaxed font-mono">
            <li>Drag to orbit, scroll to zoom</li>
            <li>Click any point for source link</li>
            <li>Toggle layers in the panel</li>
          </ul>
        </Widget>
        <StatusPill tone="info">SOURCES · USGS + NASA EONET</StatusPill>
      </aside>
    </div>
  );
}
