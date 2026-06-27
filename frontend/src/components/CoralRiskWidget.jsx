import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";

const REEFS = [
  { name: "Great Barrier Reef", lat: -18.2, lng: 147.7 },
  { name: "Coral Triangle", lat: -5, lng: 130 },
  { name: "Andaman Sea", lat: 11, lng: 93 },
  { name: "Lakshadweep", lat: 10, lng: 73 },
  { name: "Maldives", lat: 4, lng: 73 },
  { name: "Red Sea", lat: 22, lng: 38 },
  { name: "Caribbean", lat: 18, lng: -78 },
  { name: "Hawaii", lat: 20, lng: -158 },
];

const TONE = {
  watch_off: "stable", watch: "info", warning: "warning", alert1: "critical", alert2: "critical", unknown: "muted",
};

export default function CoralRiskWidget() {
  const [rows, setRows] = useState([]);

  useEffect(() => {
    Promise.all(REEFS.map((r) => api.get(`/ocean/coral-risk?lat=${r.lat}&lng=${r.lng}`).then((res) => ({ ...r, ...res.data })).catch(() => ({ ...r, alert: "unknown" }))))
      .then(setRows);
  }, []);

  return (
    <Widget title="CORAL BLEACHING RISK"
      status={<StatusPill tone="info">SST + NOAA CRW PROXY</StatusPill>}
      testid="coral-widget">
      <div className="grid grid-cols-2 gap-2">
        {rows.map((r) => (
          <div key={r.name} className="border border-[#222631] p-2" data-testid={`coral-${r.name.toLowerCase().replace(/\W+/g, "-")}`}>
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm">{r.name}</span>
              <StatusPill tone={TONE[r.alert] || "muted"}>{r.label || "—"}</StatusPill>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-1">
              <div><div className="data-label">SST</div><div className="font-mono">{r.current_sst ?? "—"}°</div></div>
              <div><div className="data-label">7D MAX</div><div className="font-mono">{r.max_7d_sst ?? "—"}°</div></div>
              <div><div className="data-label">ANOMALY</div><div className="font-mono">{r.anomaly_c ?? "—"}°</div></div>
            </div>
          </div>
        ))}
      </div>
    </Widget>
  );
}
