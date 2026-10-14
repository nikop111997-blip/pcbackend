"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, RefreshCw, Users, UserCheck, Clock3, CheckCircle2, Copy, Plus, X, Ticket, ChevronLeft, ChevronRight, AlertCircle } from "lucide-react";

const STATUSES = ["ALL", "INVITED", "REGISTERED", "ATTENDED", "CONVERTED", "CANCELLED"];
const dateLabel = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
const statusStyle = (status) => ({
  INVITED: "bg-amber-500/10 text-amber-300",
  REGISTERED: "bg-blue-500/10 text-blue-300",
  ATTENDED: "bg-[#b9d63b]/10 text-[#b9d63b]",
  CONVERTED: "bg-purple-500/15 text-purple-300",
  CANCELLED: "bg-red-500/10 text-red-300",
}[status] || "bg-white/5 text-white/50");

function Stat({ icon: Icon, label, value }) {
  return <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"><div className="flex items-center justify-between gap-3"><div><p className="text-sm text-white/40">{label}</p><p className="mt-2 text-2xl font-bold text-white">{value}</p></div><span className="rounded-xl bg-[#b9d63b]/10 p-3"><Icon size={20} className="text-[#b9d63b]" /></span></div></div>;
}

export default function GuestInvitesClient() {
  const [invites, setInvites] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [copied, setCopied] = useState("");
  const [form, setForm] = useState({ inviterMemberId: "", guestName: "", guestMobile: "", guestEmail: "" });
  const limit = 20;

  const fetchInvites = useCallback(async (currentPage, currentSearch, currentStatus) => {
    try {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({ page: String(currentPage), limit: String(limit), status: currentStatus, includeMembers: "true" });
      if (currentSearch.trim()) params.set("search", currentSearch.trim());
      const response = await fetch(`/api/admin/guest-passes?${params}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not load guest invites.");
      setInvites(result.invites || []);
      setMembers(result.members || []);
      setPagination(result.pagination || { page: currentPage, limit, total: 0, totalPages: 0 });
    } catch (err) {
      setError(err.message || "Could not load guest invites.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchInvites(1, "", "ALL"); }, [fetchInvites]);
  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); fetchInvites(1, search, status); }, 350);
    return () => clearTimeout(timer);
  }, [search, status, fetchInvites]);

  async function createInvite(event) {
    event.preventDefault();
    setSaving(true); setError(""); setSuccess("");
    try {
      const response = await fetch("/api/admin/guest-passes", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not create invite.");
      setShowCreate(false);
      setForm({ inviterMemberId: "", guestName: "", guestMobile: "", guestEmail: "" });
      setSuccess("Guest invite created. Copy its invite link from the table to share it.");
      setPage(1);
      await fetchInvites(1, search, status);
    } catch (err) {
      setError(err.message || "Could not create invite.");
    } finally {
      setSaving(false);
    }
  }

  async function copyLink(invite) {
    if (!invite.inviteUrl) return setError("Invite link is unavailable.");
    try {
      await navigator.clipboard.writeText(invite.inviteUrl);
      setCopied(invite._id); setSuccess("Invite link copied.");
      setTimeout(() => setCopied(""), 1600);
    } catch {
      setError("Unable to copy the invite link. Check browser clipboard permissions.");
    }
  }

  async function goToPage(nextPage) {
    if (nextPage < 1 || nextPage > pagination.totalPages) return;
    setPage(nextPage);
    await fetchInvites(nextPage, search, status);
  }

  const pageCounts = {
    invited: invites.filter((item) => item.status === "INVITED").length,
    registered: invites.filter((item) => item.status === "REGISTERED").length,
    attended: invites.filter((item) => item.status === "ATTENDED").length,
  };

  return <main className="space-y-6 font-sans">
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div><p className="text-sm text-white/40">Admin Management</p><h1 className="mt-1 text-3xl font-bold text-white">Guest Invites</h1><p className="mt-2 text-sm text-white/40">Create invite links and track registration, attendance and conversion.</p></div>
      <button type="button" onClick={() => { setError(""); setShowCreate(true); }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#b9d63b] px-5 py-3 text-sm font-semibold text-black hover:bg-[#c8e64a]"><Plus size={17} /> Create guest invite</button>
    </header>

    {success && <div className="flex items-center gap-3 rounded-xl border border-[#b9d63b]/20 bg-[#b9d63b]/10 px-4 py-3 text-sm text-[#b9d63b]"><CheckCircle2 size={18} /><span>{success}</span><button className="ml-auto" onClick={() => setSuccess("")} aria-label="Dismiss"><X size={16} /></button></div>}
    {error && <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300"><AlertCircle size={18} /><span>{error}</span><button className="ml-auto" onClick={() => setError("")} aria-label="Dismiss"><X size={16} /></button></div>}

    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Stat icon={Users} label="Total matching invites" value={pagination.total} />
      <Stat icon={Clock3} label="Invited on this page" value={pageCounts.invited} />
      <Stat icon={UserCheck} label="Registered on this page" value={pageCounts.registered} />
      <Stat icon={CheckCircle2} label="Attended on this page" value={pageCounts.attended} />
    </div>

    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><div className="flex flex-col gap-3 md:flex-row">
      <div className="relative flex-1"><Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search guest, inviter, email or mobile..." className="h-12 w-full rounded-xl border border-white/10 bg-[#0d0913] pl-11 pr-4 text-sm text-white outline-none placeholder:text-white/25 focus:border-[#b9d63b]/50" /></div>
      <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-12 rounded-xl border border-white/10 bg-[#0d0913] px-4 text-sm text-white outline-none">{STATUSES.map((s) => <option key={s} value={s}>{s === "ALL" ? "All statuses" : s}</option>)}</select>
      <button type="button" onClick={() => fetchInvites(page, search, status)} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-white/70 hover:bg-white/5"><RefreshCw size={16} /> Refresh</button>
    </div></section>

    <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"><div className="overflow-x-auto"><table className="w-full min-w-[1000px]">
      <thead><tr className="border-b border-white/10">{["Guest", "Invited by", "Status", "Event", "Created", "Invite link"].map((h) => <th key={h} className="px-5 py-4 text-left text-xs font-medium uppercase tracking-wider text-white/35">{h}</th>)}</tr></thead>
      <tbody>
        {loading ? Array.from({ length: 5 }).map((_, i) => <tr key={i}>{Array.from({ length: 6 }).map((__, j) => <td key={j} className="px-5 py-5"><div className="h-4 w-24 animate-pulse rounded bg-white/5" /></td>)}</tr>)
        : invites.length === 0 ? <tr><td colSpan={6} className="px-6 py-16 text-center"><Ticket size={38} className="mx-auto text-white/10" /><p className="mt-4 text-sm font-medium text-white/50">No guest invites found</p><p className="mt-1 text-xs text-white/30">Create an invite to get started.</p></td></tr>
        : invites.map((invite) => <tr key={invite._id} className="border-b border-white/5 last:border-0">
          <td className="px-5 py-4"><p className="text-sm font-medium text-white">{invite.guestName || "Guest"}</p><p className="mt-1 text-xs text-white/35">{invite.guestMobile || invite.guestEmail || "Contact not provided"}</p></td>
          <td className="px-5 py-4"><p className="text-sm text-white/80">{invite.inviterName || "Unknown member"}</p><p className="mt-1 text-xs text-white/35">{invite.inviterMobile || invite.inviterEmail || "—"}</p></td>
          <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle(invite.status)}`}>{invite.status || "INVITED"}</span></td>
          <td className="px-5 py-4 text-sm text-white/60">{invite.eventName || (invite.eventId ? String(invite.eventId) : "No event linked")}</td>
          <td className="px-5 py-4 text-sm text-white/50">{dateLabel(invite.createdAt)}</td>
          <td className="px-5 py-4"><button type="button" onClick={() => copyLink(invite)} disabled={!invite.inviteUrl} className="inline-flex items-center gap-1.5 rounded-lg bg-[#b9d63b] px-3 py-2 text-xs font-semibold text-black hover:bg-[#c8e64a] disabled:opacity-40"><Copy size={14} />{copied === invite._id ? "Copied" : "Copy link"}</button></td>
        </tr>)}
      </tbody>
    </table></div>
    {!loading && pagination.totalPages > 1 && <div className="flex items-center justify-between border-t border-white/10 px-5 py-4"><p className="text-sm text-white/40">Page <span className="text-white">{pagination.page}</span> of <span className="text-white">{pagination.totalPages}</span> · {pagination.total} invites</p><div className="flex gap-2"><button disabled={page <= 1} onClick={() => goToPage(page - 1)} className="rounded-lg border border-white/10 p-2 text-white/50 disabled:opacity-30"><ChevronLeft size={17} /></button><button disabled={page >= pagination.totalPages} onClick={() => goToPage(page + 1)} className="rounded-lg border border-white/10 p-2 text-white/50 disabled:opacity-30"><ChevronRight size={17} /></button></div></div>}
    </section>

    {showCreate && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget && !saving) setShowCreate(false); }}>
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-[#17111f] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-5"><div><h2 className="text-lg font-semibold text-white">Create guest invite</h2><p className="mt-1 text-sm text-white/40">Create a unique invite link for guest registration.</p></div><button type="button" disabled={saving} onClick={() => setShowCreate(false)} className="rounded-lg p-2 text-white/40 hover:bg-white/5 disabled:opacity-40"><X size={20} /></button></div>
        <form onSubmit={createInvite} className="space-y-4 p-6">
          <div><label className="mb-2 block text-sm font-medium text-white/70">Inviting member *</label><select required value={form.inviterMemberId} onChange={(e) => setForm({ ...form, inviterMemberId: e.target.value })} className="h-12 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-white outline-none focus:border-[#b9d63b]/50"><option value="">Select member</option>{members.map((m) => <option key={m._id} value={m._id}>{m.name}{m.mobile ? ` · ${m.mobile}` : ""}{m.email ? ` · ${m.email}` : ""}</option>)}</select></div>
          <div><label className="mb-2 block text-sm font-medium text-white/70">Guest name *</label><input required value={form.guestName} onChange={(e) => setForm({ ...form, guestName: e.target.value })} placeholder="Enter guest name" className="h-12 w-full rounded-xl border border-white/10 bg-black/20 px-4 text-sm text-white outline-none placeholder:text-white/20 focus:border-[#b9d63b]/40" /></div>
          <div className="grid gap-4 sm:grid-cols-2"><div><label className="mb-2 block text-sm font-medium text-white/70">Guest mobile</label><input inputMode="numeric" maxLength={10} value={form.guestMobile} onChange={(e) => setForm({ ...form, guestMobile: e.target.value.replace(/\\D/g, "").slice(0, 10) })} placeholder="10-digit mobile" className="h-12 w-full rounded-xl border border-white/10 bg-black/20 px-4 text-sm text-white outline-none placeholder:text-white/20 focus:border-[#b9d63b]/40" /></div><div><label className="mb-2 block text-sm font-medium text-white/70">Guest email</label><input type="email" value={form.guestEmail} onChange={(e) => setForm({ ...form, guestEmail: e.target.value })} placeholder="guest@example.com" className="h-12 w-full rounded-xl border border-white/10 bg-black/20 px-4 text-sm text-white outline-none placeholder:text-white/20 focus:border-[#b9d63b]/40" /></div></div>
          <p className="text-xs text-white/35">At least one contact method is required. Invites are unlimited; each invite has a unique token.</p>
          <div className="flex gap-3 pt-2"><button type="button" disabled={saving} onClick={() => setShowCreate(false)} className="flex-1 rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-white/60 hover:bg-white/5">Cancel</button><button type="submit" disabled={saving || !form.inviterMemberId || !form.guestName.trim() || (!form.guestMobile.trim() && !form.guestEmail.trim())} className="flex-1 rounded-xl bg-[#b9d63b] px-4 py-3 text-sm font-semibold text-black hover:bg-[#c8e64a] disabled:opacity-50">{saving ? "Creating..." : "Create invite"}</button></div>
        </form>
      </div>
    </div>}
  </main>;
}
