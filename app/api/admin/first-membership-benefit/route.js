
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

export const dynamic = "force-dynamic";

const BENEFITS = [
  { key: "tshirt", label: "T-Shirt" },
  { key: "shaker", label: "Shaker" },
  { key: "purpleBag", label: "Purple Bag" },
  { key: "purplePledge", label: "Purple Pledge" },
  { key: "bodyAssessment", label: "Body Assessment" },
];

const BENEFIT_KEYS = BENEFITS.map((b) => b.key);

const emptyStats = () => ({
  totalMembers: 0,
  totalBenefits: 0,
  given: 0,
  pending: 0,
  benefitStats: BENEFITS.map((b) => ({
    _id: b.key,
    label: b.label,
    total: 0,
    given: 0,
    pending: 0,
  })),
});

const uniqueIds = (ids) =>
  [...new Map(
    ids.filter(Boolean).map((id) => [String(id), id])
  ).values()];

const mapById = (items) =>
  new Map(items.map((item) => [String(item._id), item]));

export async function GET(request) {
  try {
    // 1. Authentication
    const session = await auth();

    if (!session?.user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    if (session.user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Admin access required" },
        { status: 403 }
      );
    }

    const db = await getDB();

    // 2. Query parameters
    const { searchParams } = new URL(request.url);

    const page = Math.max(
      1,
      parseInt(searchParams.get("page") || "1", 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(
        1,
        parseInt(searchParams.get("limit") || "20", 10) || 20
      )
    );

    const search = (
      searchParams.get("search") || ""
    ).trim().toLowerCase();

    const status = (
      searchParams.get("status") || "all"
    ).toLowerCase();

    const clubId = searchParams.get("clubId") || "";

    if (!["all", "given", "pending"].includes(status)) {
      return NextResponse.json(
        { success: false, message: "Invalid status" },
        { status: 400 }
      );
    }

    if (clubId && !ObjectId.isValid(clubId)) {
      return NextResponse.json(
        { success: false, message: "Invalid club ID" },
        { status: 400 }
      );
    }

    // 3. Get first-membership records
    const membershipRecords = await db
      .collection("memberships")
      .find({
        isFirstMembership: true,
        memberId: { $exists: true, $ne: null },
      })
      .sort({
        startDate: 1,
        createdAt: 1,
        _id: 1,
      })
      .toArray();

    // Keep only one first membership per member.
    const membershipMap = new Map();

    for (const membership of membershipRecords) {
      const key = String(membership.memberId);

      if (!membershipMap.has(key)) {
        membershipMap.set(key, membership);
      }
    }

    const memberships = [...membershipMap.values()];

    if (!memberships.length) {
      const clubs = await db
        .collection("clubs")
        .find({})
        .project({ name: 1, city: 1, area: 1, status: 1 })
        .sort({ city: 1, name: 1 })
        .toArray();

      return NextResponse.json({
        success: true,
        benefits: [],
        stats: emptyStats(),
        clubs,
        pagination: {
          page,
          limit,
          total: 0,
          totalPages: 0,
        },
      });
    }

    // 4. Get members
    const memberIds = memberships.map((m) => m.memberId);

    const memberRecords = await db
      .collection("members")
      .find({
        _id: { $in: memberIds },
      })
      .toArray();

    const memberMap = mapById(memberRecords);

    // 5. Search members
    let memberRows = memberships
      .map((membership) => ({
        membership,
        member: memberMap.get(String(membership.memberId)),
      }))
      .filter((row) => row.member);

    if (search) {
      memberRows = memberRows.filter(({ member }) => {
        const value = [
          member.name,
          member.mobile,
          member.email,
          member.city,
          member.referralCode,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return value.includes(search);
      });
    }

    if (!memberRows.length) {
      const clubs = await db
        .collection("clubs")
        .find({})
        .project({ name: 1, city: 1, area: 1, status: 1 })
        .sort({ city: 1, name: 1 })
        .toArray();

      return NextResponse.json({
        success: true,
        benefits: [],
        stats: emptyStats(),
        clubs,
        pagination: {
          page,
          limit,
          total: 0,
          totalPages: 0,
        },
      });
    }

    const selectedMemberIds = memberRows.map(
      ({ member }) => member._id
    );

    // 6. Get confirmed benefit records.
    // One benefit is counted once per member, across all events
    // and memberships.
    const confirmations = await db
      .collection("benefit_confirmations")
      .find({
        memberId: { $in: selectedMemberIds },
        item: { $in: BENEFIT_KEYS },
        status: "CONFIRMED",
      })
      .sort({
        givenAt: 1,
        confirmedAt: 1,
        createdAt: 1,
        _id: 1,
      })
      .toArray();

    const confirmationMap = new Map();

    for (const confirmation of confirmations) {
      const key = `${confirmation.memberId}_${confirmation.item}`;

      if (!confirmationMap.has(key)) {
        confirmationMap.set(key, confirmation);
      }
    }

    // 7. Collect reference IDs
    const distributorIds = uniqueIds(
      confirmations.map((c) => c.givenBy)
    );

    const attendanceIds = uniqueIds(
      confirmations.map((c) => c.attendanceId)
    );

    const eventIds = uniqueIds(
      confirmations.map((c) => c.eventId)
    );

    // 8. Fetch giver details from members collection
    const distributors = distributorIds.length
      ? await db
          .collection("members")
          .find({
            _id: { $in: distributorIds },
          })
          .project({
            name: 1,
            mobile: 1,
            email: 1,
          })
          .toArray()
      : [];

    const distributorMap = mapById(distributors);

    // 9. Fetch attendance records
    const attendanceRecords = attendanceIds.length
      ? await db
          .collection("attendance")
          .find({
            _id: { $in: attendanceIds },
          })
          .toArray()
      : [];

    const attendanceMap = mapById(attendanceRecords);

    // 10. Fetch clubs referenced by attendance.
    // Do not filter by ACTIVE: historical clubs may be inactive.
    const clubIds = uniqueIds(
      attendanceRecords.map((attendance) => attendance.clubId)
    );

    const clubRecords = clubIds.length
      ? await db
          .collection("clubs")
          .find({
            _id: { $in: clubIds },
          })
          .project({
            name: 1,
            city: 1,
            area: 1,
            status: 1,
            location: 1,
          })
          .toArray()
      : [];

    const clubMap = mapById(clubRecords);

    // 11. Fetch events
    const eventRecords = eventIds.length
      ? await db
          .collection("events")
          .find({
            _id: { $in: eventIds },
          })
          .toArray()
      : [];

    const eventMap = mapById(eventRecords);

    // 12. Build one result per member
    let resultMembers = memberRows.map(({ member, membership }) => {
      let benefits = BENEFITS
        .filter(
          (benefit) =>
            membership.firstMembershipBenefits?.[benefit.key] === true
        )
        .map((benefit) => {
          const confirmationKey =
            `${member._id}_${benefit.key}`;

          const confirmation =
            confirmationMap.get(confirmationKey) || null;

          const legacyReceipt =
            member.benefitReceipts?.[benefit.key] || null;

          const isConfirmed = Boolean(confirmation);

          const isLegacyGiven =
            !confirmation &&
            legacyReceipt?.received === true;

          const isGiven = isConfirmed || isLegacyGiven;

          const attendance = confirmation?.attendanceId
            ? attendanceMap.get(
                String(confirmation.attendanceId)
              )
            : null;

          const club = attendance?.clubId
            ? clubMap.get(String(attendance.clubId))
            : null;

          const event = confirmation?.eventId
            ? eventMap.get(String(confirmation.eventId))
            : null;

          const giver = confirmation?.givenBy
            ? distributorMap.get(String(confirmation.givenBy))
            : null;

          return {
            benefit: benefit.key,
            label: benefit.label,

            status: isGiven ? "GIVEN" : "PENDING",

            givenAt:
              confirmation?.givenAt ||
              confirmation?.confirmedAt ||
              legacyReceipt?.confirmedAt ||
              null,

            confirmedAt:
              confirmation?.confirmedAt ||
              legacyReceipt?.confirmedAt ||
              null,

            givenBy: giver
              ? {
                  _id: giver._id,
                  name: giver.name || "",
                  mobile: giver.mobile || "",
                  email: giver.email || "",
                }
              : null,

            club: club
              ? {
                  _id: club._id,
                  name: club.name || "",
                  city: club.city || "",
                  area: club.area || "",
                  status: club.status || "",
                  location: club.location || "",
                }
              : null,

            event: event
              ? {
                  _id: event._id,
                  name: event.name || "",
                }
              : null,

            attendanceId:
              attendance?._id ||
              confirmation?.attendanceId ||
              null,

            confirmationId: confirmation?._id || null,

            distributionSource: confirmation
              ? "BENEFIT_CONFIRMATION"
              : isLegacyGiven
                ? "LEGACY_RECEIPT"
                : null,
          };
        });

      // Club filter applies to distributions at that club.
      if (clubId) {
        benefits = benefits.filter(
          (benefit) =>
            benefit.club &&
            String(benefit.club._id) === clubId
        );
      }

      const totalBenefits = benefits.length;

      const givenBenefits = benefits.filter(
        (benefit) => benefit.status === "GIVEN"
      ).length;

      const pendingBenefits =
        totalBenefits - givenBenefits;

      return {
        _id: member._id,

        member: {
          _id: member._id,
          name: member.name || "",
          mobile: member.mobile || "",
          email: member.email || "",
          city: member.city || "",
          referralCode: member.referralCode || "",
          image: member.image || "",
          profile: {
            tshirtSize: member.profile?.tshirtSize || "",
          },
        },

        membership: {
          _id: membership._id,
          plan: membership.plan || "",
          amount: membership.amount || 0,
          status: membership.status || "",
          startDate: membership.startDate || null,
          endDate: membership.endDate || null,
        },

        benefits,

        totalBenefits,
        givenBenefits,
        pendingBenefits,
      };
    });

    // Remove members with no benefits after club filter.
    resultMembers = resultMembers.filter(
      (member) => member.totalBenefits > 0
    );

    // 13. Status filter
    if (status === "given") {
      resultMembers = resultMembers.filter(
        (member) => member.pendingBenefits === 0
      );
    }

    if (status === "pending") {
      resultMembers = resultMembers.filter(
        (member) => member.pendingBenefits > 0
      );
    }

    // 14. Calculate statistics before pagination
    const stats = emptyStats();

    stats.totalMembers = resultMembers.length;

    const benefitStatsMap = new Map(
      stats.benefitStats.map((item) => [item._id, item])
    );

    for (const member of resultMembers) {
      for (const benefit of member.benefits) {
        stats.totalBenefits++;

        const item = benefitStatsMap.get(benefit.benefit);
        if (!item) continue;

        item.total++;

        if (benefit.status === "GIVEN") {
          stats.given++;
          item.given++;
        } else {
          stats.pending++;
          item.pending++;
        }
      }
    }

    // 15. Sort and paginate
    resultMembers.sort((a, b) =>
      (a.member.name || "").localeCompare(b.member.name || "")
    );

    const total = resultMembers.length;

    const paginatedMembers = resultMembers.slice(
      (page - 1) * limit,
      page * limit
    );

    // 16. Return all clubs, including inactive clubs.
    const clubs = await db
      .collection("clubs")
      .find({})
      .project({
        name: 1,
        city: 1,
        area: 1,
        status: 1,
      })
      .sort({
        city: 1,
        name: 1,
      })
      .toArray();

    return NextResponse.json({
      success: true,
      benefits: paginatedMembers,
      stats,
      clubs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error(
      "FIRST MEMBERSHIP BENEFITS API ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch first membership benefits",
        error:
          process.env.NODE_ENV === "development"
            ? error.message
            : undefined,
      },
      { status: 500 }
    );
  }
}
