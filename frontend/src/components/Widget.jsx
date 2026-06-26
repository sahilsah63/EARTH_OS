import React from "react";

export function Widget({ title, status, action, children, className = "", testid }) {
  return (
    <div className={`widget scanline ${className}`} data-testid={testid}>
      <div className="widget-header">
        <div className="flex items-center gap-2">
          <span className="widget-title">{title}</span>
          {status}
        </div>
        {action}
      </div>
      <div className="flex flex-col gap-3 pt-1">{children}</div>
    </div>
  );
}

export function Metric({ label, value, unit, testid }) {
  return (
    <div className="flex flex-col gap-1" data-testid={testid}>
      <span className="data-label">{label}</span>
      <span className="data-value">
        {value}
        {unit && <span className="ml-1 text-sm text-[#8B949E]">{unit}</span>}
      </span>
    </div>
  );
}
