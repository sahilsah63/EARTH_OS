import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Stack } from "@phosphor-icons/react";

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", city: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const r = await register(form);
    setBusy(false);
    if (r.ok) nav("/app");
    else setErr(r.error || "Registration failed");
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#05050a] grid-bg px-6 py-10">
      <form
        onSubmit={submit}
        className="w-full max-w-md border border-[#222631] bg-[#0F1115] p-8"
        data-testid="register-form"
      >
        <div className="flex items-center gap-2 mb-6">
          <div className="w-8 h-8 bg-[#2979FF] flex items-center justify-center">
            <Stack size={18} weight="bold" />
          </div>
          <span className="font-display font-black uppercase tracking-tight">EARTH OS</span>
        </div>
        <h1 className="font-display text-2xl font-bold uppercase mb-1">Create account</h1>
        <p className="data-label mb-6">REGISTER AS OPERATOR</p>

        <label className="data-label">FULL NAME</label>
        <input data-testid="register-name-input" value={form.name} onChange={set("name")} required className="w-full mb-3" />

        <label className="data-label">EMAIL</label>
        <input data-testid="register-email-input" type="email" value={form.email} onChange={set("email")} required className="w-full mb-3" />

        <label className="data-label">PASSWORD</label>
        <input data-testid="register-password-input" type="password" minLength={6} value={form.password} onChange={set("password")} required className="w-full mb-3" />

        <label className="data-label">HOME CITY (OPTIONAL)</label>
        <input data-testid="register-city-input" value={form.city} onChange={set("city")} placeholder="Delhi" className="w-full mb-4" />

        {err && <div data-testid="register-error" className="text-[#FF3333] text-xs font-mono mb-3">{err}</div>}

        <button
          data-testid="register-submit-button"
          disabled={busy}
          className="w-full bg-[#2979FF] hover:bg-blue-600 text-white font-mono uppercase tracking-widest text-sm py-3 disabled:opacity-50"
        >
          {busy ? "PROVISIONING…" : "CREATE ACCOUNT"}
        </button>

        <div className="mt-6 text-xs font-mono text-[#8B949E]">
          Already onboard?{" "}
          <Link to="/login" data-testid="register-to-login" className="text-[#2979FF] hover:underline">
            Sign in
          </Link>
        </div>
      </form>
    </div>
  );
}
