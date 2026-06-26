import React from "react";
import { Link } from "react-router-dom";
import { Globe, ArrowRight, Stack, Lightning, Pulse, Robot, Megaphone, ShieldCheck } from "@phosphor-icons/react";

export default function Landing() {
  return (
    <div className="min-h-screen bg-[#05050a] text-[#F8F9FA] grid-bg">
      <header className="px-8 py-4 flex items-center justify-between border-b border-[#222631]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-[#2979FF] flex items-center justify-center">
            <Stack size={18} weight="bold" />
          </div>
          <span className="font-display font-black uppercase tracking-tight text-lg">EARTH OS</span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/login"
            data-testid="landing-login-link"
            className="font-mono text-xs uppercase tracking-widest text-[#8B949E] hover:text-white px-4 py-2 border border-transparent hover:border-[#222631]"
          >
            Sign in
          </Link>
          <Link
            to="/register"
            data-testid="landing-register-link"
            className="font-mono text-xs uppercase tracking-widest bg-[#2979FF] hover:bg-blue-600 px-4 py-2 text-white"
          >
            Start mission →
          </Link>
        </div>
      </header>

      <section className="px-8 py-20 max-w-6xl">
        <div className="data-label mb-4">STATUS · LIVE · v1.0</div>
        <h1 className="font-display text-5xl sm:text-7xl font-black uppercase tracking-tighter leading-[0.95] mb-6">
          The AI Operating <br />System for Earth.
        </h1>
        <p className="text-[#8B949E] max-w-2xl text-base sm:text-lg leading-relaxed mb-10">
          A planetary command centre. Real-time disaster intelligence, climate signals, agriculture, water, forests, energy, supply chain and oceans — fused on one 3D globe and explained by AI.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/register"
            data-testid="hero-cta-register"
            className="inline-flex items-center gap-2 bg-[#2979FF] hover:bg-blue-600 text-white px-6 py-3 font-mono text-sm uppercase tracking-widest"
          >
            Enter command centre <ArrowRight size={14} />
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 border border-[#222631] hover:bg-[#1A1D24] px-6 py-3 font-mono text-sm uppercase tracking-widest"
          >
            Sign in
          </Link>
        </div>
      </section>

      <section className="px-8 py-12 border-t border-[#222631] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 max-w-7xl">
        {[
          { i: Globe, t: "3D Globe", d: "Layered planetary view: countries, rivers, hazards, infra." },
          { i: Pulse, t: "CrisisOS", d: "Quakes, floods, storms, wildfires — live from USGS & NASA." },
          { i: Robot, t: "AI Briefing", d: "Claude Sonnet 4.5 explains today's risks in 5 bullets." },
          { i: Megaphone, t: "Citizen Reports", d: "Report flood, fire, leaks. AI triages priority." },
          { i: Lightning, t: "Energy & Supply", d: "Renewables share, ports, freight, grid signals." },
          { i: ShieldCheck, t: "Smart Alerts", d: "Threshold alerts for AQI, heatwaves, rainfall." },
        ].map((f) => {
          const Icon = f.i;
          return (
            <div key={f.t} className="widget">
              <Icon size={20} color="#2979FF" weight="regular" />
              <span className="font-display font-bold uppercase tracking-tight mt-2">{f.t}</span>
              <span className="text-sm text-[#8B949E]">{f.d}</span>
            </div>
          );
        })}
      </section>

      <footer className="px-8 py-6 border-t border-[#222631] text-xs font-mono text-[#484F58] flex items-center justify-between">
        <span>EARTH OS · {new Date().getFullYear()} · ALL DATA SOURCED LIVE</span>
        <span>USGS · NASA EONET · OPEN-METEO · WORLD BANK</span>
      </footer>
    </div>
  );
}
