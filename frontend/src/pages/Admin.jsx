import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget, Metric } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { toast } from "sonner";

export default function Admin() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [audit, setAudit] = useState([]);
  const [tab, setTab] = useState("users");

  const load = async () => {
    const [s, u, r, a] = await Promise.all([
      api.get("/admin/stats"),
      api.get("/admin/users"),
      api.get("/admin/reports"),
      api.get("/admin/audit"),
    ]);
    setStats(s.data);
    setUsers(u.data.users || []);
    setReports(r.data.reports || []);
    setAudit(a.data.events || []);
  };
  useEffect(() => { load().catch(() => toast.error("Admin load failed")); }, []);

  const setRole = async (uid, role) => {
    await api.patch(`/admin/users/${uid}/role?role=${role}`);
    toast.success(`Role: ${role}`); load();
  };
  const setStatus = async (rid, status) => {
    await api.patch(`/admin/reports/${rid}/status?status=${status}`);
    toast.success(`Status: ${status}`); load();
  };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div>
        <div className="data-label">/// SUPER ADMIN PANEL</div>
        <h1 className="font-display text-3xl font-black uppercase tracking-tight">System control</h1>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Widget title="USERS" testid="admin-users-count"><Metric label="Total" value={stats?.users ?? "—"} /></Widget>
        <Widget title="REPORTS" testid="admin-reports-count"><Metric label="Submitted" value={stats?.reports ?? "—"} /></Widget>
        <Widget title="ALERTS" testid="admin-alerts-count"><Metric label="Subscribed" value={stats?.alerts ?? "—"} /></Widget>
        <Widget title="AI MESSAGES" testid="admin-ai-count"><Metric label="Logged" value={stats?.ai_messages ?? "—"} /></Widget>
      </div>

      <div className="flex flex-wrap gap-2">
        {["users", "reports", "audit", "kpis"].map((t) => (
          <button key={t} data-testid={`admin-tab-${t}`} onClick={() => setTab(t)}
            className={`px-3 py-2 border font-mono text-xs uppercase tracking-widest ${tab === t ? "border-[#2979FF] bg-[#1A1D24]" : "border-[#222631] text-[#8B949E] hover:bg-[#1A1D24]"}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === "kpis" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Widget title="USERS BY ROLE" testid="kpi-roles">
            {Object.entries(stats?.users_by_role || {}).map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-dashed border-[#222631] py-1">
                <span className="font-mono uppercase">{k}</span><span className="font-mono">{v}</span>
              </div>
            ))}
          </Widget>
          <Widget title="REPORTS BY CATEGORY" testid="kpi-cats">
            {Object.entries(stats?.reports_by_category || {}).map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-dashed border-[#222631] py-1">
                <span className="font-mono uppercase">{k}</span><span className="font-mono">{v}</span>
              </div>
            ))}
          </Widget>
        </div>
      )}

      {tab === "users" && (
        <Widget title={`USERS · ${users.length}`} testid="admin-users-list">
          <div className="overflow-x-auto">
            <table className="w-full text-sm font-mono">
              <thead>
                <tr className="text-left text-[#8B949E] border-b border-[#222631]">
                  <th className="p-2">Email</th><th className="p-2">Name</th><th className="p-2">Role</th><th className="p-2">Created</th><th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-[#222631]" data-testid={`admin-user-${u.id}`}>
                    <td className="p-2">{u.email}</td>
                    <td className="p-2">{u.name}</td>
                    <td className="p-2">
                      <StatusPill tone={u.role === "admin" ? "critical" : "info"}>{u.role}</StatusPill>
                    </td>
                    <td className="p-2 text-[#8B949E]">{new Date(u.created_at).toLocaleDateString()}</td>
                    <td className="p-2">
                      <select data-testid={`admin-user-role-${u.id}`} value={u.role} onChange={(e) => setRole(u.id, e.target.value)} className="text-xs">
                        {["citizen", "ngo", "researcher", "government", "organization", "admin"].map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Widget>
      )}

      {tab === "reports" && (
        <Widget title={`REPORTS · ${reports.length}`} testid="admin-reports-list">
          <div className="overflow-x-auto">
            <table className="w-full text-sm font-mono">
              <thead>
                <tr className="text-left text-[#8B949E] border-b border-[#222631]">
                  <th className="p-2">Category</th><th className="p-2">Description</th><th className="p-2">Priority</th><th className="p-2">Status</th><th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.id} className="border-b border-[#222631]" data-testid={`admin-report-${r.id}`}>
                    <td className="p-2 uppercase">{r.category}</td>
                    <td className="p-2 max-w-md truncate">{r.description}</td>
                    <td className="p-2">
                      <StatusPill tone={r.priority === "high" ? "critical" : r.priority === "medium" ? "warning" : "stable"}>{r.priority}</StatusPill>
                    </td>
                    <td className="p-2">{r.status}</td>
                    <td className="p-2">
                      <select value={r.status} onChange={(e) => setStatus(r.id, e.target.value)} className="text-xs" data-testid={`admin-report-status-${r.id}`}>
                        {["pending", "verified", "resolved", "rejected"].map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Widget>
      )}

      {tab === "audit" && (
        <Widget title={`AUDIT LOG · ${audit.length}`} testid="admin-audit">
          <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#222631] font-mono text-xs">
            {audit.map((e) => (
              <div key={e.id} className="p-2 flex justify-between">
                <span>{e.action} · {e.detail}</span>
                <span className="text-[#8B949E]">{new Date(e.ts).toLocaleString()}</span>
              </div>
            ))}
            {audit.length === 0 && <div className="data-label p-2">NO AUDIT EVENTS</div>}
          </div>
        </Widget>
      )}
    </div>
  );
}
