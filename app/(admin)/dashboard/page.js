"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Users, CreditCard, Crown, TrendingUp, UserCheck, Building2, QrCode, Wallet,
  ArrowUpRight, ArrowDownRight, X, MapPin, CalendarDays, RotateCcw,
  ChevronLeft, ChevronRight,
} from "lucide-react";
import AreaChart from "@/components/Areachart";

const CityMap = dynamic(() => import("@/components/CityMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[380px] w-full animate-pulse rounded-2xl bg-white/[0.03]" />
  ),
});

/* ---------------- Constants & helpers ---------------- */
const RANGES = [
  { key: "7d", label: "7D" }, { key: "30d", label: "30D" }, { key: "90d", label: "90D" },
  { key: "6m", label: "6M" }, { key: "12m", label: "12M" }, { key: "ytd", label: "YTD" },
  { key: "all", label: "All" },
];
const MAP_METRICS = [
  { key: "members", label: "Members" }, { key: "paid", label: "Paid" },
  { key: "charter", label: "Charter" }, { key: "clubs", label: "Clubs" },
];
const FILTER_LABELS = {
  state: "State", city: "City", clubId: "Club", plan: "Plan",
  status: "Status", ageGroup: "Age", source: "Source",
};
const CHART_SERIES = [
  { key: "newMembers", label: "New members", color: "#b9d63b" },
  { key: "newPaid", label: "New paid", color: "#a78bfa" },
  { key: "checkIns", label: "Check-ins", color: "#38bdf8" },
  { key: "guestRegistrations", label: "Guest registrations", color: "#fb923c" },
];
const PLAN_COLORS = ["#b9d63b", "#a78bfa", "#38bdf8", "#fb923c", "#f472b6", "#facc15"];

const nf = new Intl.NumberFormat("en-IN");
const fmt = (n) => nf.format(Math.round(Number(n) || 0));
const inr = (n) => `₹${fmt(n)}`;
const lerp = (a, b, t) => Math.round(a + (b - a) * t);
function heat(t) {
  const A = [38, 46, 14], B = [185, 214, 59];
  return `rgb(${lerp(A[0], B[0], t)},${lerp(A[1], B[1], t)},${lerp(A[2], B[2], t)})`;
}
const shortDate = (v) => {
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s))
    return new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
  if (/^\d{4}-\d{2}$/.test(s))
    return new Date(`${s}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
  return s;
};
const EMPTY_FILTERS = { state: [], city: [], clubId: [], plan: [], status: [], ageGroup: [], source: [] };

// turn whatever `e.date` is into a local YYYY-MM-DD key
const dateKey = (v) => {
  if (!v) return "";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? new Date(`${v}T00:00:00`) : new Date(v);
  if (isNaN(d)) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/* ---------------- Small UI pieces ---------------- */
function Panel({ title, subtitle, action, className = "", children }) {
  return (
    <div className={`rounded-2xl border border-white/10 bg-white/[0.03] ${className}`}>
      <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[11px] text-white/30">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function Trend({ value }) {
  if (value === undefined || value === null) return null;
  const up = value >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
      up ? "bg-[#b9d63b]/10 text-[#b9d63b]" : "bg-red-500/10 text-red-400"}`}>
      <Icon size={11} />{Math.abs(value)}%
    </span>
  );
}

