import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

export const dynamic = "force-dynamic";

const PLANS = {
  PURPLE_MEMBERSHIP: {
    firstAmount: 1499,
    renewalAmount: 999,
    durationMonths: 1,
  },
  CHARTER_MEMBERSHIP: {
    amount: 15999,
    durationYears: 1,
  },
};

const MAX_CHARTER_MEMBERS_PER_CLUB = 25;

const HISTORY_PLANS = [
  "PURPLE_MEMBERSHIP",
  "CHARTER_MEMBERSHIP",
];

function errorResponse(message, status = 400) {
  return NextResponse.json(
    { success: false, message },
    { status }
  );
}

function serializeMembership(item) {
  if (!item) return null;

  return {
    ...item,
    _id: item._id?.toString(),
    memberId: item.memberId?.toString(),
    clubId: item.clubId?.toString(),
  };
}

/**
 * Memberships without an endDate are treated as valid legacy
 * memberships until their status is explicitly changed.
 *
 * New memberships always receive an endDate.
 */
function validMembershipQuery(now = new Date()) {
  return {
    status: "ACTIVE",
    $or: [
      { endDate: { $gt: now } },
      { endDate: null },
      { endDate: { $exists: false } },
    ],
  };
}

async function getMembershipHistory(
  memberships,
  memberObjectId
) {
  return memberships
    .find({
      memberId: memberObjectId,
      $or: [
        { plan: { $in: HISTORY_PLANS } },
        { plan: { $exists: false } },
        { plan: null },
      ],
    })
    .sort({ createdAt: 1, _id: 1 })
    .toArray();
}

async function getEligibility(
  members,
  memberships,
  memberObjectId
) {
  const member = await members.findOne(
    { _id: memberObjectId },
    {
      projection: {
        firstMembershipBenefitsGrantedAt: 1,
      },
    }
  );

  const history = await getMembershipHistory(
    memberships,
    memberObjectId
  );

  const hasBenefitMarker = Boolean(
    member?.firstMembershipBenefitsGrantedAt
  );

  return {
    isFirstMembership:
      history.length === 0 && !hasBenefitMarker,
    previousMembershipCount: history.length,
  };
}

/**
 * GET /api/admin/memberships
 *
 * Optional query parameters:
 * status=all
 * search=
 * page=1
 * limit=20
 * memberId=...
 */
