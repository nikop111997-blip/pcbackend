
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Search,
  RefreshCw,
  Users,
  CheckCircle2,
  Clock3,
  Gift,
  Shirt,
  ChevronLeft,
  ChevronRight,
  MapPin,
  X,
  Package,
  CalendarDays,
  User,
  Eye,
  Phone,
  Mail,
  CreditCard,
} from "lucide-react";

const BENEFITS = {
  tshirt: "T-Shirt",
  shaker: "Shaker",
  purpleBag: "Purple Bag",
  purplePledge: "Purple Pledge",
  bodyAssessment: "Body Assessment",
};

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};

function Stat({ label, value, icon: Icon }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-white/40">{label}</p>
          <p className="mt-2 text-2xl font-bold text-white">
            {value ?? 0}
          </p>
        </div>
        <span className="rounded-xl bg-[#b9d63b]/10 p-3">
          <Icon size={20} className="text-[#b9d63b]" />
        </span>
      </div>
    </div>
  );
}

function Status({ given }) {
  return given ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#b9d63b]/10 px-3 py-1.5 text-xs font-medium text-[#b9d63b]">
      <CheckCircle2 size={13} /> Given
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300">
      <Clock3 size={13} /> Pending
    </span>
  );
}

function Detail({ label, value, icon: Icon }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
      <div className="flex items-center gap-2 text-xs text-white/35">
        {Icon && <Icon size={14} />}
        {label}
      </div>
      <p className="mt-2 break-words text-sm font-medium text-white/85">
        {value || "—"}
      </p>
    </div>
  );
}

