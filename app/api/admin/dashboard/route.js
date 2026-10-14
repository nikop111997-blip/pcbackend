import { NextResponse } from "next/server";
import { getDB } from "@/lib/db";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 30_000;
const MEMBERSHIPS_COLLECTION = "memberships";
const PAID_STATUSES = ["ACTIVE"];
const CHARTER_PLAN = "CHARTER_MEMBERSHIP";

const COACH_ROLES = [
  "COACH",
  "SUPERCOACH",
  "SUPER_COACH",
  "CHARTER_COACH",
];

const DAY = 86_400_000;
const IST_MS = 330 * 60_000;
const cache = new Map();

const str = (value) =>
  value == null ? null : String(value);
const normalizeRole = (value) =>
  String(value ?? "USER")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

const normalizePlan = (value) =>
  String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

const normalizeMobile = (value) =>
  String(value ?? "").replace(/\D/g, "").slice(-10);

const normalizeId = (value) =>
  value == null ? "" : String(value);

const ist = (date) =>
  new Date(new Date(date).getTime() + IST_MS);

const dayKey = (date) =>
  ist(date).toISOString().slice(0, 10);

const monthKey = (date) =>
  dayKey(date).slice(0, 7);

const weekKey = (date) => {
  const value = ist(date);
  value.setUTCDate(
    value.getUTCDate() - ((value.getUTCDay() + 6) % 7)
  );
  return value.toISOString().slice(0, 10);
};

const istStartOfDay = (date) =>
  new Date(`${date}T00:00:00+05:30`);

const pct = (a, b) =>
  b > 0 ? Math.round((a / b) * 1000) / 10 : 0;

const changePct = (current, previous) =>
  previous === 0
    ? current > 0
      ? 100
      : 0
    : Math.round(((current - previous) / previous) * 1000) / 10;

const kpi = (value, previous) => ({
  value,
  previous,
  changePct: changePct(value, previous),
});

const isAdmin = (session) =>
  session?.user?.role === "ADMIN";

const csv = (params, key) =>
  (params.get(key) || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

function countBy(items, keyFn) {
  const result = new Map();

  for (const item of items) {
    const key = keyFn(item);
    result.set(key, (result.get(key) || 0) + 1);
  }

  return result;
}

const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
  "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan",
  "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal", "Delhi",
  "Jammu and Kashmir", "Ladakh", "Chandigarh", "Puducherry",
];

const CITY_GEO = {
  kota: ["Rajasthan", 25.2138, 75.8648],
  jaipur: ["Rajasthan", 26.9124, 75.7873],
  jodhpur: ["Rajasthan", 26.2389, 73.0243],
  udaipur: ["Rajasthan", 24.5854, 73.7125],
  ajmer: ["Rajasthan", 26.4499, 74.6399],
  bikaner: ["Rajasthan", 28.0229, 73.3119],
  alwar: ["Rajasthan", 27.553, 76.6346],
  delhi: ["Delhi", 28.6139, 77.209],
  "new delhi": ["Delhi", 28.6139, 77.209],
  gurgaon: ["Haryana", 28.4595, 77.0266],
  gurugram: ["Haryana", 28.4595, 77.0266],
  faridabad: ["Haryana", 28.4089, 77.3178],
  noida: ["Uttar Pradesh", 28.5355, 77.391],
  lucknow: ["Uttar Pradesh", 26.8467, 80.9462],
  kanpur: ["Uttar Pradesh", 26.4499, 80.3319],
  agra: ["Uttar Pradesh", 27.1767, 78.008],
  varanasi: ["Uttar Pradesh", 25.3176, 82.9739],
  mumbai: ["Maharashtra", 19.076, 72.8777],
  pune: ["Maharashtra", 18.5204, 73.8567],
  nagpur: ["Maharashtra", 21.1458, 79.0882],
  nashik: ["Maharashtra", 19.9975, 73.7898],
  ahmedabad: ["Gujarat", 23.0225, 72.5714],
  surat: ["Gujarat", 21.1702, 72.8311],
  vadodara: ["Gujarat", 22.3072, 73.1812],
  rajkot: ["Gujarat", 22.3039, 70.8022],
  indore: ["Madhya Pradesh", 22.7196, 75.8577],
  bhopal: ["Madhya Pradesh", 23.2599, 77.4126],
  gwalior: ["Madhya Pradesh", 26.2183, 78.1828],
  bengaluru: ["Karnataka", 12.9716, 77.5946],
  bangalore: ["Karnataka", 12.9716, 77.5946],
  mysuru: ["Karnataka", 12.2958, 76.6394],
  hyderabad: ["Telangana", 17.385, 78.4867],
  chennai: ["Tamil Nadu", 13.0827, 80.2707],
  coimbatore: ["Tamil Nadu", 11.0168, 76.9558],
  madurai: ["Tamil Nadu", 9.9252, 78.1198],
  kochi: ["Kerala", 9.9312, 76.2673],
  thiruvananthapuram: ["Kerala", 8.5241, 76.9366],
  kolkata: ["West Bengal", 22.5726, 88.3639],
  patna: ["Bihar", 25.5941, 85.1376],
  ranchi: ["Jharkhand", 23.3441, 85.3097],
  bhubaneswar: ["Odisha", 20.2961, 85.8245],
  raipur: ["Chhattisgarh", 21.2514, 81.6296],
  chandigarh: ["Chandigarh", 30.7333, 76.7794],
  ludhiana: ["Punjab", 30.901, 75.8573],
  amritsar: ["Punjab", 31.634, 74.8723],
  dehradun: ["Uttarakhand", 30.3165, 78.0322],
  guwahati: ["Assam", 26.1445, 91.7362],
  visakhapatnam: ["Andhra Pradesh", 17.6868, 83.2185],
  vijayawada: ["Andhra Pradesh", 16.5062, 80.648],
  goa: ["Goa", 15.2993, 74.124],
};

