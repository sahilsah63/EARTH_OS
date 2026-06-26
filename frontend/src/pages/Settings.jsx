import React, { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { toast } from "sonner";

export default function Settings() {
  const { user, logout } = useAuth();
  const [theme, setTheme] = useState(localStorage.getItem("eos_theme") || "dark");
  const [units, setUnits] = useState(localStorage.getItem("eos_units") || "metric");
  const [lang, setLang] = useState(localStorage.getItem("eos_lang") || "en");

  const save = () => {
    localStorage.setItem("eos_theme", theme);
    localStorage.setItem("eos_units", units);
    localStorage.setItem("eos_lang", lang);
    toast.success("Settings saved");
  };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div>
        <div className="data-label">/// SETTINGS</div>
        <h1 className="font-display text-3xl font-black uppercase tracking-tight">Operator preferences</h1>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Widget title="ACCOUNT" testid="settings-account">
          <div className="grid grid-cols-2 gap-2">
            <div><div className="data-label">NAME</div><div className="font-mono">{user?.name}</div></div>
            <div><div className="data-label">EMAIL</div><div className="font-mono">{user?.email}</div></div>
            <div><div className="data-label">ROLE</div><div className="font-mono">{user?.role}</div></div>
            <div><div className="data-label">CITY</div><div className="font-mono">{user?.city || "—"}</div></div>
          </div>
          <button onClick={logout} data-testid="settings-logout" className="mt-3 border border-[#FF3333] text-[#FF3333] hover:bg-[#FF3333]/10 py-2 font-mono uppercase tracking-widest text-xs">
            Sign out
          </button>
        </Widget>

        <Widget title="PREFERENCES" testid="settings-prefs">
          <label className="data-label">THEME</label>
          <select data-testid="settings-theme" value={theme} onChange={(e) => setTheme(e.target.value)} className="w-full">
            <option value="dark">Dark (mission control)</option>
            <option value="dark-blue">Dark Blue</option>
            <option value="dark-amber">Dark Amber</option>
          </select>
          <label className="data-label mt-2">UNITS</label>
          <select data-testid="settings-units" value={units} onChange={(e) => setUnits(e.target.value)} className="w-full">
            <option value="metric">Metric (°C, km, mm)</option>
            <option value="imperial">Imperial (°F, mi, in)</option>
          </select>
          <label className="data-label mt-2">LANGUAGE</label>
          <select data-testid="settings-lang" value={lang} onChange={(e) => setLang(e.target.value)} className="w-full">
            <option value="en">English</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="es">Español</option>
            <option value="fr">Français</option>
          </select>
          <button data-testid="settings-save" onClick={save} className="bg-[#2979FF] hover:bg-blue-600 text-white font-mono uppercase tracking-widest text-xs py-3 mt-3">
            Save preferences
          </button>
        </Widget>

        <Widget title="PRIVACY & DATA" testid="settings-privacy">
          <p className="text-sm text-[#8B949E]">
            Earth OS stores your reports, alerts and chat history under your account. Public reports are visible in the community feed without your personal details.
          </p>
          <StatusPill tone="info">JWT · HTTP-ONLY COOKIE · 12H SESSION</StatusPill>
        </Widget>

        <Widget title="NOTIFICATIONS" testid="settings-notifications">
          <p className="text-sm text-[#8B949E]">
            Browser notifications can be enabled to receive smart-alert triggers in real time.
          </p>
          <button
            onClick={() => Notification.requestPermission().then((p) => toast.message(`Notifications: ${p}`))}
            data-testid="settings-enable-notif"
            className="border border-[#222631] hover:bg-[#1A1D24] py-2 font-mono uppercase tracking-widest text-xs"
          >
            Request permission
          </button>
        </Widget>
      </div>
    </div>
  );
}
