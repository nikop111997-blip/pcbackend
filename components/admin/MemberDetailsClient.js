"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft, CreditCard, CalendarDays, Activity, Users, UserCheck, Clock3,
  CheckCircle2, ChevronLeft, ChevronRight, UserPlus, TrendingUp,
} from "lucide-react";

const panel = "rounded-2xl border border-white/10 bg-white/[0.03]";
const lime = "text-[#b9d63b]";

/* ---------------- helpers (unchanged logic) ---------------- */
const dateText = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v)
    : d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
const shortDate = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v)
    : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
const idText = (v) => (typeof v === "string" ? v : v?.toString?.() || "—");
const getAttendanceType = (i) => String(i?.type || "MEMBER").toUpperCase();
const isPresent = (i) => String(i?.status || "PRESENT").toUpperCase() === "PRESENT";
const getAttendanceDate = (item) => {
  if (item?.eventDateKey) return String(item.eventDateKey).slice(0, 10);
  const v = item?.checkedInAt || item?.createdAt;
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};

/* ---------------- small UI pieces ---------------- */
function Stat({ icon: Icon, label, value, subtitle }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-white/10 border-l-2  bg-white/[0.03] px-3.5 py-2.5 transition hover:border-white/20 hover:border-l-[#b9d63b]">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#b9d63b]/10">
        <Icon size={17} className={lime} />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[11px] text-white/40">{label}</p>
        <p className="truncate text-xl font-bold leading-tight text-white">{value ?? 0}</p>
        {subtitle && <p className="truncate text-[10.5px] text-white/30">{subtitle}</p>}
      </div>
    </div>
  );
}

function Section({ icon: Icon, title, subtitle, action, className = "", children }) {
  return (
    <section className={`${panel} ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-[#b9d63b]/10 p-2"><Icon size={15} className={lime} /></span>
          <div>
            <h2 className="text-sm font-semibold text-white">{title}</h2>
            {subtitle && <p className="text-[11px] text-white/35">{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Empty({ children = "No records found." }) {
  return (
    <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-white/40">{children}</p>
  );
}

function Info({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-3 text-xs">
      <span className="shrink-0 text-white/40">{label}</span>
      <span className="max-w-[65%] break-words text-right text-white/85">{value || "—"}</span>
    </div>
  );
}

function Mini({ label, value }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/10 px-3 py-2">
      <p className="text-[11px] text-white/40">{label}</p>
      <p className="mt-0.5 break-words text-sm font-semibold text-white">{value ?? "—"}</p>
    </div>
  );
}

function StatusPill({ status }) {
  const value = String(status || "INVITED").toUpperCase();
  const classes = {
    INVITED: "bg-blue-500/10 text-blue-300",
    REGISTERED: "bg-violet-500/10 text-violet-300",
    ATTENDED: "bg-[#b9d63b]/10 text-[#b9d63b]",
    CONVERTED: "bg-emerald-500/10 text-emerald-300",
    CANCELLED: "bg-red-500/10 text-red-300",
  };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${classes[value] || "bg-white/10 text-white/60"}`}>
      {value.replaceAll("_", " ")}
    </span>
  );
}

const TypePill = ({ type }) => (
  <span className={`rounded-full px-2 py-0.5 text-[11px] ${
    type === "GUEST" ? "bg-sky-400/10 text-sky-300" : "bg-[#b9d63b]/10 text-[#b9d63b]"}`}>
    {type}
  </span>
);

