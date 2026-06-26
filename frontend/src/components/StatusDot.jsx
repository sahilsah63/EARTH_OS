import React from "react";

export function StatusDot({ tone = "stable" }) {
  const color = {
    stable: "#00E676",
    warning: "#FFAB00",
    critical: "#FF3333",
    ai: "#B388FF",
    info: "#2979FF",
  }[tone] || "#8B949E";
  return (
    <span
      className="pulse-dot inline-block"
      style={{ background: color, color }}
      aria-hidden
    />
  );
}

export function StatusPill({ tone = "stable", children }) {
  const map = {
    stable: { bg: "#003d1f", color: "#00E676" },
    warning: { bg: "#3d2900", color: "#FFAB00" },
    critical: { bg: "#3d0000", color: "#FF3333" },
    ai: { bg: "#1d0d3d", color: "#B388FF" },
    info: { bg: "#001a3d", color: "#2979FF" },
    muted: { bg: "#1a1d24", color: "#8B949E" },
  };
  const s = map[tone] || map.muted;
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest"
      style={{ background: s.bg, color: s.color, border: `1px solid ${s.color}33` }}
    >
      <StatusDot tone={tone} />
      {children}
    </span>
  );
}
