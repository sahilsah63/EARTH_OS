import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Widget } from "@/components/Widget";
import { StatusPill } from "@/components/StatusDot";
import { Buildings, Plus, Trash, UserPlus } from "@phosphor-icons/react";
import { toast } from "sonner";

export default function Organization() {
  const [teams, setTeams] = useState([]);
  const [draft, setDraft] = useState({ name: "", description: "" });
  const [inviteEmail, setInviteEmail] = useState("");
  const [selected, setSelected] = useState(null);

  const load = async () => {
    const { data } = await api.get("/teams");
    setTeams(data.teams || []);
    if (data.teams?.[0] && !selected) setSelected(data.teams[0]);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line

  const create = async (e) => {
    e.preventDefault();
    if (!draft.name) return toast.error("Name required");
    try {
      const { data } = await api.post("/teams", draft);
      setTeams((t) => [data, ...t]);
      setSelected(data);
      setDraft({ name: "", description: "" });
      toast.success("Team created");
    } catch { toast.error("Failed"); }
  };

  const invite = async (e) => {
    e.preventDefault();
    if (!selected) return toast.error("Select a team");
    try {
      await api.post(`/teams/${selected.id}/invite`, { email: inviteEmail, role: "member" });
      setInviteEmail("");
      toast.success("Member added");
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed");
    }
  };

  const del = async (tid) => {
    if (!window.confirm("Delete team?")) return;
    try { await api.delete(`/teams/${tid}`); setSelected(null); load(); } catch { toast.error("Forbidden"); }
  };

  return (
    <div className="p-4 sm:p-6 flex flex-col gap-4">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <div>
          <div className="data-label">/// ORGANIZATION PORTAL</div>
          <h1 className="font-display text-3xl font-black uppercase tracking-tight">Teams & members</h1>
          <p className="text-[#8B949E] text-sm mt-1">Create a team, invite members, share monitoring dashboards.</p>
        </div>
        <StatusPill tone="info"><Buildings size={10} className="inline mr-1" /> {teams.length} TEAMS</StatusPill>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={create} className="widget" data-testid="team-create-form">
          <div className="widget-header"><span className="widget-title">NEW TEAM</span></div>
          <label className="data-label">NAME</label>
          <input data-testid="team-name" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="w-full" />
          <label className="data-label mt-2">DESCRIPTION</label>
          <textarea data-testid="team-desc" rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className="w-full" />
          <button data-testid="team-submit" className="bg-[#2979FF] text-white font-mono uppercase tracking-widest text-xs py-3 mt-3 flex items-center justify-center gap-2">
            <Plus size={12} /> Create team
          </button>
        </form>

        <Widget className="lg:col-span-2" title="MY TEAMS" testid="team-list">
          {teams.length === 0 && <span className="data-label">NO TEAMS YET</span>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {teams.map((t) => (
              <button key={t.id} onClick={() => setSelected(t)} data-testid={`team-${t.id}`}
                className={`border p-3 text-left flex flex-col gap-1 ${selected?.id === t.id ? "border-[#2979FF] bg-[#1A1D24]" : "border-[#222631]"}`}>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm">{t.name}</span>
                  <span className="data-label">{t.members?.length || 0} MEMBERS</span>
                </div>
                {t.description && <div className="text-xs text-[#8B949E]">{t.description}</div>}
              </button>
            ))}
          </div>
        </Widget>
      </div>

      {selected && (
        <Widget title={`TEAM · ${selected.name.toUpperCase()}`} testid="team-detail"
          action={
            <button onClick={() => del(selected.id)} className="text-[#FF3333] p-1 border border-[#222631]" data-testid="team-delete">
              <Trash size={12} />
            </button>
          }>
          <form onSubmit={invite} className="flex gap-2" data-testid="team-invite-form">
            <input data-testid="team-invite-email" type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="member@example.com" className="flex-1" />
            <button className="bg-[#2979FF] text-white px-4 font-mono uppercase tracking-widest text-xs flex items-center gap-2" data-testid="team-invite-submit">
              <UserPlus size={12} /> Add member
            </button>
          </form>
          <div className="divide-y divide-[#222631] mt-2">
            {selected.members?.map((m, i) => (
              <div key={i} className="py-2 flex items-center justify-between" data-testid={`team-member-${i}`}>
                <div>
                  <div className="font-mono text-sm">{m.email}</div>
                  <div className="data-label">{m.role}</div>
                </div>
                {m.role === "owner" && <StatusPill tone="info">OWNER</StatusPill>}
              </div>
            ))}
          </div>
        </Widget>
      )}
    </div>
  );
}