/* ---------------- Funnel (guest invitations) ---------------- */
function Funnel({ stages }) {
  const max = Math.max(1, stages[0]?.count ?? 1);
  const w = (n) => Math.max((n / max) * 100, 24);
  return (
    <div className="flex flex-col gap-1">
      {stages.map((f, i) => {
        const top = w(f.count);
        const next = i < stages.length - 1 ? w(stages[i + 1].count) : top * 0.8;
        const inset = ((1 - next / top) / 2) * 100;
        const prev = i > 0 && stages[i - 1].count ? Math.round((f.count / stages[i - 1].count) * 100) : null;
        return (
          <div key={f.stage} className="flex items-center gap-3">
            <div className="flex flex-1 justify-center">
              <div className="flex h-9 items-center justify-center text-sm font-bold text-black"
                style={{
                  width: `${top}%`,
                  background: `rgba(185,214,59,${1 - i * 0.2})`,
                  clipPath: `polygon(0 0,100% 0,${100 - inset}% 100%,${inset}% 100%)`,
                }}>
                {f.count}
              </div>
            </div>
            <div className="w-20 shrink-0 text-[11px] leading-tight">
              <p className="text-white/70">{f.stage}</p>
              {prev !== null && <p className="text-white/30">{prev}% of prev</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Attendance calendar (compact) ---------------- */
function AttendanceCalendar({ attendance }) {
  const [month, setMonth] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(null);
  const monthLabel = month.toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  const cal = useMemo(() => {
    const year = month.getFullYear(), monthIndex = month.getMonth();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const offset = (new Date(year, monthIndex, 1).getDay() + 6) % 7; // Monday-first
    const days = [...Array(offset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
    const recordsByDate = {};
    for (const item of attendance) {
      if (!isPresent(item)) continue;
      const k = getAttendanceDate(item);
      if (!k) continue;
      const [ry, rm] = k.split("-").map(Number);
      if (ry !== year || rm !== monthIndex + 1) continue;
      (recordsByDate[k] ||= []).push(item);
    }
    return { days, recordsByDate, year, monthIndex };
  }, [attendance, month]);

  const selectedRecords = selectedDate ? cal.recordsByDate[selectedDate] || [] : [];
  const change = (dir) => {
    setMonth((c) => new Date(c.getFullYear(), c.getMonth() + dir, 1));
    setSelectedDate(null);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => change(-1)} aria-label="Previous month"
          className="rounded-lg border border-white/10 p-1.5 text-white/70 hover:bg-white/5"><ChevronLeft size={15} /></button>
        <h3 className="text-sm font-semibold text-white">{monthLabel}</h3>
        <button type="button" onClick={() => change(1)} aria-label="Next month"
          className="rounded-lg border border-white/10 p-1.5 text-white/70 hover:bg-white/5"><ChevronRight size={15} /></button>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <div key={i} className="py-1 text-center text-[10px] font-semibold text-white/35">{d}</div>
        ))}
        {cal.days.map((day, i) => {
          if (!day) return <div key={`e-${i}`} />;
          const key = [cal.year, String(cal.monthIndex + 1).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
          const records = cal.recordsByDate[key] || [];
          const has = records.length > 0;
          const hasGuest = records.some((r) => getAttendanceType(r) === "GUEST");
          const hasMember = records.some((r) => getAttendanceType(r) === "MEMBER");
          const sel = selectedDate === key;
          return (
            <button key={key} type="button"
              onClick={() => setSelectedDate((c) => (c === key ? null : key))}
              className={`relative flex h-9 flex-col items-center justify-center rounded-lg border text-xs transition ${
                sel ? "border-[#b9d63b] bg-[#b9d63b]/15 text-[#b9d63b]"
                  : has ? "border-[#b9d63b]/30 bg-[#b9d63b]/[0.07] text-white hover:bg-[#b9d63b]/15"
                  : "border-white/5 bg-white/[0.02] text-white/45 hover:bg-white/[0.06]"}`}>
              <span>{day}</span>
              {has && (
                <span className="absolute bottom-0.5 flex gap-0.5">
                  {hasMember && <i className="h-1 w-1 rounded-full bg-[#b9d63b]" />}
                  {hasGuest && <i className="h-1 w-1 rounded-full bg-sky-400" />}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex gap-4 text-[11px] text-white/50">
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#b9d63b]" />Member</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-sky-400" />Guest</span>
      </div>

      {selectedDate && (
        <div className="mt-3 rounded-xl border border-white/10 bg-black/10 p-3">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-white">{shortDate(`${selectedDate}T12:00:00`)}</h4>
            <span className="text-[11px] text-white/40">{selectedRecords.length} check-in(s)</span>
          </div>
          {selectedRecords.length === 0 ? (
            <p className="text-xs text-white/40">No attendance on this date.</p>
          ) : (
            <div className="space-y-1.5">
              {selectedRecords.map((item, idx) => (
                <div key={item._id || `${selectedDate}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/5 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-white">
                      {item.guest?.name || item.event?.name || item.eventName || "Purple Club Event"}
                    </p>
                    <p className="text-[11px] text-white/40">{dateText(item.checkedInAt || item.createdAt)}</p>
                  </div>
                  <TypePill type={getAttendanceType(item)} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- Monthly chart (compact) ---------------- */
function MonthlyAttendanceChart({ attendance }) {
  const chartData = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      const y = date.getFullYear(), m = date.getMonth();
      const rows = attendance.filter((item) => {
        if (!isPresent(item)) return false;
        const k = getAttendanceDate(item);
        if (!k) return false;
        const [ry, rm] = k.split("-").map(Number);
        return ry === y && rm === m + 1;
      });
      return {
        label: date.toLocaleDateString("en-IN", { month: "short" }),
        total: rows.length,
        members: rows.filter((r) => getAttendanceType(r) === "MEMBER").length,
        guests: rows.filter((r) => getAttendanceType(r) === "GUEST").length,
      };
    });
  }, [attendance]);
  const max = Math.max(1, ...chartData.map((c) => c.total));

  return (
    <div>
      <div className="grid h-40 grid-cols-6 items-end gap-3">
        {chartData.map((c) => (
          <div key={c.label} className="flex h-full min-w-0 flex-col items-center justify-end gap-1.5">
            <span className="text-[11px] text-white/60">{c.total}</span>
            <div className="flex h-28 w-full max-w-10 items-end overflow-hidden rounded-t-lg bg-white/[0.04]">
              <div className="flex w-full flex-col justify-end"
                style={{ height: `${Math.max(c.total ? 4 : 0, (c.total / max) * 100)}%` }}>
                {c.guests > 0 && <div className="w-full bg-sky-400" style={{ height: `${(c.guests / c.total) * 100}%`, minHeight: 3 }} />}
                {c.members > 0 && <div className="w-full bg-[#b9d63b]" style={{ height: `${(c.members / c.total) * 100}%`, minHeight: 3 }} />}
              </div>
            </div>
            <span className="text-[11px] text-white/40">{c.label}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-white/35">Attendance recorded during the last six calendar months.</p>
    </div>
  );
}

/* ---------------- Page ---------------- */
export default function MemberDetailsClient({ data }) {
  const {
    member, membership, membershipHistory = [], coaches = [], assignedCoach,
    attendance = [], guestInvites = [], referrals = [], stats = {}, referrer,
  } = data;

  const [coachId, setCoachId] = useState(assignedCoach?._id || member.assignedCoachId || "");
  const [savingCoach, setSavingCoach] = useState(false);
  const [coachMessage, setCoachMessage] = useState("");
  const [coachError, setCoachError] = useState("");

  async function saveCoach() {
    setSavingCoach(true);
    setCoachMessage("");
    setCoachError("");
    try {
      const response = await fetch(`/api/admin/members/${member._id}/coach`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ coachId: coachId || null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not update coach.");
      setCoachMessage(result.message || "Coach assignment saved.");
      window.location.reload();
    } catch (error) {
      setCoachError(error.message || "Could not update coach.");
    } finally {
      setSavingCoach(false);
    }
  }

  const presentAttendance = attendance.filter(isPresent);
  const memberAttendance = presentAttendance.filter((i) => getAttendanceType(i) === "MEMBER");
  const guestAttendance = presentAttendance.filter((i) => getAttendanceType(i) === "GUEST");
  const currentPlan = membership?.plan || membership?.planName || membership?.membershipType || "Membership";
  const assignedCoachName = assignedCoach?.name || "No coach assigned";
  const memberName = member.name || member.fullName || "Unnamed Member";

  const counts = useMemo(() => {
    const c = { INVITED: 0, REGISTERED: 0, ATTENDED: 0, CONVERTED: 0, CANCELLED: 0 };
    for (const inv of guestInvites) {
      const s = String(inv.status || "INVITED").toUpperCase();
      if (s in c) c[s] += 1;
    }
    return c;
  }, [guestInvites]);

  const registered = counts.REGISTERED + counts.ATTENDED + counts.CONVERTED;
  const funnel = [
    { stage: "Invited", count: guestInvites.length },
    { stage: "Registered", count: registered },
    { stage: "Attended", count: counts.ATTENDED + counts.CONVERTED },
    { stage: "Converted", count: counts.CONVERTED },
  ];

  const th = "pb-2 pr-4 font-medium";

  return (
    <main className="space-y-4 font-sans text-white">
      {/* Header */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/users" aria-label="Back to users"
            className="rounded-xl border border-white/10 p-2 text-white/60 hover:bg-white/5">
            <ArrowLeft size={17} />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{memberName}</h1>
            <p className="text-xs text-white/40">Member profile, attendance, invitations and membership</p>
          </div>
        </div>
        <span className={`w-fit shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
          member.isActive === false ? "bg-red-500/10 text-red-400" : "bg-[#b9d63b]/10 text-[#b9d63b]"}`}>
          {member.isActive === false ? "Inactive member" : "Active member"}
        </span>
      </header>

      {/* Profile + stats */}
      <div className="grid gap-4 xl:grid-cols-4">
        <section className={`${panel} p-4`}>
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#b9d63b]/10 text-xl font-bold text-[#b9d63b]">
              {memberName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold">{memberName}</h2>
              <p className="truncate text-xs text-white/45">{member.email || "—"}</p>
              <p className="text-xs text-white/45">{member.mobile || member.phone || "—"}</p>
            </div>
          </div>

          <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
            <Info label="Role" value={member.role || member.profile?.role || member.profile || "USER"} />
            <Info label="City" value={member.profile?.city || member.city} />
            <Info label="Joined" value={shortDate(member.createdAt)} />
            <Info label="Member ID" value={member._id} />
          </div>

          <div className="mt-3 rounded-xl border border-white/10 bg-black/10 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <UserPlus size={14} className={lime} />
              <p className="text-xs font-semibold">Invited by</p>
            </div>
            {referrer ? (
              <div className="mt-1.5 text-xs">
                <p className="font-medium text-white">{referrer.name}</p>
                {referrer.mobile && <p className="text-white/45">{referrer.mobile}</p>}
                {referrer.email && <p className="break-all text-white/45">{referrer.email}</p>}
              </div>
            ) : (
              <p className="mt-1 text-xs text-white/40">No referrer recorded</p>
            )}
          </div>
        </section>

   
        <Section icon={CalendarDays} title="Attendance calendar" subtitle="Click a highlighted date to view check-ins">
          <AttendanceCalendar attendance={attendance} />
        </Section>
        <Section icon={Activity} title="Attendance overview" subtitle="Monthly check-ins for members and guests">
          {presentAttendance.length === 0 ? (
            <Empty>No attendance records found.</Empty>
          ) : (
            <MonthlyAttendanceChart attendance={presentAttendance} />
          )}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Mini label="Member attendance" value={<span className={`text-lg ${lime}`}>{memberAttendance.length}</span>} />
            <Mini label="Guest attendance" value={<span className="text-lg text-sky-300">{guestAttendance.length}</span>} />
          </div>
        </Section>
        <div className="flex flex-col gap-2">
        <Section icon={Users} title="Guest funnel" subtitle={`Invite → converted${counts.CANCELLED ? ` · ${counts.CANCELLED} cancelled` : ""}`}>
          {guestInvites.length === 0 ? <Empty>No guest invitations yet.</Empty> : <Funnel stages={funnel} />}
        </Section>
        <Section icon={TrendingUp} title="Referral history" subtitle="Referrals and conversions">
          {referrals.length === 0 ? (
            <Empty>No referral records found.</Empty>
          ) : (
            <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
              {referrals.map((item, index) => (
                <div key={item._id || index} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {item.referredName || item.guestName || item.name || idText(item.referredUserId || item.referredMemberId)}
                    </p>
                    <p className="text-[11px] text-white/35">{shortDate(item.createdAt)}</p>
                  </div>
                  <StatusPill status={item.status} />
                </div>
              ))}
            </div>
          )}
        </Section>
        </div>
      </div>

      {/* Calendar + chart */}
      <div className="grid gap-4 xl:grid-cols-2">
            <div className="grid grid-cols-2 content-start gap-2">
          <Stat icon={CreditCard} label="Current membership" value={membership ? currentPlan : "None"} />
          <Stat icon={Activity} label="Total check-ins" value={presentAttendance.length} subtitle="Member + guest" />
          <Stat icon={UserCheck} label="Member check-ins" value={memberAttendance.length} />
          <Stat icon={Users} label="Guest check-ins" value={guestAttendance.length} />
          <Stat icon={UserPlus} label="Guest invitations" value={guestInvites.length} />
          <Stat icon={TrendingUp} label="Successful referrals" value={stats.referralCount ?? 0} />
          <Stat icon={CheckCircle2} label="Guests registered" value={registered} />
          <Stat icon={CalendarDays} label="Membership records" value={stats.membershipCount ?? membershipHistory.length} />
        </div>
<Section className="" icon={Users} title="Guest invitations" subtitle="Track guests from invitation to conversion">
          {guestInvites.length === 0 ? (
            <Empty>No guest invitation records found.</Empty>
          ) : (
            <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
              {guestInvites.map((invite, index) => (
                <div key={invite._id || index} className="rounded-xl border border-white/10 bg-black/10 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">
                        {invite.guestName || invite.name || invite.email || invite.guestMobile || invite.mobile || "Guest invitation"}
                      </p>
                      <p className="truncate text-[11px] text-white/40">
                        {invite.guestMobile || invite.mobile || invite.phone || invite.guestEmail || invite.email || "No contact details"}
                      </p>
                    </div>
                    <StatusPill status={invite.status} />
                  </div>
                  <div className="mt-2 grid gap-1 border-t border-white/5 pt-2 text-[11px] text-white/45 sm:grid-cols-3">
                    <p><span className="text-white/25">Invited: </span>{shortDate(invite.createdAt)}</p>
                    <p><span className="text-white/25">Registered: </span>{shortDate(invite.registeredAt)}</p>
                    <p><span className="text-white/25">Attended: </span>{shortDate(invite.attendedAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>
        
      </div>

      {/* Coach + membership */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Section icon={UserCheck} title="Assign a coach" subtitle="Coach responsible for this member">
          <div className="space-y-2.5">
            <select value={coachId} onChange={(e) => setCoachId(e.target.value)}
              className="min-h-10 w-full rounded-xl border border-white/10 bg-[#17111f] px-3 text-sm text-white outline-none focus:border-[#b9d63b]/60">
              <option value="">No coach assigned</option>
              {coaches.map((coach) => (
                <option key={coach._id} value={coach._id}>
                  {coach.name} — {coach.role}{coach.mobile ? ` (${coach.mobile})` : ""}
                </option>
              ))}
            </select>
            <button type="button" onClick={saveCoach} disabled={savingCoach}
              className="w-full rounded-xl bg-[#b9d63b] px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-[#c8e64a] disabled:opacity-50">
              {savingCoach ? "Saving..." : "Save assignment"}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-white/45">
            <span>Current coach:</span>
            <span className="font-medium text-white">{assignedCoachName}</span>
            {assignedCoach?.role && <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px]">{assignedCoach.role}</span>}
          </div>
          {coachMessage && <p className="mt-2 text-xs text-[#b9d63b]">{coachMessage}</p>}
          {coachError && <p className="mt-2 text-xs text-red-400">{coachError}</p>}
        </Section>

        <Section className="xl:col-span-2" icon={CreditCard} title="Membership details" subtitle="Latest active membership or latest record">
          {!membership ? (
            <Empty>No membership record found.</Empty>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <Mini label="Plan" value={currentPlan} />
                <Mini label="Status" value={membership.status || "—"} />
                <Mini label="Started" value={shortDate(membership.startDate || membership.createdAt)} />
                <Mini label="Expires" value={shortDate(membership.endDate)} />
                <Mini label="Amount" value={membership.amount != null ? `₹${membership.amount}` : membership.price != null ? `₹${membership.price}` : "—"} />
                <Mini label="Community event access" value={membership.isCommunityEventVolAccess ? "Included" : "Not included"} />
                <Mini label="Body assessment" value={membership.bodyAssessment?.completed ? "Completed" : "Pending"} />
                <Mini label="T-shirt" value={membership.purpleKit?.tshirt ? "Given" : "Pending"} />
              </div>

              {membershipHistory.length > 0 && (
                <div className="mt-4 overflow-x-auto">
                  <h3 className="mb-2 text-xs font-semibold text-white/60">Membership history</h3>
                  <table className="w-full min-w-[460px] text-left text-xs">
                    <thead className="text-white/35">
                      <tr><th className={th}>Plan</th><th className={th}>Status</th><th className={th}>Start</th><th className="pb-2 font-medium">End</th></tr>
                    </thead>
                    <tbody>
                      {membershipHistory.map((item) => (
                        <tr key={item._id} className="border-t border-white/10">
                          <td className="py-2 pr-4">{item.plan || item.planName || item.membershipType || "Membership"}</td>
                          <td className="py-2 pr-4">{item.status || "—"}</td>
                          <td className="py-2 pr-4">{shortDate(item.startDate || item.createdAt)}</td>
                          <td className="py-2">{shortDate(item.endDate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </Section>
      </div>

 

      <div className="grid gap-4 xl:grid-cols-3">
        <Section className="xl:col-span-3" icon={Clock3} title="Attendance history" subtitle="Member and guest check-ins">
          {attendance.length === 0 ? (
            <Empty>No attendance records found.</Empty>
          ) : (
            <div className="max-h-[360px] overflow-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="sticky top-0 bg-[#17111f] text-white/35">
                  <tr>
                    <th className={th}>Type</th><th className={th}>Attendee / event</th>
                    <th className={th}>Date</th><th className={th}>Status</th><th className="pb-2 font-medium">Checked in</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.map((item, index) => (
                    <tr key={item._id || index} className="border-t border-white/10">
                      <td className="py-2 pr-4"><TypePill type={getAttendanceType(item)} /></td>
                      <td className="py-2 pr-4">
                        <p className="font-medium text-white">
                          {item.guest?.name || item.event?.name || item.eventName || idText(item.eventId)}
                        </p>
                        {item.guest?.mobile && <p className="text-[11px] text-white/40">{item.guest.mobile}</p>}
                        {item.event?.name && item.guest?.name && <p className="text-[11px] text-white/40">{item.event.name}</p>}
                      </td>
                      <td className="py-2 pr-4">{item.eventDateKey || shortDate(item.checkedInAt || item.createdAt)}</td>
                      <td className="py-2 pr-4">
                        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-white/70">{item.status || "PRESENT"}</span>
                      </td>
                      <td className="py-2">{dateText(item.checkedInAt || item.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        
      </div>
    </main>
  );
}