function Segmented({ options, value, onChange }) {
  return (
    <div className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
      {options.map((o) => (
        <button key={o.key} onClick={() => onChange(o.key)}
          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
            value === o.key ? "bg-[#b9d63b] text-black" : "text-white/50 hover:text-white"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Empty({ text }) {
  return (
    <div className="flex min-h-[120px] items-center justify-center text-center text-xs text-white/30">{text}</div>
  );
}

function Bar({ pct, selected, onClick, left, right, sub }) {
  return (
    <button onClick={onClick}
      className={`group block w-full rounded-xl border px-3 py-2 text-left transition ${
        selected ? "border-[#b9d63b]/50 bg-[#b9d63b]/5" : "border-transparent hover:border-white/10 hover:bg-white/[0.03]"}`}>
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{left}</span>
        <span className="text-white/60">{right}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/5">
        <div className="h-full rounded-full bg-[#b9d63b] transition-all duration-500"
          style={{ width: `${Math.max(pct, 2)}%` }} />
      </div>
      {sub && <p className="mt-1 text-[10.5px] text-white/30">{sub}</p>}
    </button>
  );
}

/* ---------------- Donut (memberships) ---------------- */
function Donut({ segments, total, label, size = 150, onSelect }) {
  const r = 52, c = 2 * Math.PI * r;
  const sum = segments.reduce((a, s) => a + s.value, 0) || 1;
  let acc = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 140 140" className="-rotate-90">
        <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="14" />
        {segments.map((s) => {
          const len = (s.value / sum) * c;
          const el = (
            <circle key={s.key} cx="70" cy="70" r={r} fill="none" stroke={s.color}
              strokeWidth={s.selected ? 17 : 14}
              strokeDasharray={`${Math.max(len - 2, 0)} ${c}`} strokeDashoffset={-acc}
              className="cursor-pointer transition-all" onClick={() => onSelect?.(s.key)} />
          );
          acc += len;
          return el;
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <p className="text-xl font-bold leading-none">{fmt(total)}</p>
        <p className="mt-1 text-[10px] text-white/40">{label}</p>
      </div>
    </div>
  );
}

/* ---------------- Funnel ---------------- */
function Funnel({ stages }) {
  const max = Math.max(1, stages[0]?.count ?? 1);
  const w = (n) => Math.max((n / max) * 100, 22);
  return (
    <div className="flex flex-col items-center gap-1">
      {stages.map((f, i) => {
        const top = w(f.count);
        const next = i < stages.length - 1 ? w(stages[i + 1].count) : top * 0.8;
        const inset = ((1 - next / top) / 2) * 100;
        const prev = i > 0 && stages[i - 1].count ? Math.round((f.count / stages[i - 1].count) * 100) : null;
        return (
          <div key={f.stage} className="flex w-full items-center gap-3">
            <div className="flex flex-1 justify-center">
              <div
                className="flex h-11 items-center justify-center text-sm font-bold text-black transition-all duration-500"
                style={{
                  width: `${top}%`,
                  background: `rgba(185,214,59,${1 - i * 0.2})`,
                  clipPath: `polygon(0 0, 100% 0, ${100 - inset}% 100%, ${inset}% 100%)`,
                }}>
                {fmt(f.count)}
              </div>
            </div>
            <div className="w-24 shrink-0 text-[11px] leading-tight">
              <p className="text-white/70">{f.stage}</p>
              {prev !== null && <p className="text-white/30">{prev}% of prev</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Events calendar ---------------- */
function EventCalendar({ events }) {
  const byDay = useMemo(() => {
    const m = {};
    events.forEach((e) => { const k = dateKey(e.date); if (k) (m[k] ||= []).push(e); });
    return m;
  }, [events]);
  const firstKey = Object.keys(byDay).sort()[0];
  const [cursor, setCursor] = useState(() => (firstKey ? new Date(`${firstKey}T00:00:00`) : new Date()));
  const [picked, setPicked] = useState(firstKey ?? "");
  useEffect(() => {
    if (firstKey) { setCursor(new Date(`${firstKey}T00:00:00`)); setPicked(firstKey); }
  }, [firstKey]);

  const y = cursor.getFullYear(), mo = cursor.getMonth();
  const lead = new Date(y, mo, 1).getDay();
  const days = new Date(y, mo + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const key = (d) => `${y}-${String(mo + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const shift = (n) => setCursor(new Date(y, mo + n, 1));
  const list = byDay[picked] ?? [];

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium">
          {cursor.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
        </p>
        <div className="flex gap-1">
          <button onClick={() => shift(-1)} className="rounded-md p-1 text-white/50 hover:bg-white/5 hover:text-white"><ChevronLeft size={14} /></button>
          <button onClick={() => shift(1)} className="rounded-md p-1 text-white/50 hover:bg-white/5 hover:text-white"><ChevronRight size={14} /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-y-0.5 text-center text-[10px] text-white/30">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i}>{d}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const k = key(d), has = !!byDay[k], on = picked === k;
          return (
            <button key={i} onClick={() => setPicked(k)}
              className={`relative mx-auto flex h-7 w-7 items-center justify-center rounded-lg text-xs transition ${
                on ? "bg-[#b9d63b] font-semibold text-black"
                  : has ? "bg-[#b9d63b]/10 text-[#b9d63b] hover:bg-[#b9d63b]/20"
                  : "text-white/60 hover:bg-white/5"}`}>
              {d}
              {has && !on && <i className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#b9d63b]" />}
            </button>
          );
        })}
      </div>

      <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
        {list.length === 0 ? (
          <p className="py-2 text-center text-xs text-white/30">
            {events.length ? "No event on this day" : "No upcoming published events"}
          </p>
        ) : list.map((e) => (
          <div key={e.id} className="rounded-xl border border-white/10 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{e.name}</p>
                <p className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] text-white/30">
                  <CalendarDays size={11} />{e.startTime}–{e.endTime}
                </p>
              </div>
              <span className="shrink-0 text-xs text-white/60">
                {e.registered}{e.capacity ? ` / ${e.capacity}` : ""}
              </span>
            </div>
            {e.fillPct !== null && e.fillPct !== undefined && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/5">
                <div className="h-full rounded-full bg-[#b9d63b]" style={{ width: `${Math.min(e.fillPct, 100)}%` }} />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Page ---------------- */
export default function AdminDashboardPage() {
  const [range, setRange] = useState("30d");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sortBy, setSortBy] = useState("members");
  const [metric, setMetric] = useState("members");
  const [stack, setStack] = useState("default");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const query = useMemo(() => {
    const p = new URLSearchParams({ range, sortBy, limit: "20" });
    Object.entries(filters).forEach(([k, v]) => v.length && p.set(k, v.join(",")));
    return p.toString();
  }, [range, filters, sortBy]);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    fetch(`/api/admin/dashboard?${query}`, { signal: ctrl.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok || !j.success) throw new Error(j.message || "Failed to load");
        setData(j);
        setError("");
      })
      .catch((e) => e.name !== "AbortError" && setError(e.message))
      .finally(() => !ctrl.signal.aborted && setLoading(false));
    return () => ctrl.abort();
  }, [query]);

  const toggle = (key, value) =>
    setFilters((f) => {
      const next = { ...f, [key]: f[key][0] === value ? [] : [value] };
      if (key === "state") { next.city = []; next.clubId = []; }
      if (key === "city") next.clubId = [];
      return next;
    });
  const clearOne = (key) => setFilters((f) => ({ ...f, [key]: [] }));
  const resetAll = () => setFilters(EMPTY_FILTERS);

  const activeChips = Object.entries(filters)
    .filter(([, v]) => v.length)
    .map(([k, v]) => {
      let label = v[0];
      if (k === "clubId")
        label = data?.filterOptions?.clubs?.find((c) => c.value === v[0])?.label ?? v[0];
      return { key: k, label: `${FILTER_LABELS[k]}: ${label}` };
    });

  /* map */
  const allCities = data?.map?.cities ?? [];
  const metricOf = useCallback(
    (c) => metric === "clubs" ? c.clubs : metric === "paid" ? c.paid : metric === "charter" ? c.charter : c.members,
    [metric]
  );
  const maxMetric = Math.max(1, ...allCities.map(metricOf));
  const selectedCity = filters.city[0];
  const onCitySelect = useCallback((city, state) => {
    setFilters((f) =>
      f.city[0] === city
        ? { ...f, city: [], clubId: [] }
        : { ...f, state: state ? [state] : f.state, city: [city], clubId: [] }
    );
  }, []);
  const sortedCities = useMemo(
    () => [...allCities].sort((a, b) => metricOf(b) - metricOf(a)),
    [allCities, metricOf]
  );

  /* KPIs */
  const k = data?.kpis;
  const cards = k && [
    { title: "Total Members", value: fmt(k.totalMembers.value), sub: `+${fmt(k.totalMembers.newInPeriod.value)} this period`, trend: k.totalMembers.newInPeriod.changePct, icon: Users },
    { title: "Paid Members", value: fmt(k.paidMembers.value), sub: `+${fmt(k.paidMembers.newInPeriod.value)} this period`, trend: k.paidMembers.newInPeriod.changePct, icon: CreditCard },
    { title: "Charter Members", value: fmt(k.charterMembers.value), sub: `${k.charterMembers.shareOfPaidPct}% of paid members`, icon: Crown },
    { title: "Conversion Rate", value: `${k.conversionRatePct.value}%`, sub: `${fmt(k.freeMembers.value)} free members`, icon: TrendingUp },
    { title: "Coaches", value: fmt(k.totalCoaches.value), sub: `${fmt(k.superCoaches.value)} super · ${fmt(k.regularCoaches.value)} regular`, icon: UserCheck },
    { title: "Clubs", value: fmt(k.clubs.value), sub: `${k.clubs.active} active · ${k.clubs.inactive} inactive · ${k.cities.value} cities`, icon: Building2 },
    { title: "Check-ins", value: fmt(k.checkIns.value), sub: `${fmt(k.uniqueAttendees.value)} unique attendees`, trend: k.checkIns.changePct, icon: QrCode },
    { title: "Revenue", value: inr(k.revenue.value), sub: "Collected this period", trend: k.revenue.changePct, icon: Wallet },
  ];

  const timeline = data?.timeline ?? [];
  const ageGroups = (data?.ageGroups?.groups ?? []).filter((g) => g.group !== "Unknown" || g.total > 0);
  const ageMax = Math.max(1, ...ageGroups.map((g) => g.total));
  const paidVsFree = data?.membership?.paidVsFree ?? [];
  const byPlan = data?.membership?.byPlan ?? [];
  const planSegments = byPlan.map((p, i) => ({
    key: p.plan, value: p.count, selected: p.selected, color: PLAN_COLORS[i % PLAN_COLORS.length],
  }));
  const funnel = data?.guests?.funnel ?? [];

  return (
    <div className="space-y-5 font-sans">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-[#b9d63b]">Overview</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-white/40">
            Monitor your Purple community, clubs and membership activity across India.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented options={RANGES} value={range} onChange={setRange} />
          {loading && <span className="text-xs text-white/30">Updating…</span>}
        </div>
      </div>

      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {activeChips.map((c) => (
            <button key={c.key} onClick={() => clearOne(c.key)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#b9d63b]/30 bg-[#b9d63b]/10 px-3 py-1 text-xs text-[#b9d63b] hover:bg-[#b9d63b]/20">
              {c.label}<X size={12} />
            </button>
          ))}
          <button onClick={resetAll} className="inline-flex items-center gap-1 text-xs text-white/40 hover:text-white">
            <RotateCcw size={12} /> Reset all
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(cards ?? Array.from({ length: 8 })).map((c, i) => {
          if (!c)
            return <div key={i} className="h-[72px] animate-pulse rounded-xl border border-white/10 bg-white/[0.03]" />;
          const Icon = c.icon;
          return (
            <div key={c.title}
              className={`flex items-center gap-3 rounded-xl border border-white/10 border-l-2 border-l-[#b9d63b] bg-white/[0.03] px-3.5 py-2.5 transition hover:border-white/20 hover:border-l-[#b9d63b] ${loading ? "opacity-70" : ""}`}>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#b9d63b]/10 text-[#b9d63b]">
                <Icon size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[11px] text-white/40">{c.title}</p>
                  <Trend value={c.trend} />
                </div>
                <h2 className="text-xl font-bold leading-tight">{c.value}</h2>
                <p className="truncate text-[10.5px] text-white/30" title={c.sub}>{c.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Row 1: Growth chart + Map */}
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel
          title="Growth & activity"
          subtitle={data ? `Per ${data.range.granularity} · drag the slider to zoom · click legend to hide` : "Loading…"}
          action={
            <Segmented
              options={[{ key: "default", label: "Overlay" }, { key: "stacked", label: "Stacked" }]}
              value={stack} onChange={setStack} />
          }>
          <AreaChart data={timeline} series={CHART_SERIES} xKey="period"
            stacked={stack === "stacked"} loading={!data} formatX={shortDate} height={340} />
        </Panel>

        <Panel
          title="Community across India"
          subtitle="Each pin is a city · click a pin to filter"
          action={<Segmented options={MAP_METRICS} value={metric} onChange={setMetric} />}>
          <CityMap cities={allCities} metricOf={metricOf} selectedCity={selectedCity}
            onSelect={onCitySelect} height={340} />
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] text-white/40">
              <span>Low</span>
              <div className="h-1.5 flex-1 rounded-full"
                style={{ background: `linear-gradient(90deg, ${heat(0.35)}, ${heat(1)})` }} />
              <span>High</span>
              <span className="ml-3 hidden sm:inline">· bigger pin = more</span>
            </div>
            <p className="text-[11px] text-white/30">
              {fmt(data?.map?.unassignedMembers ?? 0)} members not linked to a club yet
            </p>
            {data?.map?.citiesMissingGeo?.length > 0 && (
              <p className="text-[11px] text-amber-400/70">
                Missing map data for: {data.map.citiesMissingGeo.join(", ")}
              </p>
            )}
          </div>
        </Panel>
      </div>

      {/* Row 2: Age / Memberships / Funnel */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Age groups"
          subtitle={data?.ageGroups?.summary?.averageAge
            ? `Average age ${data.ageGroups.summary.averageAge} · click a bar to filter`
            : "Click a bar to filter"}>
          {data && !data.ageGroups.summary.dataAvailable ? (
            <Empty text="No date of birth / age stored on members yet. Add `dob` to members to unlock age analytics." />
          ) : (
            <>
              <div className="flex h-44 items-end gap-2">
                {ageGroups.map((g) => (
                  <button key={g.group} onClick={() => toggle("ageGroup", g.group)}
                    title={`${g.paid} paid · ${g.free} free · ${g.conversionPct}% conversion`}
                    className={`group flex h-full flex-1 flex-col justify-end rounded-lg border px-1 pb-1 text-center transition ${
                      g.selected ? "border-[#b9d63b]/50 bg-[#b9d63b]/5" : "border-transparent hover:bg-white/[0.04]"}`}>
                    <span className="mb-1 text-[10px] text-white/60">{fmt(g.total)}</span>
                    <div className="flex w-full flex-col justify-end overflow-hidden rounded-md"
                      style={{ height: `${Math.max((g.total / ageMax) * 78, 3)}%` }}>
                      <div className="bg-white/25 transition-all duration-500"
                        style={{ flex: g.free || 0 }} />
                      <div className="bg-[#b9d63b] transition-all duration-500"
                        style={{ flex: g.paid || 0 }} />
                    </div>
                    <span className="mt-1.5 text-[10px] text-white/40">{g.group}</span>
                  </button>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-4 text-[11px] text-white/40">
                <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#b9d63b]" /> Paid</span>
                <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-white/25" /> Free</span>
              </div>
            </>
          )}
        </Panel>

        <Panel title="Memberships" subtitle="Paid vs free, and plan mix">
          <div className="mb-3 grid grid-cols-2 gap-2">
            {paidVsFree.map((s) => (
              <button key={s.key} onClick={() => toggle("status", s.key)}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  s.selected ? "border-[#b9d63b]/50 bg-[#b9d63b]/5" : "border-white/10 hover:border-white/20"}`}>
                <p className="text-[11px] text-white/40">{s.label}</p>
                <p className="text-lg font-bold leading-tight">{fmt(s.count)}</p>
              </button>
            ))}
          </div>
          {byPlan.length === 0 ? (
            <Empty text="No paid memberships yet" />
          ) : (
            <div className="flex items-center gap-4">
              <Donut segments={planSegments} total={byPlan.reduce((a, p) => a + p.count, 0)}
                label="Paid plans" onSelect={(key) => toggle("plan", key)} />
              <div className="min-w-0 flex-1 space-y-1">
                {byPlan.map((p, i) => (
                  <button key={p.plan} onClick={() => toggle("plan", p.plan)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition hover:bg-white/5 ${
                      p.selected ? "bg-[#b9d63b]/5" : ""}`}>
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: PLAN_COLORS[i % PLAN_COLORS.length] }} />
                      <span className="truncate">{p.plan.replaceAll("_", " ")}</span>
                    </span>
                    <span className="shrink-0 text-white/50">{fmt(p.count)} · {p.sharePct}%</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Panel>

        <Panel title="Guest funnel"
          subtitle={`Invite → paid member · ${data?.guests?.inviteToPaidPct ?? 0}% convert`}>
          {funnel.length === 0 ? <Empty text="No guest data yet" /> : <Funnel stages={funnel} />}
          <div className="mt-4 border-t border-white/10 pt-3">
            <p className="mb-2 text-[11px] text-white/40">Acquisition source</p>
            <div className="flex flex-wrap gap-1.5">
              {(data?.acquisition ?? []).map((a) => (
                <button key={a.source} onClick={() => toggle("source", a.source)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                    a.selected ? "border-[#b9d63b]/50 bg-[#b9d63b]/10 text-[#b9d63b]"
                      : "border-white/10 text-white/60 hover:border-white/20"}`}>
                  {a.source.replaceAll("_", " ")} · {fmt(a.count)}
                </button>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      {/* Row 3: Top cities + Events calendar + Top coaches */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Top cities" subtitle="Ranked by selected metric · click to drill into clubs"
          action={selectedCity && (
            <button onClick={() => clearOne("city")} className="text-xs text-[#b9d63b] hover:underline">All cities</button>
          )}>
          <div className="max-h-[400px] space-y-0.5 overflow-y-auto pr-1">
            {sortedCities.length === 0 ? <Empty text="No clubs yet" /> : sortedCities.map((c) => (
              <div key={`${c.state}-${c.city}`}>
                <Bar selected={c.selected} onClick={() => onCitySelect(c.city, c.state)}
                  left={
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={13} className="text-[#b9d63b]" />{c.city}
                      <span className="text-[11px] font-normal text-white/30">{c.state}</span>
                    </span>
                  }
                  right={fmt(metricOf(c))} pct={(metricOf(c) / maxMetric) * 100}
                  sub={`${c.clubs} clubs · ${c.members} members · ${c.paid} paid · ${c.charter} charter`} />
                {c.selected && (
                  <div className="mb-2 ml-4 space-y-1 border-l border-white/10 pl-3">
                    {(c.clubList ?? []).map((cl) => (
                      <button key={cl.id} onClick={() => toggle("clubId", cl.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs hover:bg-white/5 ${
                          cl.selected ? "text-[#b9d63b]" : "text-white/60"}`}>
                        <span>{cl.name}{cl.area ? ` · ${cl.area}` : ""}</span>
                        <span>{fmt(cl.members)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Upcoming Sunday experiences" subtitle="Pick a date to see registrations vs capacity"
          action={<a href="/dashboard/events" className="text-xs font-medium text-[#b9d63b] hover:underline">Manage</a>}>
          <EventCalendar events={data?.events?.upcoming ?? []} />
        </Panel>

        <Panel title="Top coaches"
          subtitle={`${data?.coaches?.total ?? 0} coaches · ${data?.coaches?.superCoaches ?? 0} super coaches`}>
          {(data?.coaches?.top ?? []).length === 0 ? <Empty text="No coaches yet" /> : (
            <div className="max-h-[400px] space-y-2 overflow-y-auto pr-1">
              {data.coaches.top.map((c, i) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-white/10 px-3 py-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#b9d63b]/10 text-xs font-bold text-[#b9d63b]">
                      {i + 1}
                    </div>
                    <div>
                      <p className="text-sm font-medium">
                        {c.name ?? "Unnamed"}
                        {c.isSuperCoach && (
                          <span className="ml-2 rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] text-purple-300">Super</span>
                        )}
                      </p>
                      <p className="text-[11px] text-white/30">{c.club ?? "No club"}{c.city ? ` · ${c.city}` : ""}</p>
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-semibold">{fmt(c.members)} members</p>
                    <p className="text-white/30">{c.paid} paid · {c.conversionPct}%</p>
                  </div>
                </div>
              ))}
            </div>
          )}
          {data?.coaches?.clubsWithoutSuperCoach?.length > 0 && (
            <p className="mt-3 text-[11px] text-amber-400/70">
              {data.coaches.clubsWithoutSuperCoach.length} club(s) without a super coach:{" "}
              {data.coaches.clubsWithoutSuperCoach.map((c) => c.name).join(", ")}
            </p>
          )}
        </Panel>
      </div>

      {/* Club leaderboard */}
      <Panel title="Club leaderboard" subtitle="Click a row to filter by club · click a column to sort">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="text-xs text-white/40">
              <tr className="border-b border-white/10">
                <th className="pb-2 font-medium">Club</th>
                <th className="pb-2 font-medium">City</th>
                {[["members", "Members"], ["paid", "Paid"], ["charter", "Charter"], ["conversionPct", "Conv."], ["attendance", "Check-ins"]].map(([key, label]) => (
                  <th key={key} className="pb-2 font-medium">
                    <button onClick={() => setSortBy(key)} className={sortBy === key ? "text-[#b9d63b]" : "hover:text-white"}>
                      {label}{sortBy === key ? " ↓" : ""}
                    </button>
                  </th>
                ))}
                <th className="pb-2 font-medium">Super coach</th>
                <th className="pb-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {(data?.clubs?.rows ?? []).map((c) => (
                <tr key={c.id} onClick={() => toggle("clubId", c.id)}
                  className={`cursor-pointer border-b border-white/5 transition hover:bg-white/[0.03] ${c.selected ? "bg-[#b9d63b]/5" : ""}`}>
                  <td className="py-2 pr-3 font-medium">{c.name}</td>
                  <td className="py-2 pr-3 text-white/60">{c.city}</td>
                  <td className="py-2 pr-3">{fmt(c.members)}</td>
                  <td className="py-2 pr-3">{fmt(c.paid)}</td>
                  <td className="py-2 pr-3">{fmt(c.charter)}</td>
                  <td className="py-2 pr-3">{c.conversionPct}%</td>
                  <td className="py-2 pr-3">{fmt(c.attendance)}</td>
                  <td className="py-2 pr-3 text-white/60">
                    {c.superCoach ? (c.superCoach.name ?? "Assigned") : <span className="text-amber-400/70">Not assigned</span>}
                  </td>
                  <td className="py-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] ${
                      c.status === "ACTIVE" ? "bg-[#b9d63b]/10 text-[#b9d63b]" : "bg-white/5 text-white/40"}`}>
                      {c.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && data.clubs.rows.length === 0 && <Empty text="No clubs match these filters" />}
        </div>
      </Panel>
    </div>
  );
}