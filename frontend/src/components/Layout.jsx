import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Globe, Pulse, Plant, Drop, Tree, Lightning, Truck, Boat,
  Planet, ChartLineUp, ChatCircleDots, Megaphone, Bell,
  BookOpen, UsersThree, Buildings, Bank, GearSix, ShieldCheck,
  House, SignOut, MapPin, Stack, Microscope, Robot, ChartBar,
} from "@phosphor-icons/react";
import { useAuth } from "@/contexts/AuthContext";
import { StatusDot } from "@/components/StatusDot";

const NAV = [
  { to: "/app", label: "Home", icon: House, exact: true, id: "home" },
  { to: "/app/globe", label: "3D Globe", icon: Globe, id: "globe" },
  { to: "/app/crisis", label: "CrisisOS", icon: Pulse, id: "crisis" },
  { to: "/app/ai", label: "AI Assistant", icon: Robot, id: "ai" },
  { type: "section", label: "Modules" },
  { to: "/app/agriculture", label: "Agriculture", icon: Plant, id: "agri" },
  { to: "/app/water", label: "Water OS", icon: Drop, id: "water" },
  { to: "/app/forest", label: "Forest Guardian", icon: Tree, id: "forest" },
  { to: "/app/energy", label: "Energy Brain", icon: Lightning, id: "energy" },
  { to: "/app/supply", label: "Supply Twin", icon: Truck, id: "supply" },
  { to: "/app/ocean", label: "Ocean Brain", icon: Boat, id: "ocean" },
  { to: "/app/satellite", label: "Satellite Intel", icon: Planet, id: "sat" },
  { to: "/app/earth", label: "Earth Intelligence", icon: ChartLineUp, id: "earth" },
  { to: "/app/analytics", label: "Analytics", icon: ChartBar, id: "analytics" },
  { type: "section", label: "Engage" },
  { to: "/app/report", label: "Citizen Reports", icon: Megaphone, id: "report" },
  { to: "/app/alerts", label: "Smart Alerts", icon: Bell, id: "alerts" },
  { to: "/app/research", label: "Research Hub", icon: BookOpen, id: "research" },
  { to: "/app/community", label: "Community", icon: UsersThree, id: "community" },
  { to: "/app/organization", label: "Organization", icon: Buildings, id: "org" },
  { to: "/app/government", label: "Government", icon: Bank, id: "gov" },
  { to: "/app/places", label: "Saved Places", icon: MapPin, id: "places" },
  { type: "section", label: "System" },
  { to: "/app/settings", label: "Settings", icon: GearSix, id: "settings" },
  { to: "/app/admin", label: "Admin Panel", icon: ShieldCheck, id: "admin", adminOnly: true },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === "admin";
  const filtered = NAV.filter((n) => !n.adminOnly || isAdmin);

  return (
    <div className="flex min-h-screen bg-[#05050a] text-[#F8F9FA]">
      {/* Sidebar */}
      <aside
        className="w-[260px] shrink-0 border-r border-[#222631] flex flex-col"
        data-testid="sidebar-nav"
      >
        <div className="px-4 py-4 border-b border-[#222631] flex items-center gap-2">
          <div className="w-7 h-7 bg-[#2979FF] flex items-center justify-center">
            <Stack size={16} weight="bold" color="#fff" />
          </div>
          <div className="flex flex-col leading-tight">
            <span className="font-display text-base font-black uppercase tracking-tight">
              EARTH OS
            </span>
            <span className="data-label text-[9px]">PLANETARY · INTEL · v1</span>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          {filtered.map((n, i) => {
            if (n.type === "section") {
              return (
                <div key={i} className="px-4 pt-4 pb-1 data-label">
                  {n.label}
                </div>
              );
            }
            const Icon = n.icon;
            return (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.exact}
                data-testid={`nav-${n.id}-link`}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-2 text-sm border-l-2 transition-colors ${
                    isActive
                      ? "border-l-[#2979FF] bg-[#1A1D24] text-white"
                      : "border-l-transparent text-[#8B949E] hover:bg-[#1A1D24] hover:text-white"
                  }`
                }
              >
                <Icon size={16} weight="regular" />
                <span className="font-mono text-[12px] uppercase tracking-wider">
                  {n.label}
                </span>
              </NavLink>
            );
          })}
        </nav>
        <div className="border-t border-[#222631] p-3 flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-xs font-mono text-white truncate max-w-[150px]">
              {user?.name || user?.email}
            </span>
            <span className="data-label">{user?.role || "guest"}</span>
          </div>
          <button
            data-testid="logout-button"
            onClick={async () => { await logout(); navigate("/login"); }}
            className="border border-[#222631] hover:bg-[#1A1D24] p-2"
            title="Sign out"
          >
            <SignOut size={14} />
          </button>
        </div>
      </aside>

      {/* Topbar + content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-12 border-b border-[#222631] flex items-center justify-between px-4 bg-[#0F1115]">
          <div className="flex items-center gap-3">
            <StatusDot tone="stable" />
            <span className="data-label">LIVE · GLOBAL · {new Date().toUTCString().slice(17, 25)} UTC</span>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-mono text-[#8B949E]">
            <span>SOURCES · USGS · NASA EONET · OPEN-METEO · WORLD BANK</span>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
