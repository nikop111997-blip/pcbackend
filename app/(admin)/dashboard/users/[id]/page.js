import { ObjectId } from "mongodb";
import { notFound } from "next/navigation";

import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";
import MemberDetailsClient from "@/components/admin/MemberDetailsClient";

export const dynamic = "force-dynamic";

function serialize(value) {
  if (value == null) return value;

  if (value instanceof ObjectId) {
    return value.toString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map(serialize);
  }

  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        serialize(item),
      ])
    );
  }

  return value;
}

function memberRole(member) {
  const values = [
    member?.role,
    typeof member?.profile === "string"
      ? member.profile
      : member?.profile?.role,
    ...(Array.isArray(member?.roles) ? member.roles : []),
  ]
    .filter(Boolean)
    .map((value) => String(value).toUpperCase());

  return (
    values.find((role) =>
      ["COACH", "CHARTER_COACH", "SUPERCOACH"].includes(role)
    ) || ""
  );
}

const idString = (value) =>
  value == null ? "" : String(value);

export default async function MemberDetailsPage({ params }) {
  const session = await auth();

  if (
    !session?.user ||
    String(session.user.role || "").toUpperCase() !== "ADMIN"
  ) {
    notFound();
  }

  const { id } = await params;

  if (!id || !ObjectId.isValid(id)) {
    notFound();
  }

  const db = await getDB();
  const memberObjectId = new ObjectId(id);

  const [
    member,
    memberships,
    coaches,
    attendance,
    guestInvites,
    referrals,
  ] = await Promise.all([
    // Never send secrets to the browser.
    db.collection("members").findOne(
      { _id: memberObjectId },
      {
        projection: {
          password: 0,
          passwordHash: 0,
          otp: 0,
          resetToken: 0,
        },
      }
    ),

    db.collection("memberships")
      .find({ memberId: memberObjectId })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray(),

    db.collection("members")
      .find({ isActive: { $ne: false } })
      .project({
        name: 1,
        fullName: 1,
        email: 1,
        mobile: 1,
        role: 1,
        profile: 1,
        roles: 1,
      })
      .toArray(),

    // Includes both MEMBER and GUEST check-ins for this person.
    db.collection("attendance")
      .find({ memberId: memberObjectId })
      .sort({ checkedInAt: -1, createdAt: -1 })
      .limit(500)
      .toArray(),

    // Current invite model; no guest_passes collection.
    db.collection("guest_invites")
      .find({
        $or: [
          { inviterMemberId: memberObjectId },
          { memberId: memberObjectId },
          { inviterId: memberObjectId },
          { guestUserId: memberObjectId },
        ],
      })
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray()
      .catch(() => []),

    db.collection("referrals")
      .find({
        $or: [
          { referrerId: memberObjectId },
          { referredUserId: memberObjectId },
          { referredMemberId: memberObjectId },
        ],
      })
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray()
      .catch(() => []),
  ]);

  if (!member) {
    notFound();
  }

  // Resolve coach dropdown options.
  const coachOptions = coaches
    .filter(
      (candidate) =>
        candidate._id.toString() !== id &&
        memberRole(candidate)
    )
    .map((candidate) => ({
      _id: candidate._id.toString(),
      name:
        candidate.name ||
        candidate.fullName ||
        "Unnamed coach",
      email: candidate.email || "",
      mobile: candidate.mobile || "",
      role: memberRole(candidate),
    }));

  const assignedCoachId =
    member.assignedCoachId?.toString?.() ||
    member.coachId?.toString?.() ||
    member.assignedCoach?.toString?.() ||
    null;

  const assignedCoach =
    coachOptions.find(
      (coach) => coach._id === assignedCoachId
    ) || null;

  const latestMembership = memberships[0] || null;

  const activeMembership =
    memberships.find((item) => {
      if (item.status !== "ACTIVE") return false;

      if (!item.endDate) return true;

      const endDate = new Date(item.endDate);

      return (
        !Number.isNaN(endDate.getTime()) &&
        endDate > new Date()
      );
    }) || null;

  // A guest invited to Purple Club has invitedByMemberId on members.
  const referrerId =
    member.invitedByMemberId ||
    member.referredBy ||
    null;

  let referrer = null;

  if (referrerId && ObjectId.isValid(String(referrerId))) {
    referrer = await db.collection("members").findOne(
      { _id: new ObjectId(String(referrerId)) },
      {
        projection: {
          name: 1,
          fullName: 1,
          mobile: 1,
          email: 1,
          referralCode: 1,
        },
      }
    );
  }

  // Load event information for attendance calendar and event history.
  const eventIds = [
    ...new Map(
      attendance
        .filter((item) => item.eventId)
        .map((item) => [
          idString(item.eventId),
          item.eventId,
        ])
    ).values(),
  ];

  const events = eventIds.length
    ? await db.collection("events")
        .find({
          _id: {
            $in: eventIds.filter(
              (eventId) => eventId instanceof ObjectId
            ),
          },
        })
        .project({
          name: 1,
          title: 1,
          date: 1,
          startTime: 1,
          endTime: 1,
          eventType: 1,
          category: 1,
          clubId: 1,
          status: 1,
        })
        .toArray()
    : [];

  const eventById = new Map(
    events.map((event) => [
      event._id.toString(),
      event,
    ])
  );

  const enrichedAttendance = attendance.map((item) => {
    const event = eventById.get(idString(item.eventId));

    return {
      ...item,
      event: event
        ? {
            _id: event._id,
            name: event.name || event.title || "Purple Club Event",
            date: event.date || null,
            startTime: event.startTime || null,
            endTime: event.endTime || null,
            eventType:
              event.eventType ||
              event.category ||
              "EVENT",
            status: event.status || null,
          }
        : null,
    };
  });

  const memberAttendance = attendance.filter(
    (item) =>
      String(item.type || "MEMBER").toUpperCase() === "MEMBER" &&
      String(item.status || "").toUpperCase() === "PRESENT"
  );

  const guestAttendance = attendance.filter(
    (item) =>
      String(item.type || "").toUpperCase() === "GUEST" &&
      String(item.status || "").toUpperCase() === "PRESENT"
  );

  const allPresentAttendance = attendance.filter(
    (item) =>
      String(item.status || "").toUpperCase() === "PRESENT"
  );

  // Referral count represents referred users who became paid members.
  const referralCount = referrals.filter(
    (item) =>
      String(item.status || "").toUpperCase() ===
      "MEMBERSHIP_PURCHASED"
  ).length;

  // Invite records created by this member.
  const myInvites = guestInvites.filter((invite) => {
    const inviterId =
      invite.inviterMemberId ||
      invite.memberId ||
      invite.inviterId;

    return idString(inviterId) === id;
  });

  const data = {
    member: serialize({
      ...member,
      // Always a string, so the client never renders the profile object.
      role: String(
        member.role ||
          (typeof member.profile === "string"
            ? member.profile
            : member.profile?.role) ||
          "USER"
      ),
      assignedCoachId,
      referrerId: referrerId
        ? idString(referrerId)
        : null,
    }),

    membership: serialize(
      activeMembership || latestMembership
    ),

    membershipHistory: serialize(memberships),

    coaches: coachOptions,
    assignedCoach,

    // Full attendance history includes guest and member check-ins.
    attendance: serialize(enrichedAttendance),

    // Client can render the calendar without querying MongoDB.
    attendanceCalendar: serialize(
      allPresentAttendance.map((item) => ({
        id: item._id,
        date:
          item.eventDateKey ||
          (item.checkedInAt
            ? new Date(item.checkedInAt).toISOString().slice(0, 10)
            : null),
        checkedInAt: item.checkedInAt || null,
        type: item.type || "MEMBER",
        status: item.status,
        eventId: item.eventId,
        eventName:
          eventById.get(idString(item.eventId))?.name ||
          eventById.get(idString(item.eventId))?.title ||
          item.event?.name ||
          "Purple Club Event",
        guestName: item.guest?.name || null,
        clubId: item.clubId || null,
      }))
    ),

    guestInvites: serialize(myInvites),
    referrals: serialize(referrals),

    referrer: referrer
      ? serialize({
          _id: referrer._id,
          name:
            referrer.name ||
            referrer.fullName ||
            "Unknown member",
          mobile: referrer.mobile || "",
          email: referrer.email || "",
          referralCode: referrer.referralCode || "",
        })
      : null,

    stats: {
      // Only confirmed PRESENT records count as attendance.
      attendanceCount: allPresentAttendance.length,
      memberAttendanceCount: memberAttendance.length,
      guestAttendanceCount: guestAttendance.length,

      guestInviteCount: myInvites.length,
      registeredGuestInviteCount: myInvites.filter(
        (item) =>
          item.registeredAt ||
          item.status === "REGISTERED" ||
          item.status === "ATTENDED" ||
          item.status === "CONVERTED"
      ).length,

      attendedGuestInviteCount: myInvites.filter(
        (item) =>
          item.attendedAt ||
          item.status === "ATTENDED"
      ).length,

      referralCount,
      membershipCount: memberships.length,
    },
  };

  return <MemberDetailsClient data={data} />;
}