const AGE_GROUPS = [
  { key: "Under 18", min: 0, max: 17 },
  { key: "18-24", min: 18, max: 24 },
  { key: "25-34", min: 25, max: 34 },
  { key: "35-44", min: 35, max: 44 },
  { key: "45-54", min: 45, max: 54 },
  { key: "55+", min: 55, max: 200 },
];

function ageOf(member, now) {
  const raw = member.dob ?? member.dateOfBirth ?? member.birthDate;

  if (raw) {
    const date = new Date(raw);

    if (!Number.isNaN(date.getTime())) {
      let age = now.getFullYear() - date.getFullYear();
      const monthDiff = now.getMonth() - date.getMonth();

      if (
        monthDiff < 0 ||
        (monthDiff === 0 && now.getDate() < date.getDate())
      ) {
        age--;
      }

      if (age >= 0 && age < 120) return age;
    }
  }

  const age = Number(member.age);

  return Number.isFinite(age) && age > 0 && age < 120
    ? age
    : null;
}

const ageGroupOf = (age) =>
  age === null
    ? "Unknown"
    : AGE_GROUPS.find(
        (group) => age >= group.min && age <= group.max
      )?.key ?? "Unknown";

function inferState(location = "") {
  const value = String(location).toLowerCase();

  return (
    STATES.find((state) => value.includes(state.toLowerCase())) ||
    null
  );
}

function resolveClub(club) {
  const geo = CITY_GEO[
    String(club.city || "").trim().toLowerCase()
  ];

  return {
    id: str(club._id),
    name: club.name || "Unnamed Club",
    city: (club.city || "Unknown").trim(),
    area: club.area || "",
    status: String(club.status || "INACTIVE").toUpperCase(),
    state:
      club.state ||
      inferState(club.location) ||
      geo?.[0] ||
      "Unknown",
    lat: club.lat ?? club.latitude ?? geo?.[1] ?? null,
    lng: club.lng ?? club.longitude ?? geo?.[2] ?? null,
    superCoachId: str(
      club.superCoachId ?? club.superCoachMemberId
    ),
    charterAvailable: club.isCharterMembershipAvailable === true,
  };
}

function resolveRange(params, earliest) {
  const now = new Date();
  let from;
  let to = now;
  const range = params.get("range") || "30d";

  if (params.get("from")) {
    from = istStartOfDay(params.get("from"));

    if (params.get("to")) {
      to = new Date(
        `${params.get("to")}T23:59:59.999+05:30`
      );
    }
  } else {
    const days = {
      "7d": 7,
      "30d": 30,
      "90d": 90,
      "6m": 182,
      "12m": 365,
    }[range];

    if (days) {
      from = istStartOfDay(
        dayKey(new Date(now.getTime() - (days - 1) * DAY))
      );
    } else if (range === "ytd") {
      from = istStartOfDay(`${dayKey(now).slice(0, 4)}-01-01`);
    } else {
      from = istStartOfDay(earliest ? dayKey(earliest) : dayKey(now));
    }
  }

  if (
    Number.isNaN(from?.getTime()) ||
    Number.isNaN(to?.getTime()) ||
    from > to
  ) {
    from = istStartOfDay(
      dayKey(new Date(now.getTime() - 29 * DAY))
    );
    to = now;
  }

  const len = to - from;
  const spanDays = Math.ceil(len / DAY);

  const gran = ["day", "week", "month"].includes(
    params.get("granularity")
  )
    ? params.get("granularity")
    : spanDays <= 45
      ? "day"
      : spanDays <= 200
        ? "week"
        : "month";

  return {
    from,
    to,
    prevFrom: new Date(from.getTime() - len),
    prevTo: new Date(from.getTime() - 1),
    gran,
    range: params.get("from") ? "custom" : range,
  };
}

function makeBuckets(from, to, granularity) {
  const keyFn =
    granularity === "month"
      ? monthKey
      : granularity === "week"
        ? weekKey
        : dayKey;

  const keys = [];

  if (granularity === "month") {
    const start = ist(from);
    const end = ist(to);
    let year = start.getUTCFullYear();
    let month = start.getUTCMonth();

    while (
      year < end.getUTCFullYear() ||
      (year === end.getUTCFullYear() &&
        month <= end.getUTCMonth())
    ) {
      keys.push(`${year}-${String(month + 1).padStart(2, "0")}`);

      if (++month > 11) {
        month = 0;
        year++;
      }
    }
  } else {
    const seen = new Set();
    const step = granularity === "week" ? 7 : 1;

    for (
      let current = new Date(from);
      current <= to;
      current = new Date(current.getTime() + step * DAY)
    ) {
      const key = keyFn(current);
      if (!seen.has(key)) {
        seen.add(key);
        keys.push(key);
      }
    }

    const last = keyFn(to);
    if (!seen.has(last)) keys.push(last);
  }

  return { keys, keyFn };
}