export default function FirstMembershipBenefitsClient() {
  const [members, setMembers] = useState([]);
  const [stats, setStats] = useState({
    totalBenefits: 0,
    given: 0,
    pending: 0,
    benefitStats: [],
  });

  const [clubs, setClubs] = useState([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [clubId, setClubId] = useState("");
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedMember, setSelectedMember] = useState(null);

  const fetchMembers = useCallback(async (currentPage = 1) => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(currentPage),
        limit: "20",
        status,
      });

      if (search.trim()) params.set("search", search.trim());
      if (clubId) params.set("clubId", clubId);

      const response = await fetch(
        `/api/admin/first-membership-benefit?${params}`,
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to load records");
      }

      setMembers(result.benefits || []);
      setStats(result.stats || {
        totalBenefits: 0,
        given: 0,
        pending: 0,
        benefitStats: [],
      });

      setClubs(result.clubs || []);

      setPagination(result.pagination || {
        page: currentPage,
        limit: 20,
        total: 0,
        totalPages: 0,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, status, clubId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      fetchMembers(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [fetchMembers]);

  const changePage = (next) => {
    if (next < 1 || next > pagination.totalPages) return;
    setPage(next);
    fetchMembers(next);
  };

  const givenCount = (member) =>
    member.benefits?.filter(
      (b) => b.status === "GIVEN"
    ).length || 0;

  const pendingCount = (member) =>
    member.benefits?.filter(
      (b) => b.status !== "GIVEN"
    ).length || 0;

  return (
    <main className="space-y-6 font-sans text-white">

      {/* HEADER */}

      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-white/40">
            Admin Management
          </p>
          <h1 className="mt-1 text-3xl font-bold">
            First Membership Benefits
          </h1>
          <p className="mt-2 text-sm text-white/40">
            One member per record. Click any member to see
            their complete benefit distribution history.
          </p>
        </div>

        <button
          onClick={() => fetchMembers(page)}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm hover:bg-white/5"
        >
          <RefreshCw size={16} /> Refresh
        </button>
      </header>

      {/* ERROR */}

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* STATS */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={Users}
          label="Total first members"
          value={pagination.total}
        />
        <Stat
          icon={Gift}
          label="Total benefits"
          value={stats.totalBenefits}
        />
        <Stat
          icon={CheckCircle2}
          label="Benefits given"
          value={stats.given}
        />
        <Stat
          icon={Clock3}
          label="Benefits pending"
          value={stats.pending}
        />
      </div>

      {/* BENEFIT SUMMARY */}

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="mb-4 text-sm font-semibold">
          Benefit distribution summary
        </h2>

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
          {Object.entries(BENEFITS).map(([key, label]) => {
            const item = stats.benefitStats?.find(
              (s) => s._id === key
            );

            const total = item?.total || 0;
            const given = item?.given || 0;
            const percent = total
              ? Math.round((given / total) * 100)
              : 0;

            return (
              <div
                key={key}
                className="rounded-xl border border-white/10 bg-black/20 p-4"
              >
                <p className="text-xs text-white/50">{label}</p>

                <p className="mt-3 text-xl font-bold">
                  {given}
                  <span className="ml-1 text-xs font-normal text-white/30">
                    / {total}
                  </span>
                </p>

                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#b9d63b]"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-white/35">
                  {percent}% completed
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FILTERS */}

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search member, mobile, email or club..."
              className="h-12 w-full rounded-xl border border-white/10 bg-[#0d0913] pl-11 pr-4 text-sm outline-none"
            />
          </div>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-12 rounded-xl border border-white/10 bg-[#0d0913] px-4 text-sm"
          >
            <option value="all">All members</option>
            <option value="given">All benefits given</option>
            <option value="pending">Has pending benefits</option>
          </select>

          <select
            value={clubId}
            onChange={(e) => setClubId(e.target.value)}
            className="h-12 rounded-xl border border-white/10 bg-[#0d0913] px-4 text-sm"
          >
            <option value="">All clubs</option>
            {clubs.map((club) => (
              <option key={club._id} value={club._id}>
                {club.name} · {club.city}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* MEMBER TABLE */}

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 className="font-semibold">Members</h2>
          <span className="text-xs text-white/40">
            {pagination.total} members
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px]">
            <thead>
              <tr className="border-b border-white/10">
                {[
                  "Member",
                  "Membership",
                  "T-Shirt Size",
                  "Benefits Given",
                  "Pending",
                  "Overall Status",
                  "Action",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="px-5 py-4 text-left text-xs font-medium uppercase tracking-wider text-white/35"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-white/40"
                  >
                    Loading members...
                  </td>
                </tr>
              ) : members.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-16 text-center text-sm text-white/40"
                  >
                    No first membership members found.
                  </td>
                </tr>
              ) : (
                members.map((member) => {
                  const total = member.benefits?.length || 0;
                  const given = givenCount(member);
                  const pending = pendingCount(member);

                  return (
                    <tr
                      key={member._id}
                      onClick={() => setSelectedMember(member)}
                      className="cursor-pointer border-b border-white/5 transition hover:bg-white/[0.04]"
                    >
                      <td className="px-5 py-4">
                        <p className="text-sm font-semibold">
                          {member.member?.name || "Unknown"}
                        </p>
                        <p className="mt-1 text-xs text-white/40">
                          {member.member?.mobile || "—"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm">
                          {member.membership?.plan || "—"}
                        </p>
                        <p className="mt-1 text-xs text-white/40">
                          {formatDate(member.membership?.startDate)}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-lg bg-purple-500/10 px-3 py-2 text-sm text-purple-300">
                          {member.member?.profile?.tshirtSize || "—"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-semibold text-[#b9d63b]">
                          {given}
                        </span>
                        <span className="text-white/30">
                          {" "} / {total}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-semibold text-amber-300">
                          {pending}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <Status given={total > 0 && pending === 0} />
                      </td>

                      <td className="px-5 py-4">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMember(member);
                          }}
                          className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs hover:bg-white/10"
                        >
                          <Eye size={14} /> View details
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}

        {!loading && pagination.totalPages > 0 && (
          <div className="flex items-center justify-between border-t border-white/10 px-5 py-4">
            <p className="text-xs text-white/40">
              Page {pagination.page} of {pagination.totalPages}
              {" · "}{pagination.total} members
            </p>

            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
                className="rounded-lg border border-white/10 p-2 disabled:opacity-30"
              >
                <ChevronLeft size={17} />
              </button>

              <button
                disabled={page >= pagination.totalPages}
                onClick={() => changePage(page + 1)}
                className="rounded-lg border border-white/10 p-2 disabled:opacity-30"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* RIGHT DRAWER */}

      {selectedMember && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedMember(null);
            }
          }}
        >
          <aside className="absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col overflow-hidden border-l border-white/10 bg-[#17111f] shadow-2xl">

            {/* DRAWER HEADER */}

            <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
              <div>
                <p className="text-xs text-white/40">
                  FIRST MEMBERSHIP RECORD
                </p>
                <h2 className="mt-1 text-xl font-bold">
                  Member Details
                </h2>
              </div>

              <button
                onClick={() => setSelectedMember(null)}
                className="rounded-lg p-2 text-white/50 hover:bg-white/10"
              >
                <X size={21} />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">

              {/* MEMBER INFORMATION */}

              <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <div className="flex items-start gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/15 text-purple-300">
                    <User size={25} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="text-xl font-bold">
                      {selectedMember.member?.name || "Unknown"}
                    </h3>
                    <p className="mt-1 text-sm text-white/40">
                      {selectedMember.member?.mobile || "—"}
                    </p>
                    <p className="mt-1 break-all text-xs text-white/30">
                      {selectedMember.member?.email || "—"}
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <Detail
                    label="City"
                    value={selectedMember.member?.city}
                    icon={MapPin}
                  />
                  <Detail
                    label="Referral code"
                    value={selectedMember.member?.referralCode}
                  />
                  <Detail
                    label="T-Shirt size"
                    value={selectedMember.member?.profile?.tshirtSize}
                    icon={Shirt}
                  />
                  <Detail
                    label="Membership plan"
                    value={selectedMember.membership?.plan}
                    icon={CreditCard}
                  />
                </div>
              </section>

              {/* MEMBERSHIP */}

              <section>
                <h3 className="mb-3 text-sm font-semibold">
                  Membership information
                </h3>

                <div className="grid grid-cols-2 gap-3">
                  <Detail
                    label="Membership amount"
                    value={
                      selectedMember.membership?.amount != null
                        ? `₹${selectedMember.membership.amount.toLocaleString("en-IN")}`
                        : "—"
                    }
                  />
                  <Detail
                    label="Start date"
                    value={formatDate(selectedMember.membership?.startDate)}
                    icon={CalendarDays}
                  />
                  <Detail
                    label="End date"
                    value={formatDate(selectedMember.membership?.endDate)}
                  />
                  <Detail
                    label="Total benefits"
                    value={selectedMember.benefits?.length || 0}
                  />
                </div>
              </section>

              {/* BENEFITS */}

              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold">
                    First membership benefits
                  </h3>

                  <span className="text-xs text-white/40">
                    {givenCount(selectedMember)} /{" "}
                    {selectedMember.benefits?.length || 0} given
                  </span>
                </div>

                <div className="space-y-3">
                  {Object.entries(BENEFITS).map(([key, label]) => {
                    const benefit = selectedMember.benefits?.find(
                      (b) => b.benefit === key
                    );

                    if (!benefit) return null;

                    return (
                      <div
                        key={key}
                        className="rounded-2xl border border-white/10 bg-white/[0.025] p-4"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="rounded-xl bg-white/5 p-2.5">
                              {key === "tshirt" ? (
                                <Shirt size={19} className="text-purple-300" />
                              ) : (
                                <Package size={19} className="text-[#b9d63b]" />
                              )}
                            </div>

                            <div>
                              <p className="text-sm font-semibold">
                                {label}
                              </p>
                              {key === "tshirt" && (
                                <p className="mt-1 text-xs text-white/40">
                                  Size: {selectedMember.member?.profile?.tshirtSize || "Not provided"}
                                </p>
                              )}
                            </div>
                          </div>

                          <Status given={benefit.status === "GIVEN"} />
                        </div>

                        {benefit.status === "GIVEN" && (
                          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
                            <Detail
                              label="Given by"
                              value={benefit.givenBy?.name}
                              icon={User}
                            />

                            <Detail
                              label="Distributor mobile"
                              value={benefit.givenBy?.mobile}
                              icon={Phone}
                            />

                            <Detail
                              label="Given date"
                              value={formatDate(benefit.givenAt)}
                              icon={CalendarDays}
                            />

                            <Detail
                              label="Confirmed date"
                              value={formatDate(benefit.confirmedAt)}
                              icon={CheckCircle2}
                            />

                            <Detail
                              label="Club"
                              value={benefit.club?.name}
                              icon={MapPin}
                            />

                            <Detail
                              label="Club city"
                              value={benefit.club?.city}
                            />

                            <Detail
                              label="Event"
                              value={benefit.event?.name}
                            />

                            <Detail
                              label="Attendance"
                              value={benefit.attendanceId ? "Linked" : "Not linked"}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* TOTAL */}

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#b9d63b]/20 bg-[#b9d63b]/5 p-4">
                  <p className="text-xs text-white/40">
                    Benefits given
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#b9d63b]">
                    {givenCount(selectedMember)}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                  <p className="text-xs text-white/40">
                    Benefits pending
                  </p>
                  <p className="mt-2 text-2xl font-bold text-amber-300">
                    {pendingCount(selectedMember)}
                  </p>
                </div>
              </div>

            </div>

            {/* DRAWER FOOTER */}

            <div className="border-t border-white/10 p-4">
              <button
                onClick={() => setSelectedMember(null)}
                className="w-full rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-white/70 hover:bg-white/5"
              >
                Close details
              </button>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
