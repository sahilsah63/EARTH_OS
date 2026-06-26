import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Stack } from "@phosphor-icons/react";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const r = await login(email, password);
    setBusy(false);
    if (r.ok) nav("/app");
    else setErr(r.error || "Login failed");
  };

  return (
    <div className="min-h-screen flex bg-[#05050a]">
      <div
        className="hidden lg:flex flex-1 relative items-end p-12"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(5,5,10,0.4), rgba(5,5,10,0.92)), url('https://images.unsplash.com/photo-1652145595413-0a79398e5888?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NDk1NzZ8MHwxfHNlYXJjaHwyfHxtaXNzaW9uJTIwY29udHJvbCUyMGRhc2hib2FyZHxlbnwwfHx8fDE3ODI1MDcyMTR8MA&ixlib=rb-4.1.0&q=85')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="max-w-md">
          <div className="data-label mb-3">MISSION LOG · 042</div>
          <p className="font-display text-3xl font-black uppercase leading-tight">
            "The earth is one country and humans its citizens."
          </p>
          <p className="text-[#8B949E] mt-2 text-sm font-mono">— planetary monitoring grid</p>
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center px-6">
        <form
          onSubmit={submit}
          className="w-full max-w-sm border border-[#222631] bg-[#0F1115] p-8"
          data-testid="login-form"
        >
          <div className="flex items-center gap-2 mb-6">
            <div className="w-8 h-8 bg-[#2979FF] flex items-center justify-center">
              <Stack size={18} weight="bold" />
            </div>
            <span className="font-display font-black uppercase tracking-tight">EARTH OS</span>
          </div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight mb-1">Sign in</h1>
          <p className="data-label mb-6">RESUME MISSION</p>

          <label className="data-label">EMAIL</label>
          <input
            data-testid="login-email-input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full mb-4"
          />

          <label className="data-label">PASSWORD</label>
          <input
            data-testid="login-password-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full mb-4"
          />

          {err && (
            <div data-testid="login-error" className="text-[#FF3333] text-xs font-mono mb-3">
              {err}
            </div>
          )}

          <button
            data-testid="login-submit-button"
            disabled={busy}
            className="w-full bg-[#2979FF] hover:bg-blue-600 text-white font-mono uppercase tracking-widest text-sm py-3 disabled:opacity-50"
          >
            {busy ? "AUTHENTICATING…" : "ENTER COMMAND CENTRE"}
          </button>

          <div className="mt-6 text-xs font-mono text-[#8B949E]">
            New operator?{" "}
            <Link to="/register" data-testid="login-to-register" className="text-[#2979FF] hover:underline">
              Create account
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
