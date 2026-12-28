"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Search,
  MapPin,
  Users,
  Crown,
  ShieldCheck,
  UserPlus,
  X,
  Check,
  RefreshCw,
} from "lucide-react";

const ROLE_LABELS = {
  SUPERCOACH: "Super Coach",
  COACH: "Coach",
  CHARTER_COACH: "Charter Coach",
};

export default function ClubOperationsClient() {
  const [clubs, setClubs] = useState([]);
  const [superCoaches, setSuperCoaches] = useState([]);
  const [coaches, setCoaches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  const [selectedClub, setSelectedClub] = useState(null);
  const [headId, setHeadId] = useState("");
  const [coachIds, setCoachIds] = useState([]);
  const [coachSearch, setCoachSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/admin/clubs/operations", {
        cache: "no-store",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load clubs.");
      }

      setClubs(data.clubs || []);
      setSuperCoaches(data.superCoaches || []);
      setCoaches(data.coaches || []);
    } catch (err) {
      setError(err.message || "Failed to load club operations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openTeamModal(club) {
    setSelectedClub(club);
    setHeadId(club.superCoachId || "");
    setCoachIds(club.coachIds || []);
    setCoachSearch("");
    setSaveError("");
    setSuccess("");
  }

  function closeTeamModal() {
    if (saving) return;

    setSelectedClub(null);
    setHeadId("");
    setCoachIds([]);
    setSaveError("");
    setSuccess("");
  }

  function changeHead(id) {
    setHeadId(id);
    setSaveError("");
    setSuccess("");
    setCoachIds((current) => current.filter((coachId) => coachId !== id));
  }

  function toggleCoach(id) {
    setSaveError("");
    setSuccess("");

    setCoachIds((current) => {
      if (current.includes(id)) {
        return current.filter((coachId) => coachId !== id);
      }

      if (id === headId) {
        setSaveError("The Head cannot also be a coach.");
        return current;
      }

      if (current.length >= 5) {
        setSaveError("A club can have a maximum of five coaches.");
        return current;
      }

      return [...current, id];
    });
  }

  async function saveTeam() {
    if (!selectedClub) return;

    if (!headId) {
      setSaveError("Please select a Super Coach as Head.");
      return;
    }

    try {
      setSaving(true);
      setSaveError("");
      setSuccess("");

      const response = await fetch(
        `/api/admin/clubs/${selectedClub._id}/team`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            headSuperCoachId: headId,
            coachIds,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to save club team.");
      }

      setClubs((current) =>
        current.map((club) =>
          club._id === selectedClub._id
            ? { ...club, superCoachId: headId, coachIds }
            : club
        )
      );

      setSuccess("Club team saved successfully.");

      window.setTimeout(() => {
        setSelectedClub(null);
        setHeadId("");
        setCoachIds([]);
        setSuccess("");
      }, 900);
    } catch (err) {
      setSaveError(err.message || "Failed to save club team.");
    } finally {
      setSaving(false);
    }
  }

  const filteredClubs = clubs.filter((club) => {
    const query = search.trim().toLowerCase();

    return (
      !query ||
      [club.name, club.city, club.area].some((value) =>
        String(value || "").toLowerCase().includes(query)
      )
    );
  });

  // Coach search: name, email, mobile or role
  const activeCoaches = coaches.filter((coach) => coach.isActive);
  const coachQuery = coachSearch.trim().toLowerCase();
  const visibleCoaches = activeCoaches.filter(
    (coach) =>
      !coachQuery ||
      [coach.name, coach.email, coach.mobile, ROLE_LABELS[coach.role]].some(
        (value) => String(value || "").toLowerCase().includes(coachQuery)
      )
  );

  function memberName(id, members) {
    return members.find((member) => member._id === id)?.name ||
      "Unavailable member";
  }

  const activeCount = clubs.filter(
    (club) => club.status === "ACTIVE"
  ).length;

  const assignedHeads = clubs.filter(
    (club) => club.superCoachId
  ).length;

  const coachAssignments = clubs.reduce(
    (sum, club) => sum + club.coachIds.length,
    0
  );

  return (
    <div className="space-y-6 text-white font-sans">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-[#b9d63b]/10 p-3 text-[#b9d63b]">
            <Building2 size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Club Operations</h1>
            <p className="mt-1 text-sm text-white/40">
              Assign a Head and manage each club's coaching team.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm text-white/70 hover:bg-white/5 disabled:opacity-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard icon={<Building2 size={20} />} title="Total Clubs" value={clubs.length} />
        <SummaryCard icon={<ShieldCheck size={20} />} title="Active Clubs" value={activeCount} />
        <SummaryCard icon={<Crown size={20} />} title="Heads Assigned" value={assignedHeads} />
        <SummaryCard icon={<Users size={20} />} title="Coach Assignments" value={coachAssignments} />
      </div>

      <div className="relative">
        <Search
          size={18}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30"
        />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search clubs by name, city or area..."
          className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] pl-11 pr-4 text-sm outline-none placeholder:text-white/30 focus:border-[#b9d63b]/40"
        />
      </div>

      {error && <Notice type="error">{error}</Notice>}

      {loading ? (
        <div className="rounded-2xl border border-white/10 p-12 text-center text-white/40">
          Loading clubs...
        </div>
      ) : filteredClubs.length === 0 ? (
        <div className="rounded-2xl border border-white/10 p-12 text-center">
          <Building2 size={32} className="mx-auto mb-3 text-white/30" />
          <p>No clubs found.</p>
          <p className="mt-1 text-sm text-white/40">
            Create a club first or try a different search.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          {filteredClubs.map((club) => (
            <article
              key={club._id}
              className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
            >
              <div className="flex items-start justify-between gap-3 border-b border-white/10 p-5">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="rounded-xl bg-white/5 p-3 text-[#b9d63b]">
                    <Building2 size={21} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-semibold">
                      {club.name}
                    </h2>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-white/40">
                      <MapPin size={14} />
                      {[club.area, club.city].filter(Boolean).join(", ") ||
                        club.location ||
                        "Location not specified"}
                    </p>
                  </div>
                </div>

                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-xs ${
                    club.status === "ACTIVE"
                      ? "bg-[#b9d63b]/10 text-[#b9d63b]"
                      : "bg-white/10 text-white/50"
                  }`}
                >
                  {club.status}
                </span>
              </div>

              <div className="space-y-4 p-5">
                <div className="rounded-xl border border-white/10 bg-black/10 p-4">
                  <div className="mb-2 flex items-center gap-2 text-[#b9d63b]">
                    <Crown size={16} />
                    <span className="text-xs font-semibold uppercase tracking-wider text-white/40">
                      Club Head
                    </span>
                  </div>
                  <p className="font-medium">
                    {club.superCoachId
                      ? memberName(club.superCoachId, superCoaches)
                      : "No Head assigned"}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-black/10 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[#b9d63b]">
                      <Users size={16} />
                      <span className="text-xs font-semibold uppercase tracking-wider text-white/40">
                        Coaching Team
                      </span>
                    </div>
                    <span className="rounded-full bg-white/5 px-2.5 py-1 text-xs text-white/50">
                      {club.coachIds.length}/5
                    </span>
                  </div>

                  {club.coachIds.length ? (
                    <div className="flex flex-wrap gap-2">
                      {club.coachIds.map((id) => (
                        <span
                          key={id}
                          className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/70"
                        >
                          {memberName(id, coaches)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-white/30">
                      No coaches assigned yet.
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-white/40">
                    Charter Membership
                  </span>
                  <span className={
                    club.isCharterMembershipAvailable
                      ? "text-[#b9d63b]"
                      : "text-white/40"
                  }>
                    {club.isCharterMembershipAvailable
                      ? "Available"
                      : "Unavailable"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openTeamModal(club)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#b9d63b] px-4 py-3 text-sm font-semibold text-black hover:bg-[#c7e34d]"
                >
                  <UserPlus size={16} />
                  Manage Club Team
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {selectedClub && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              closeTeamModal();
            }
          }}
        >
          <section className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#17111f] shadow-2xl">
            <header className="flex items-center justify-between border-b border-white/10 p-5 sm:p-6">
              <div>
                <h2 className="text-lg font-semibold">Manage Club Team</h2>
                <p className="mt-1 text-sm text-white/40">
                  {selectedClub.name}
                </p>
              </div>
              <button
                type="button"
                onClick={closeTeamModal}
                disabled={saving}
                aria-label="Close popup"
                className="rounded-lg p-2 text-white/40 hover:bg-white/5 hover:text-white"
              >
                <X size={20} />
              </button>
            </header>

            <div className="space-y-6 overflow-y-auto p-5 sm:p-6">
              <section>
                <div className="mb-2 flex items-center gap-2">
                  <Crown size={18} className="text-[#b9d63b]" />
                  <h3 className="font-semibold">Assign Club Head</h3>
                </div>
                <p className="mb-3 text-sm text-white/40">
                  Choose one active Super Coach.
                </p>

                <select
                  value={headId}
                  onChange={(event) => changeHead(event.target.value)}
                  disabled={saving}
                  className="h-12 w-full rounded-xl border border-white/10 bg-[#211a2a] px-4 text-sm outline-none focus:border-[#b9d63b]/50"
                >
                  <option value="">Select a Super Coach</option>
                  {superCoaches
                    .filter((member) => member.isActive)
                    .map((member) => (
                      <option key={member._id} value={member._id}>
                        {member.name}
                        {member.mobile ? ` — ${member.mobile}` : ""}
                      </option>
                    ))}
                </select>

                {superCoaches.filter((member) => member.isActive).length === 0 && (
                  <p className="mt-2 text-xs text-amber-400">
                    No active Super Coaches found. Assign the SUPERCOACH role first.
                  </p>
                )}
              </section>

              <div className="border-t border-white/10" />

              <section>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Users size={18} className="text-[#b9d63b]" />
                    <h3 className="font-semibold">Assign Coaches</h3>
                  </div>
                  <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-white/50">
                    {coachIds.length}/5 selected
                  </span>
                </div>

                <p className="mb-4 text-sm text-white/40">
                  Select up to five active Coaches or Charter Coaches.
                </p>

                {/* Selected coaches */}
                {coachIds.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {coachIds.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleCoach(id)}
                        disabled={saving}
                        aria-label={`Remove ${memberName(id, coaches)}`}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#b9d63b]/40 bg-[#b9d63b]/[0.08] px-3 py-2 text-xs"
                      >
                        {memberName(id, coaches)}
                        <X size={14} />
                      </button>
                    ))}
                  </div>
                )}

                {/* Coach search */}
                <div className="relative mb-3">
                  <Search
                    size={17}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/30"
                  />
                  <input
                    type="text"
                    value={coachSearch}
                    onChange={(event) => setCoachSearch(event.target.value)}
                    placeholder="Search coach by name, email or mobile..."
                    aria-label="Search coaches"
                    disabled={saving}
                    className="h-11 w-full rounded-xl border border-white/10 bg-black/20 pl-10 pr-4 text-sm outline-none placeholder:text-white/30 focus:border-[#b9d63b]/50"
                  />
                </div>

                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {visibleCoaches.map((coach) => {
                    const checked = coachIds.includes(coach._id);
                    const isHead = coach._id === headId;
                    const disabled =
                      saving ||
                      isHead ||
                      (!checked && coachIds.length >= 5);

                    return (
                      <label
                        key={coach._id}
                        className={`flex items-center gap-3 rounded-xl border p-3 ${
                          checked
                            ? "border-[#b9d63b]/40 bg-[#b9d63b]/[0.06]"
                            : "border-white/10 bg-white/[0.02]"
                        } ${
                          disabled && !checked
                            ? "cursor-not-allowed opacity-40"
                            : "cursor-pointer"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => toggleCoach(coach._id)}
                          className="h-4 w-4 accent-[#b9d63b]"
                        />

                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/60">
                          <ShieldCheck size={18} />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {coach.name}
                          </span>
                          <span className="mt-1 block truncate text-xs text-white/40">
                            {coach.email || coach.mobile || "No contact"}
                          </span>
                        </span>

                        <span className="shrink-0 rounded-lg bg-white/5 px-2 py-1 text-[10px] text-white/50">
                          {ROLE_LABELS[coach.role]}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {visibleCoaches.length === 0 && (
                  <p className="rounded-xl border border-white/10 p-4 text-sm text-white/40">
                    {activeCoaches.length === 0
                      ? "No active Coaches or Charter Coaches found."
                      : "No coaches match your search."}
                  </p>
                )}
              </section>

              {saveError && <Notice type="error">{saveError}</Notice>}
              {success && <Notice type="success">{success}</Notice>}
            </div>

            <footer className="flex gap-3 border-t border-white/10 p-5 sm:px-6">
              <button
                type="button"
                onClick={closeTeamModal}
                disabled={saving}
                className="flex-1 rounded-xl border border-white/10 px-4 py-3 text-sm text-white/60 hover:bg-white/5 disabled:opacity-40"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={saveTeam}
                disabled={saving || !!success}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#b9d63b] px-4 py-3 text-sm font-semibold text-black hover:bg-[#c7e34d] disabled:opacity-50"
              >
                <Check size={17} />
                {saving ? "Saving..." : "Save Team"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ icon, title, value }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-[#b9d63b]/10 p-3 text-[#b9d63b]">
          {icon}
        </div>
        <div>
          <p className="text-sm text-white/40">{title}</p>
          <p className="mt-1 text-2xl font-bold">{value}</p>
        </div>
      </div>
    </div>
  );
}

function Notice({ type, children }) {
  const styles =
    type === "success"
      ? "border-[#b9d63b]/20 bg-[#b9d63b]/10 text-[#b9d63b]"
      : "border-red-500/20 bg-red-500/10 text-red-400";

  return (
    <div className={`rounded-xl border p-3 text-sm ${styles}`}>
      {children}
    </div>
  );
}