export async function GET(request) {
  try {
    const session = await auth();

    if (
      !session?.user ||
      session.user.role !== "ADMIN"
    ) {
      return errorResponse("Unauthorized.", 401);
    }

    const { searchParams } = new URL(request.url);

    const search = searchParams.get("search")?.trim() || "";
    const status = searchParams.get("status") || "all";
    const memberId = searchParams.get("memberId");

    const parsedPage = Number.parseInt(
      searchParams.get("page") || "1",
      10
    );

    const parsedLimit = Number.parseInt(
      searchParams.get("limit") || "20",
      10
    );

    const page =
      Number.isFinite(parsedPage) && parsedPage > 0
        ? parsedPage
        : 1;

    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 100)
        : 20;

    const db = await getDB();

    const memberships = db.collection("memberships");
    const members = db.collection("members");
    const clubs = db.collection("clubs");

    let purpleMembershipInfo = null;

    if (memberId) {
      if (!ObjectId.isValid(memberId)) {
        return errorResponse("Invalid member ID.", 400);
      }

      const memberObjectId = new ObjectId(memberId);

      const member = await members.findOne({
        _id: memberObjectId,
      });

      if (!member) {
        return errorResponse("Member not found.", 404);
      }

      const eligibility = await getEligibility(
        members,
        memberships,
        memberObjectId
      );

      purpleMembershipInfo = {
        isFirstMembership: eligibility.isFirstMembership,
        amount: eligibility.isFirstMembership
          ? PLANS.PURPLE_MEMBERSHIP.firstAmount
          : PLANS.PURPLE_MEMBERSHIP.renewalAmount,
        previousMembershipCount:
          eligibility.previousMembershipCount,
      };
    }

    const query = {};

    if (status.toLowerCase() !== "all") {
      query.status = status.toUpperCase();
    }

    const allMemberships = await memberships
      .find(query)
      .sort({ createdAt: -1, _id: -1 })
      .toArray();

    const memberIds = [
      ...new Map(
        allMemberships
          .filter((item) => item.memberId)
          .map((item) => [
            item.memberId.toString(),
            item.memberId,
          ])
      ).values(),
    ];

    const memberList = memberIds.length
      ? await members
          .find({ _id: { $in: memberIds } })
          .project({
            name: 1,
            email: 1,
            mobile: 1,
            referralCode: 1,
          })
          .toArray()
      : [];

    const memberMap = new Map(
      memberList.map((member) => [
        member._id.toString(),
        member,
      ])
    );

    let results = allMemberships.map((membership) => {
      const member = memberMap.get(
        membership.memberId?.toString()
      );

      return {
        ...serializeMembership(membership),
        member: member
          ? {
              ...member,
              _id: member._id.toString(),
            }
          : null,
      };
    });

    if (search) {
      const term = search.toLowerCase();

      results = results.filter((item) => {
        const member = item.member || {};

        return [
          member.name,
          member.email,
          member.mobile,
          item.plan,
          item.status,
          item.clubId,
        ].some((value) =>
          String(value || "").toLowerCase().includes(term)
        );
      });
    }

    const total = results.length;

    const paginatedMemberships = results.slice(
      (page - 1) * limit,
      page * limit
    );

    const clubList = await clubs
      .find({})
      .sort({ name: 1 })
      .toArray();

    const charterClubs = await Promise.all(
      clubList.map(async (club) => {
        const charterMemberCount =
          await memberships.countDocuments({
            clubId: club._id,
            plan: "CHARTER_MEMBERSHIP",
            ...validMembershipQuery(),
          });

        const slotsRemaining = Math.max(
          0,
          MAX_CHARTER_MEMBERS_PER_CLUB -
            charterMemberCount
        );

        const available =
          club.isCharterMembershipAvailable === true &&
          slotsRemaining > 0;

        return {
          _id: club._id.toString(),
          name: club.name || "Unnamed Club",
          city: club.city || "",
          area: club.area || "",
          status: club.status || "INACTIVE",
          isCharterMembershipAvailable:
            club.isCharterMembershipAvailable === true,
          charterMemberCount,
          slotsRemaining,
          isAvailable: available,
        };
      })
    );

    return NextResponse.json({
      success: true,
      memberships: paginatedMemberships,
      charterClubs,
      ...(purpleMembershipInfo
        ? { purpleMembershipInfo }
        : {}),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("ADMIN MEMBERSHIPS GET ERROR:", error);

    return errorResponse(
      "Failed to fetch memberships.",
      500
    );
  }
}

/**
 * POST /api/admin/memberships
 *
 * Purple:
 * { memberId, plan: "PURPLE_MEMBERSHIP" }
 *
 * Charter:
 * {
 *   memberId,
 *   plan: "CHARTER_MEMBERSHIP",
 *   clubId
 * }
 */
export async function POST(request) {
  let db;
  let members;
  let memberships;
  let memberObjectId;
  let claimedBenefits = false;
  let benefitMembershipId = null;
  let deactivatedPurple = null;
  let createdMembershipId = null;

  try {
    const session = await auth();

    if (
      !session?.user ||
      session.user.role !== "ADMIN"
    ) {
      return errorResponse("Unauthorized.", 401);
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return errorResponse("Invalid JSON body.", 400);
    }

    const memberId = body?.memberId;
    const plan = body?.plan || "PURPLE_MEMBERSHIP";
    const clubId = body?.clubId;

    if (!memberId || !ObjectId.isValid(memberId)) {
      return errorResponse(
        "A valid member ID is required.",
        400
      );
    }

    if (!Object.hasOwn(PLANS, plan)) {
      return errorResponse("Invalid membership plan.", 400);
    }

    const isCharter = plan === "CHARTER_MEMBERSHIP";

    if (
      isCharter &&
      (!clubId || !ObjectId.isValid(clubId))
    ) {
      return errorResponse(
        "Select a valid club for Charter Membership.",
        400
      );
    }

    db = await getDB();

    members = db.collection("members");
    memberships = db.collection("memberships");

    const clubs = db.collection("clubs");

    memberObjectId = new ObjectId(memberId);

    const now = new Date();

    const member = await members.findOne({
      _id: memberObjectId,
    });

    if (!member) {
      return errorResponse("Member not found.", 404);
    }

    /*
     * Check current memberships using validity dates.
     * An ACTIVE record with an endDate in the past does
     * not count as a valid membership.
     */
    const activeMemberships = await memberships
      .find({
        memberId: memberObjectId,
        ...validMembershipQuery(now),
      })
      .toArray();

    const activePurple = activeMemberships.find(
      (item) =>
        item.plan === "PURPLE_MEMBERSHIP" ||
        !item.plan
    );

    const activeCharter = activeMemberships.find(
      (item) => item.plan === "CHARTER_MEMBERSHIP"
    );

    const otherActiveMembership = activeMemberships.find(
      (item) =>
        item.plan !== "PURPLE_MEMBERSHIP" &&
        item.plan !== "CHARTER_MEMBERSHIP" &&
        item.plan
    );

    /*
     * RULE 1:
     * A valid Purple Membership blocks another Purple
     * Membership. The admin must wait until it expires.
     */
    if (!isCharter && activePurple) {
      return errorResponse(
        "This member already has a valid Purple Membership. Another Purple Membership can be activated only after the current one expires.",
        409
      );
    }

    /*
     * RULE 2:
     * Do not allow duplicate Charter memberships or
     * memberships that conflict with other active plans.
     */
    if (activeCharter) {
      return errorResponse(
        "This member already has a valid Charter Membership.",
        409
      );
    }

    if (otherActiveMembership) {
      return errorResponse(
        "This member already has another valid active membership.",
        409
      );
    }

    /*
     * Charter is allowed to replace a valid Purple
     * Membership, so the upgrade is checked separately.
     */
    let club = null;

    if (isCharter) {
      club = await clubs.findOne({
        _id: new ObjectId(clubId),
      });

      if (!club) {
        return errorResponse(
          "Selected club was not found.",
          404
        );
      }

      if (club.isCharterMembershipAvailable !== true) {
        return errorResponse(
          "Charter Membership is not available for this club.",
          409
        );
      }

      const charterCount = await memberships.countDocuments({
        clubId: club._id,
        plan: "CHARTER_MEMBERSHIP",
        ...validMembershipQuery(now),
      });

      if (charterCount >= MAX_CHARTER_MEMBERS_PER_CLUB) {
        return errorResponse(
          "This club has reached its limit of 25 active Charter Members.",
          409
        );
      }
    }

    /*
     * Determine first-ever membership across BOTH plans.
     * A previous Purple membership means a Charter upgrade
     * must not grant the first-membership benefits again.
     */
    const eligibility = await getEligibility(
      members,
      memberships,
      memberObjectId
    );

    let isFirstMembership = eligibility.isFirstMembership;

    /*
     * Atomically claim the first-membership benefits on
     * the member document. This reduces the chance that
     * concurrent requests grant benefits twice.
     */
    const membershipId = new ObjectId();

    if (isFirstMembership) {
      const claimResult = await members.updateOne(
        {
          _id: memberObjectId,
          firstMembershipBenefitsGrantedAt: {
            $exists: false,
          },
        },
        {
          $set: {
            firstMembershipBenefitsGrantedAt: now,
            firstMembershipBenefitsPlan: plan,
            firstMembershipBenefitsMembershipId:
              membershipId,
            updatedAt: now,
          },
        }
      );

      claimedBenefits = claimResult.modifiedCount === 1;

      if (!claimedBenefits) {
        isFirstMembership = false;
      } else {
        benefitMembershipId = membershipId;
      }
    }

    const amount = isCharter
      ? PLANS.CHARTER_MEMBERSHIP.amount
      : isFirstMembership
        ? PLANS.PURPLE_MEMBERSHIP.firstAmount
        : PLANS.PURPLE_MEMBERSHIP.renewalAmount;

    /*
     * New Purple membership: one calendar month.
     * Charter membership: one calendar year.
     */
    const endDate = new Date(now);

    if (isCharter) {
      endDate.setFullYear(endDate.getFullYear() + 1);
    } else {
      endDate.setMonth(endDate.getMonth() + 1);
    }

    const membershipDocument = {
      _id: membershipId,
      memberId: memberObjectId,
      plan,
      amount,
      status: "ACTIVE",
      startDate: now,
      endDate,
      createdAt: now,
      updatedAt: now,
      isFirstMembership,

      firstMembershipBenefits: {
        tshirt: isFirstMembership,
        bodyAssessment: isFirstMembership,
      },

      purpleKit: {
        included: isFirstMembership,
        tshirt: false,
        shaker: false,
      },

      bodyAssessment: {
        included: isFirstMembership,
        completed: false,
        completedAt: null,
      },
    };

    if (isCharter) {
      membershipDocument.clubId = new ObjectId(clubId);

      membershipDocument.charterMembership = {
        maxPerClub: MAX_CHARTER_MEMBERS_PER_CLUB,
      };

      membershipDocument.isCommunityEventVolAccess = true;
    } else {
     
    }

    /*
     * For a Charter upgrade, deactivate the current valid
     * Purple Membership only after Charter validation.
     */
    if (isCharter && activePurple) {
      const updateResult = await memberships.updateOne(
        {
          _id: activePurple._id,
          memberId: memberObjectId,
          status: "ACTIVE",
          $or: [
            { endDate: { $gt: now } },
            { endDate: null },
            { endDate: { $exists: false } },
          ],
        },
        {
          $set: {
            status: "INACTIVE",
            endDate: now,
            updatedAt: now,
            upgradedAt: now,
            upgradedToPlan: "CHARTER_MEMBERSHIP",
          },
        }
      );

      if (updateResult.modifiedCount !== 1) {
        if (claimedBenefits) {
          await members.updateOne(
            {
              _id: memberObjectId,
              firstMembershipBenefitsMembershipId:
                benefitMembershipId,
            },
            {
              $unset: {
                firstMembershipBenefitsGrantedAt: "",
                firstMembershipBenefitsPlan: "",
                firstMembershipBenefitsMembershipId: "",
              },
            }
          );

          claimedBenefits = false;
        }

        return errorResponse(
          "The existing Purple Membership changed. Refresh and try again.",
          409
        );
      }

      deactivatedPurple = activePurple;
    }

    /*
     * Insert without MongoDB transactions.
     */
    try {
      await memberships.insertOne(membershipDocument);
      createdMembershipId = membershipId;
    } catch (insertError) {
      // Best-effort restore of the Purple membership.
      if (deactivatedPurple) {
        await memberships.updateOne(
          {
            _id: deactivatedPurple._id,
            memberId: memberObjectId,
            status: "INACTIVE",
            upgradedToPlan: "CHARTER_MEMBERSHIP",
          },
          {
            $set: {
              status: "ACTIVE",
              endDate: deactivatedPurple.endDate ?? null,
              updatedAt: new Date(),
            },
            $unset: {
              upgradedAt: "",
              upgradedToPlan: "",
            },
          }
        );
      }

      if (claimedBenefits) {
        await members.updateOne(
          {
            _id: memberObjectId,
            firstMembershipBenefitsMembershipId:
              benefitMembershipId,
          },
          {
            $unset: {
              firstMembershipBenefitsGrantedAt: "",
              firstMembershipBenefitsPlan: "",
              firstMembershipBenefitsMembershipId: "",
            },
          }
        );

        claimedBenefits = false;
      }

      throw insertError;
    }

    const benefitsText = isFirstMembership
      ? "First-membership T-shirt and body assessment included."
      : "First-membership benefits have already been used.";

    const message = isCharter
      ? `Charter Membership activated for ₹${amount.toLocaleString("en-IN")}/year. ${benefitsText}`
      : `Purple Membership activated for ₹${amount.toLocaleString("en-IN")} for one month. ${
          isFirstMembership
            ? "T-shirt and body assessment included."
            : "No additional T-shirt or body assessment is included."
        }`;

    return NextResponse.json(
      {
        success: true,
        message,
        membership: serializeMembership(membershipDocument),
        pricing: {
          plan,
          amount,
          durationMonths: isCharter ? null : 1,
          durationYears: isCharter ? 1 : null,
          isFirstMembership,
          firstMembershipBenefits: {
            tshirt: isFirstMembership,
            bodyAssessment: isFirstMembership,
          },
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("ADMIN MEMBERSHIPS POST ERROR:", error);

    /*
     * Best-effort cleanup if an error occurs after claiming
     * benefits but before the membership is created.
     */
    if (
      claimedBenefits &&
      !createdMembershipId &&
      members &&
      memberObjectId &&
      benefitMembershipId
    ) {
      try {
        await members.updateOne(
          {
            _id: memberObjectId,
            firstMembershipBenefitsMembershipId:
              benefitMembershipId,
          },
          {
            $unset: {
              firstMembershipBenefitsGrantedAt: "",
              firstMembershipBenefitsPlan: "",
              firstMembershipBenefitsMembershipId: "",
            },
          }
        );
      } catch (cleanupError) {
        console.error(
          "BENEFIT CLAIM CLEANUP ERROR:",
          cleanupError
        );
      }
    }

    return errorResponse(
      "Failed to create membership. Please try again.",
      500
    );
  }
}