export async function GET(request) {
  try {
    const session = await auth();

    if (!isAdmin(session)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const params = new URL(request.url).searchParams;
    const cacheKey = [...params.entries()]
      .filter(([key]) => key !== "refresh")
      .sort()
      .map(([key, value]) => `${key}=${value}`)
      .join("&");

    const cached = cache.get(cacheKey);

    if (
      !params.get("refresh") &&
      cached &&
      Date.now() - cached.t < CACHE_TTL_MS
    ) {
      return NextResponse.json(cached.body, {
        headers: { "X-Cache": "HIT" },
      });
    }

    const db = await getDB();
    const now = new Date();

    const earliestDocs = await db
      .collection("members")
      .find({}, { projection: { createdAt: 1 } })
      .sort({ createdAt: 1 })
      .limit(1)
      .toArray();

    const R = resolveRange(params, earliestDocs[0]?.createdAt);

    const [
      clubDocs,
      memberDocs,
      membershipDocs,
      latestAttendance,
      periodAttendance,
      eventDocs,
      inviteDocs,
      guestAttendance,
    ] = await Promise.all([
      db.collection("clubs").find({}).toArray(),

      db.collection("members")
        .find(
          {},
          {
            projection: {
              name: 1,
              email: 1,
              mobile: 1,
              role: 1,
              roles: 1,
              profile: 1,
              createdAt: 1,
              membershipStatus: 1,
              membershipPlan: 1,
              source: 1,
              isActive: 1,
              dob: 1,
              dateOfBirth: 1,
              birthDate: 1,
              age: 1,
              city: 1,
              state: 1,
              coachId: 1,
              assignedCoachId: 1,
              invitedByMemberId: 1,
              referredBy: 1,
            },
          }
        )
        .toArray(),

      db.collection(MEMBERSHIPS_COLLECTION).find({}).toArray(),

      db.collection("attendance")
        .aggregate([
          { $sort: { checkedInAt: -1 } },
          {
            $group: {
              _id: "$memberId",
              clubId: { $first: "$clubId" },
            },
          },
        ])
        .toArray(),

      db.collection("attendance")
        .find(
          {
            checkedInAt: {
              $gte: R.prevFrom,
              $lte: R.to,
            },
          },
          {
            projection: {
              memberId: 1,
              clubId: 1,
              type: 1,
              status: 1,
              checkedInAt: 1,
              eventId: 1,
            },
          }
        )
        .toArray(),

      db.collection("events")
        .find(
          {},
          {
            projection: {
              name: 1,
              date: 1,
              startTime: 1,
              endTime: 1,
              capacity: 1,
              clubId: 1,
              status: 1,
            },
          }
        )
        .toArray(),

      db.collection("guest_invites")
        .find({
          createdAt: {
            $gte: R.prevFrom,
            $lte: R.to,
          },
        })
        .toArray(),

      db.collection("attendance")
        .find(
          {
            type: "GUEST",
            status: "PRESENT",
            checkedInAt: {
              $gte: R.prevFrom,
              $lte: R.to,
            },
          },
          {
            projection: {
              registrationId: 1,
              eventId: 1,
              memberId: 1,
              clubId: 1,
              guest: 1,
              checkedInAt: 1,
            },
          }
        )
        .toArray(),
    ]);

    const clubs = clubDocs.map(resolveClub);
    const clubMap = new Map(clubs.map((club) => [club.id, club]));

    const memberById = new Map(
      memberDocs.map((member) => [str(member._id), member])
    );

    const eventMap = new Map(
      eventDocs.map((event) => [str(event._id), event])
    );

    const attClub = new Map(
      latestAttendance.map((item) => [
        str(item._id),
        str(item.clubId),
      ])
    );

    /*
     * Select one membership per member.
     * ACTIVE membership wins over inactive membership.
     * If multiple memberships have the same status priority,
     * the latest relevant date wins.
     */
    const membershipBy = new Map();

    for (const membership of membershipDocs) {
      const memberId = str(
        membership.memberId ?? membership.userId
      );

      if (!memberId) continue;

      const status = String(membership.status || "").toUpperCase();
      const paid = PAID_STATUSES.includes(status);

      const timestamp = +new Date(
        membership.paidAt ??
          membership.startDate ??
          membership.createdAt ??
          0
      );

      const previous = membershipBy.get(memberId);
      const score = paid ? 2 : 1;

      if (
        !previous ||
        score > previous.score ||
        (score === previous.score && timestamp > previous.timestamp)
      ) {
        membershipBy.set(memberId, {
          ...membership,
          score,
          timestamp,
          paid,
        });
      }
    }

    /*
     * FIX:
     * Coaches, SuperCoaches and Charter Coaches remain in customers.
     * Only ADMIN accounts are excluded from member analytics.
     */
    const customers = [];

    for (const member of memberDocs) {
      const roles = [
        member.role,
        ...(Array.isArray(member.roles) ? member.roles : []),
        member.profile?.role,
      ]
        .filter(Boolean)
        .map(normalizeRole);

      if (roles.includes("ADMIN")) continue;

      const id = str(member._id);
      const membership = membershipBy.get(id);

      const membershipClubId = str(membership?.clubId);
      const clubId =
        membershipClubId ||
        attClub.get(id) ||
        null;

      const club = clubId ? clubMap.get(clubId) : null;

      const paid = membership
        ? membership.paid
        : PAID_STATUSES.includes(
            String(member.membershipStatus || "").toUpperCase()
          );

      const rawPlan =
        membership?.plan ??
        membership?.membershipPlan ??
        member.membershipPlan ??
        (paid ? "UNKNOWN" : "NONE");

      const plan = normalizePlan(rawPlan);
      const age = ageOf(member, now);

      customers.push({
        id,
        name: member.name || "Unnamed Member",
        createdAt: member.createdAt,
        role: roles[0] || "USER",
        roles,
        isCoach: roles.some((role) => COACH_ROLES.includes(role)),
        clubId: club?.id ?? null,
        club: club?.name ?? null,
        city: club?.city ?? member.city ?? null,
        state: club?.state ?? member.state ?? null,
        paid,
        paidAt: paid
          ? membership?.paidAt ??
            membership?.startDate ??
            membership?.createdAt ??
            member.createdAt
          : null,
        plan,
        status: String(
          membership?.status ??
            member.membershipStatus ??
            "NONE"
        ).toUpperCase(),
        amount: paid
          ? Number(membership?.amount ?? membership?.price ?? 0) || 0
          : 0,
        age,
        ageGroup: ageGroupOf(age),
        source: member.source || "DIRECT",
        coachId: str(member.assignedCoachId ?? member.coachId),
        referrerId: str(
          member.invitedByMemberId ?? member.referredBy
        ),
      });
    }

    const customerById = new Map(
      customers.map((customer) => [customer.id, customer])
    );

    const F = {
      state: csv(params, "state"),
      city: csv(params, "city"),
      clubId: csv(params, "clubId"),
      clubStatus: csv(params, "clubStatus").map((s) =>
        s.toUpperCase()
      ),
      plan: csv(params, "plan").map(normalizePlan),
      status: csv(params, "status").map((s) => s.toLowerCase()),
      ageGroup: csv(params, "ageGroup"),
      source: csv(params, "source"),
    };

    const clubFilterKeys = [
      "state",
      "city",
      "clubId",
      "clubStatus",
    ];

    const memberFilterKeys = [
      "plan",
      "status",
      "ageGroup",
      "source",
    ];

    const clubFilterActive = clubFilterKeys.some(
      (key) => F[key].length > 0
    );

    const memberFilterActive = memberFilterKeys.some(
      (key) => F[key].length > 0
    );

    const clubInScope = (club, omit = []) =>
      (omit.includes("state") ||
        !F.state.length ||
        F.state.includes(club.state)) &&
      (omit.includes("city") ||
        !F.city.length ||
        F.city.includes(club.city)) &&
      (omit.includes("clubId") ||
        !F.clubId.length ||
        F.clubId.includes(club.id)) &&
      (omit.includes("clubStatus") ||
        !F.clubStatus.length ||
        F.clubStatus.includes(club.status));

    const scopedClubs = clubs.filter((club) => clubInScope(club));
    const scopedClubIds = new Set(
      scopedClubs.map((club) => club.id)
    );

    const memberMatches = (entry, omit = []) => {
      const enabled = (key) =>
        !omit.includes(key) && F[key].length > 0;

      if (clubFilterKeys.some(enabled)) {
        const club = entry.clubId
          ? clubMap.get(entry.clubId)
          : null;

        if (!club || !clubInScope(club, omit)) return false;
      }

      if (enabled("plan") && !F.plan.includes(entry.plan)) {
        return false;
      }

      if (
        enabled("status") &&
        !F.status.includes(entry.paid ? "paid" : "free")
      ) {
        return false;
      }

      if (
        enabled("ageGroup") &&
        !F.ageGroup.includes(entry.ageGroup)
      ) {
        return false;
      }

      if (enabled("source") && !F.source.includes(entry.source)) {
        return false;
      }

      return true;
    };

    const scoped = customers.filter((customer) =>
      memberMatches(customer)
    );

    const scopedIds = new Set(scoped.map((customer) => customer.id));

    const inRange = (date, from = R.from, to = R.to) =>
      Boolean(
        date &&
          !Number.isNaN(new Date(date).getTime()) &&
          new Date(date) >= from &&
          new Date(date) <= to
      );

    /*
     * Coach IDs are gathered from both member roles and club assignments.
     * Handles SUPERCOACH as well as SUPER_COACH.
     */
    const superIds = new Set(
      clubs.map((club) => club.superCoachId).filter(Boolean)
    );

    for (const club of clubDocs) {
      for (const id of club.superCoachIds || []) {
        superIds.add(str(id));
      }
      if (club.superCoachMemberId) {
        superIds.add(str(club.superCoachMemberId));
      }
    }

    const coachIds = new Set(superIds);

    memberDocs.forEach((member) => {
      const roles = [
        member.role,
        ...(Array.isArray(member.roles) ? member.roles : []),
        member.profile?.role,
      ]
        .filter(Boolean)
        .map(normalizeRole);

      if (roles.some((role) => COACH_ROLES.includes(role))) {
        coachIds.add(str(member._id));
      }

      const assignedCoachId = str(
        member.assignedCoachId ?? member.coachId
      );

      if (assignedCoachId) coachIds.add(assignedCoachId);
    });

    const coachClub = new Map();

    clubs.forEach((club) => {
      if (club.superCoachId) {
        coachClub.set(club.superCoachId, club.id);
      }

      for (const id of club.superCoachIds || []) {
        coachClub.set(str(id), club.id);
      }

      if (club.superCoachMemberId) {
        coachClub.set(str(club.superCoachMemberId), club.id);
      }

      for (const id of club.coachIds || []) {
        if (!coachClub.has(str(id))) {
          coachClub.set(str(id), club.id);
        }
      }
    });

    const assignmentCounts = new Map();

    customers.forEach((customer) => {
      if (!customer.coachId || !customer.clubId) return;

      if (!assignmentCounts.has(customer.coachId)) {
        assignmentCounts.set(customer.coachId, new Map());
      }

      const counts = assignmentCounts.get(customer.coachId);

      counts.set(
        customer.clubId,
        (counts.get(customer.clubId) || 0) + 1
      );
    });

    for (const [coachId, clubCounts] of assignmentCounts) {
      if (coachClub.has(coachId)) continue;

      const mostCommonClub = [...clubCounts.entries()].sort(
        (a, b) => b[1] - a[1]
      )[0]?.[0];

      if (mostCommonClub) {
        coachClub.set(coachId, mostCommonClub);
      }
    }

    const coachInScope = (id, omit = []) => {
      const hasClubFilter = clubFilterKeys.some(
        (key) => !omit.includes(key) && F[key].length
      );

      if (!hasClubFilter) return true;

      const clubId = coachClub.get(id);
      const club = clubId ? clubMap.get(clubId) : null;

      return Boolean(club && clubInScope(club, omit));
    };

    const scopedCoachIds = [...coachIds].filter((id) =>
      coachInScope(id)
    );

    const scopedSuperSet = new Set(
      scopedClubs
        .map((club) => club.superCoachId)
        .filter(Boolean)
    );

    const attInScope = (attendance) =>
      (!clubFilterActive ||
        scopedClubIds.has(str(attendance.clubId))) &&
      (!memberFilterActive ||
        attendance.type !== "MEMBER" ||
        scopedIds.has(str(attendance.memberId)));

    const attCur = periodAttendance.filter(
      (attendance) =>
        attInScope(attendance) &&
        inRange(attendance.checkedInAt)
    );

    const attPrev = periodAttendance.filter(
      (attendance) =>
        attInScope(attendance) &&
        inRange(
          attendance.checkedInAt,
          R.prevFrom,
          R.prevTo
        )
    );

    const inviteInScope = (invite) => {
      if (!clubFilterActive) return true;

      const event = eventMap.get(str(invite.eventId));

      return Boolean(
        event && scopedClubIds.has(str(event.clubId))
      );
    };

    const invCur = inviteDocs.filter(
      (invite) =>
        inviteInScope(invite) && inRange(invite.createdAt)
    );

    const invPrev = inviteDocs.filter(
      (invite) =>
        inviteInScope(invite) &&
        inRange(invite.createdAt, R.prevFrom, R.prevTo)
    );

    const paidNow = scoped.filter((customer) => customer.paid);

    const newCur = scoped.filter((customer) =>
      inRange(customer.createdAt)
    ).length;

    const newPrev = scoped.filter((customer) =>
      inRange(customer.createdAt, R.prevFrom, R.prevTo)
    ).length;

    const paidNewCur = paidNow.filter((customer) =>
      inRange(customer.paidAt)
    ).length;

    const paidNewPrev = paidNow.filter((customer) =>
      inRange(customer.paidAt, R.prevFrom, R.prevTo)
    ).length;

    const charterMembers = paidNow.filter(
      (customer) =>
        normalizePlan(customer.plan) === CHARTER_PLAN
    ).length;

    const revenueCur = paidNow
      .filter((customer) => inRange(customer.paidAt))
      .reduce((sum, customer) => sum + customer.amount, 0);

    const revenuePrev = paidNow
      .filter((customer) =>
        inRange(customer.paidAt, R.prevFrom, R.prevTo)
      )
      .reduce((sum, customer) => sum + customer.amount, 0);

    const kpis = {
      totalMembers: {
        value: scoped.length,
        newInPeriod: kpi(newCur, newPrev),
      },
      paidMembers: {
        value: paidNow.length,
        newInPeriod: kpi(paidNewCur, paidNewPrev),
      },
      freeMembers: {
        value: Math.max(0, scoped.length - paidNow.length),
      },
      charterMembers: {
        value: charterMembers,
        shareOfPaidPct: pct(charterMembers, paidNow.length),
      },
      conversionRatePct: {
        value: pct(paidNow.length, scoped.length),
      },
      totalCoaches: {
        value: scopedCoachIds.length,
      },
      superCoaches: {
        value: scopedSuperSet.size,
      },
      regularCoaches: {
        value: scopedCoachIds.filter(
          (id) => !scopedSuperSet.has(id)
        ).length,
      },
      clubs: {
        value: scopedClubs.length,
        active: scopedClubs.filter(
          (club) => club.status === "ACTIVE"
        ).length,
        inactive: scopedClubs.filter(
          (club) => club.status !== "ACTIVE"
        ).length,
        withCharter: scopedClubs.filter(
          (club) => club.charterAvailable
        ).length,
        withoutSuperCoach: scopedClubs.filter(
          (club) => !club.superCoachId
        ).length,
      },
      cities: {
        value: new Set(scopedClubs.map((club) => club.city)).size,
      },
      states: {
        value: new Set(
          scopedClubs
            .map((club) => club.state)
            .filter((state) => state !== "Unknown")
        ).size,
      },
      checkIns: kpi(attCur.length, attPrev.length),
      uniqueAttendees: kpi(
        new Set(
          attCur
            .filter((attendance) => attendance.type === "MEMBER")
            .map((attendance) => str(attendance.memberId))
        ).size,
        new Set(
          attPrev
            .filter((attendance) => attendance.type === "MEMBER")
            .map((attendance) => str(attendance.memberId))
        ).size
      ),
      guestInvites: kpi(invCur.length, invPrev.length),
      revenue: kpi(revenueCur, revenuePrev),
    };

    // Map analytics
    const mapMembers = customers.filter((customer) =>
      memberMatches(customer, ["state", "city", "clubId"])
    );

    const mapClubs = clubs.filter((club) =>
      clubInScope(club, ["state", "city", "clubId"])
    );

    const clubStats = new Map(
      mapClubs.map((club) => [
        club.id,
        { members: 0, paid: 0, charter: 0 },
      ])
    );

    let unassigned = 0;

    for (const customer of mapMembers) {
      const stats = customer.clubId
        ? clubStats.get(customer.clubId)
        : null;

      if (!stats) {
        unassigned++;
        continue;
      }

      stats.members++;
      if (customer.paid) stats.paid++;
      if (
        customer.paid &&
        normalizePlan(customer.plan) === CHARTER_PLAN
      ) {
        stats.charter++;
      }
    }

    const coachCountByClub = countBy(
      [...coachIds].filter((id) => coachClub.has(id)),
      (id) => coachClub.get(id)
    );

    const cityAgg = new Map();
    const stateAgg = new Map();

    for (const club of mapClubs) {
      const stats = clubStats.get(club.id);
      const cityKey = `${club.city}|${club.state}`;

      if (!cityAgg.has(cityKey)) {
        cityAgg.set(cityKey, {
          city: club.city,
          state: club.state,
          lat: club.lat,
          lng: club.lng,
          clubs: 0,
          activeClubs: 0,
          members: 0,
          paid: 0,
          charter: 0,
          coaches: 0,
          selected: F.city.includes(club.city),
          clubList: [],
        });
      }

      const city = cityAgg.get(cityKey);
      city.clubs++;
      city.members += stats.members;
      city.paid += stats.paid;
      city.charter += stats.charter;
      city.coaches += coachCountByClub.get(club.id) || 0;

      if (club.status === "ACTIVE") city.activeClubs++;

      if (city.lat === null && club.lat !== null) {
        city.lat = club.lat;
        city.lng = club.lng;
      }

      city.clubList.push({
        id: club.id,
        name: club.name,
        area: club.area,
        status: club.status,
        members: stats.members,
        paid: stats.paid,
        charter: stats.charter,
        selected: F.clubId.includes(club.id),
      });

      if (!stateAgg.has(club.state)) {
        stateAgg.set(club.state, {
          state: club.state,
          clubs: 0,
          activeClubs: 0,
          members: 0,
          paid: 0,
          charter: 0,
          coaches: 0,
          cities: new Set(),
          selected: F.state.includes(club.state),
        });
      }

      const state = stateAgg.get(club.state);
      state.clubs++;
      state.members += stats.members;
      state.paid += stats.paid;
      state.charter += stats.charter;
      state.coaches += coachCountByClub.get(club.id) || 0;
      state.cities.add(club.city);

      if (club.status === "ACTIVE") state.activeClubs++;
    }

    const mapCities = [...cityAgg.values()]
      .map((city) => ({
        ...city,
        conversionPct: pct(city.paid, city.members),
      }))
      .sort((a, b) => b.members - a.members);

    const mapStates = [...stateAgg.values()]
      .map((state) => ({
        ...state,
        cities: state.cities.size,
        conversionPct: pct(state.paid, state.members),
      }))
      .sort((a, b) => b.members - a.members);

    const maxState = Math.max(
      1,
      ...mapStates.map((state) => state.members)
    );

    mapStates.forEach((state) => {
      state.intensity =
        Math.round((state.members / maxState) * 100) / 100;
    });

    const map = {
      states: mapStates,
      cities: mapCities,
      unassignedMembers: unassigned,
      citiesMissingGeo: mapCities
        .filter((city) => city.lat === null)
        .map((city) => city.city),
      max: {
        stateMembers: maxState,
        cityMembers: Math.max(
          1,
          ...mapCities.map((city) => city.members)
        ),
      },
    };

    // Club leaderboard
    const clubRows = scopedClubs.map((club) => {
      const members = scoped.filter(
        (customer) => customer.clubId === club.id
      );

      const paid = members.filter((customer) => customer.paid);

      const superCoach = club.superCoachId
        ? memberById.get(club.superCoachId)
        : null;

      return {
        id: club.id,
        name: club.name,
        city: club.city,
        area: club.area,
        state: club.state,
        status: club.status,
        charterAvailable: club.charterAvailable,
        superCoach: club.superCoachId
          ? {
              id: club.superCoachId,
              name: superCoach?.name ?? null,
            }
          : null,
        coaches: coachCountByClub.get(club.id) || 0,
        members: members.length,
        paid: paid.length,
        charter: paid.filter(
          (customer) =>
            normalizePlan(customer.plan) === CHARTER_PLAN
        ).length,
        conversionPct: pct(paid.length, members.length),
        attendance: attCur.filter(
          (attendance) =>
            str(attendance.clubId) === club.id
        ).length,
        selected: F.clubId.includes(club.id),
      };
    });

    const sortBy = [
      "members",
      "paid",
      "charter",
      "attendance",
      "name",
      "conversionPct",
    ].includes(params.get("sortBy"))
      ? params.get("sortBy")
      : "members";

    const direction = params.get("order") === "asc" ? 1 : -1;

    clubRows.sort((a, b) =>
      sortBy === "name"
        ? direction * a.name.localeCompare(b.name)
        : direction * ((a[sortBy] ?? 0) - (b[sortBy] ?? 0))
    );

    const limit = Math.min(
      Math.max(parseInt(params.get("limit"), 10) || 20, 1),
      200
    );

    // Membership breakdown
    const planPool = customers.filter((customer) =>
      memberMatches(customer, ["plan", "status"])
    );

    const paidPlanPool = planPool.filter((customer) => customer.paid);

    const planCounts = countBy(
      paidPlanPool,
      (customer) => customer.plan
    );

    const byPlan = [...planCounts.entries()]
      .map(([plan, count]) => ({
        plan,
        count,
        selected: F.plan.includes(plan),
        sharePct: pct(count, paidPlanPool.length),
      }))
      .sort((a, b) => b.count - a.count);

    const byStatus = [
      ...countBy(planPool, (customer) => customer.status).entries(),
    ]
      .map(([status, count]) => ({ status, count }))
      .sort((a, b) => b.count - a.count);

    const membership = {
      paidVsFree: [
        {
          key: "paid",
          label: "Paid",
          count: paidPlanPool.length,
          selected: F.status.includes("paid"),
        },
        {
          key: "free",
          label: "Free",
          count: planPool.length - paidPlanPool.length,
          selected: F.status.includes("free"),
        },
      ],
      byPlan,
      byStatus,
    };

    // Age analytics
    const agePool = customers.filter((customer) =>
      memberMatches(customer, ["ageGroup"])
    );

    const ageKnown = agePool.filter(
      (customer) => customer.age !== null
    );

    const ageGroups = [
      ...AGE_GROUPS.map((group) => group.key),
      "Unknown",
    ].map((groupKey) => {
      const group = agePool.filter(
        (customer) => customer.ageGroup === groupKey
      );

      const paid = group.filter((customer) => customer.paid);

      return {
        group: groupKey,
        total: group.length,
        paid: paid.length,
        free: group.length - paid.length,
        charter: paid.filter(
          (customer) =>
            normalizePlan(customer.plan) === CHARTER_PLAN
        ).length,
        sharePct: pct(group.length, agePool.length),
        conversionPct: pct(paid.length, group.length),
        selected: F.ageGroup.includes(groupKey),
      };
    });

    const ageSummary = {
      dataAvailable: ageKnown.length > 0,
      knownCount: ageKnown.length,
      unknownCount: agePool.length - ageKnown.length,
      averageAge: ageKnown.length
        ? Math.round(
            (ageKnown.reduce(
              (sum, customer) => sum + customer.age,
              0
            ) / ageKnown.length) * 10
          ) / 10
        : null,
      note:
        ageKnown.length === 0
          ? "No dob/age field found on members. Store `dob` (Date) on members to enable age analytics."
          : undefined,
    };

    // Timeline
    const { keys, keyFn } = makeBuckets(R.from, R.to, R.gran);

    const timelineMap = new Map(
      keys.map((key) => [
        key,
        {
          period: key,
          newMembers: 0,
          newPaid: 0,
          checkIns: 0,
          guestRegistrations: 0,
        },
      ])
    );

    scoped.forEach((customer) => {
      if (inRange(customer.createdAt)) {
        const bucket = timelineMap.get(keyFn(customer.createdAt));
        if (bucket) bucket.newMembers++;
      }

      if (customer.paid && inRange(customer.paidAt)) {
        const bucket = timelineMap.get(keyFn(customer.paidAt));
        if (bucket) bucket.newPaid++;
      }
    });

    attCur.forEach((attendance) => {
      const bucket = timelineMap.get(keyFn(attendance.checkedInAt));
      if (bucket) bucket.checkIns++;
    });

    invCur.forEach((invite) => {
      if (invite.registeredAt && inRange(invite.registeredAt)) {
        const bucket = timelineMap.get(keyFn(invite.registeredAt));
        if (bucket) bucket.guestRegistrations++;
      }
    });

    const timeline = [...timelineMap.values()];

    // Top Coaches: count referrals, not assignments
    const referredByCoach = new Map();

    scoped.forEach((customer) => {
      if (!customer.referrerId) return;

      const item = referredByCoach.get(customer.referrerId) || {
        members: 0,
        paid: 0,
      };

      item.members++;

      if (customer.paid) item.paid++;

      referredByCoach.set(customer.referrerId, item);
    });

    const topCoaches = scopedCoachIds
      .map((id) => {
        const item = referredByCoach.get(id) || {
          members: 0,
          paid: 0,
        };

        const clubId = coachClub.get(id);
        const club = clubId ? clubMap.get(clubId) : null;
        const member = memberById.get(id);

        const roles = [
          member?.role,
          ...(Array.isArray(member?.roles) ? member.roles : []),
          member?.profile?.role,
        ]
          .filter(Boolean)
          .map(normalizeRole);

        return {
          id,
          name: member?.name ?? null,
          isSuperCoach: roles.includes("SUPERCOACH") ||
            roles.includes("SUPER_COACH") ||
            superIds.has(id),
          club: club?.name ?? null,
          city: club?.city ?? null,
          members: item.members,
          paid: item.paid,
          conversionPct: pct(item.paid, item.members),
        };
      })
      .sort(
        (a, b) =>
          b.members - a.members ||
          (a.name ?? "").localeCompare(b.name ?? "")
      )
      .slice(0, 10);

    const superCoachesList = scopedClubs
      .filter((club) => club.superCoachId)
      .map((club) => ({
        id: club.superCoachId,
        name: memberById.get(club.superCoachId)?.name ?? null,
        club: club.name,
        city: club.city,
        clubStatus: club.status,
      }));

    const coaches = {
      total: scopedCoachIds.length,
      superCoaches: scopedSuperSet.size,
      clubsWithoutSuperCoach: scopedClubs
        .filter((club) => !club.superCoachId)
        .map((club) => ({
          id: club.id,
          name: club.name,
          city: club.city,
        })),
      top: topCoaches,
      superCoachList: superCoachesList,
    };

    // Guest funnel
    const registered = invCur.filter(
      (invite) =>
        invite.status === "REGISTERED" || invite.registeredAt
    );

    const guestAttendanceInRange = guestAttendance.filter(
      (attendance) =>
        inRange(attendance.checkedInAt, R.from, R.to) &&
        (!clubFilterActive ||
          scopedClubIds.has(str(attendance.clubId)))
    );

    const attendedRegistrationIds = new Set(
      guestAttendanceInRange
        .map((attendance) =>
          normalizeId(attendance.registrationId)
        )
        .filter(Boolean)
    );

    const attendedGuestKeys = new Set(
      guestAttendanceInRange
        .filter(
          (attendance) =>
            attendance.guest?.mobile && attendance.eventId
        )
        .map(
          (attendance) =>
            `${normalizeMobile(attendance.guest.mobile)}:${normalizeId(attendance.eventId)}`
        )
    );

    const attended = invCur.filter((invite) => {
      const registrationId = normalizeId(invite.registrationId);

      if (
        registrationId &&
        attendedRegistrationIds.has(registrationId)
      ) {
        return true;
      }

      const mobile = normalizeMobile(
        invite.guestMobile ??
          invite.guest?.mobile ??
          invite.mobile
      );

      const eventId = normalizeId(invite.eventId);

      return Boolean(
        mobile &&
          eventId &&
          attendedGuestKeys.has(`${mobile}:${eventId}`)
      );
    });

    const converted = invCur.filter(
      (invite) =>
        customerById.get(str(invite.guestUserId))?.paid
    );

    const inviterCount = countBy(
      invCur,
      (invite) => str(invite.inviterMemberId)
    );

    const guests = {
      funnel: [
        { stage: "Invited", count: invCur.length },
        { stage: "Registered", count: registered.length },
        { stage: "Attended", count: attended.length },
        { stage: "Became paid member", count: converted.length },
      ],
      cancelled: invCur.filter(
        (invite) =>
          invite.cancelledAt || invite.status === "CANCELLED"
      ).length,
      inviteToPaidPct: pct(converted.length, invCur.length),
      topInviters: [...inviterCount.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([id, invites]) => ({
          id,
          name: memberById.get(id)?.name ?? null,
          invites,
        })),
    };

    // Acquisition
    const srcPool = customers.filter((customer) =>
      memberMatches(customer, ["source"])
    );

    const acquisition = [
      ...countBy(srcPool, (customer) => customer.source).entries(),
    ]
      .map(([source, count]) => {
        const paid = srcPool.filter(
          (customer) =>
            customer.source === source && customer.paid
        ).length;

        return {
          source,
          count,
          paid,
          conversionPct: pct(paid, count),
          selected: F.source.includes(source),
        };
      })
      .sort((a, b) => b.count - a.count);

    // Upcoming events
    const today = dayKey(now);

    const upcomingEvents = eventDocs
      .filter(
        (event) =>
          event.status === "PUBLISHED" &&
          event.date >= today &&
          (!clubFilterActive ||
            scopedClubIds.has(str(event.clubId)))
      )
      .sort((a, b) =>
        `${a.date}${a.startTime || ""}`.localeCompare(
          `${b.date}${b.startTime || ""}`
        )
      )
      .slice(0, 10);

    const evCounts = upcomingEvents.length
      ? await db
          .collection("attendance")
          .aggregate([
            {
              $match: {
                eventId: {
                  $in: upcomingEvents.map((event) => event._id),
                },
              },
            },
            {
              $group: {
                _id: {
                  eventId: "$eventId",
                  status: "$status",
                },
                count: { $sum: 1 },
              },
            },
          ])
          .toArray()
      : [];

    const events = {
      upcoming: upcomingEvents.map((event) => {
        const rows = evCounts.filter(
          (row) => str(row._id.eventId) === str(event._id)
        );

        const registeredN = rows.reduce(
          (sum, row) => sum + row.count,
          0
        );

        const club = clubMap.get(str(event.clubId));

        return {
          id: str(event._id),
          name: event.name,
          date: event.date,
          startTime: event.startTime,
          endTime: event.endTime,
          club: club?.name ?? null,
          city: club?.city ?? null,
          capacity: event.capacity ?? null,
          registered: registeredN,
          present: rows
            .filter((row) => row._id.status === "PRESENT")
            .reduce((sum, row) => sum + row.count, 0),
          fillPct: event.capacity
            ? pct(registeredN, event.capacity)
            : null,
        };
      }),
    };

    // Filter options
    const filterOptions = {
      states: [...countBy(clubs, (club) => club.state).entries()]
        .map(([value, count]) => ({
          value,
          clubs: count,
        }))
        .sort((a, b) => b.clubs - a.clubs),

      cities: [
        ...new Map(
          clubs.map((club) => [
            club.city,
            { value: club.city, state: club.state },
          ])
        ).values(),
      ].sort((a, b) => a.value.localeCompare(b.value)),

      clubs: clubs.map((club) => ({
        value: club.id,
        label: club.name,
        city: club.city,
        state: club.state,
        status: club.status,
      })),

      plans: [...new Set(customers.map((customer) => customer.plan))],
      sources: [...new Set(customers.map((customer) => customer.source))],
      ageGroups: [...AGE_GROUPS.map((group) => group.key), "Unknown"],
      ranges: ["7d", "30d", "90d", "6m", "12m", "ytd", "all"],
    };

    const all = {
      kpis,
      map,
      clubs: {
        total: clubRows.length,
        sortBy,
        order: direction === 1 ? "asc" : "desc",
        rows: clubRows.slice(0, limit),
      },
      membership,
      ageGroups: {
        summary: ageSummary,
        groups: ageGroups,
      },
      timeline,
      coaches,
      guests,
      events,
      acquisition,
    };

    const wanted = csv(params, "sections");

    const data = wanted.length
      ? Object.fromEntries(
          Object.entries(all).filter(([key]) =>
            wanted.includes(key)
          )
        )
      : all;

    const body = {
      success: true,
      generatedAt: now.toISOString(),
      range: {
        key: R.range,
        from: R.from.toISOString(),
        to: R.to.toISOString(),
        previousFrom: R.prevFrom.toISOString(),
        previousTo: R.prevTo.toISOString(),
        granularity: R.gran,
        timezone: "Asia/Kolkata",
      },
      appliedFilters: Object.fromEntries(
        Object.entries(F).filter(([, value]) => value.length)
      ),
      filterOptions,
      ...data,
    };

    if (cache.size > 50) cache.clear();

    cache.set(cacheKey, {
      t: Date.now(),
      body,
    });

    return NextResponse.json(body, {
      headers: { "X-Cache": "MISS" },
    });
  } catch (error) {
    console.error("DASHBOARD ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load dashboard data",
      },
      { status: 500 }
    );
  }
}