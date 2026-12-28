import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

export async function GET() {
  try {
    const session = await auth();

    if (session?.user?.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const db = await getDB();
    const now = new Date();

    const [clubs, charterMemberships] = await Promise.all([
      db.collection("clubs").find({}).sort({ createdAt: -1 }).toArray(),

      // Active, unexpired Charter Coach memberships
      db.collection("memberships")
        .find(
          {
            plan: "CHARTER_COACH",
            status: "ACTIVE",
            startDate: { $not: { $gt: now } },
            $or: [{ endDate: null }, { endDate: { $gt: now } }],
          },
          { projection: { memberId: 1, clubId: 1 } }
        )
        .toArray(),
    ]);

    // memberId -> set of charter club ids
    const charterClubsByMember = new Map();

    for (const { memberId, clubId } of charterMemberships) {
      if (!memberId) continue;

      const key = String(memberId);

      if (!charterClubsByMember.has(key)) {
        charterClubsByMember.set(key, new Set());
      }

      if (clubId) charterClubsByMember.get(key).add(String(clubId));
    }

    const charterMemberIds = charterMemberships
      .map((membership) => membership.memberId)
      .filter(Boolean);

    const members = await db
      .collection("members")
      .find(
        {
          $or: [
            { role: { $in: ["SUPERCOACH", "COACH"] } },
            { _id: { $in: charterMemberIds } },
          ],
        },
        {
          projection: {
            name: 1,
            email: 1,
            mobile: 1,
            role: 1,
            isActive: 1,
          },
        }
      )
      .sort({ name: 1 })
      .toArray();

    const toPerson = (member, role) => ({
      _id: member._id.toString(),
      name: member.name || "Unnamed Member",
      email: member.email || "",
      mobile: member.mobile || "",
      role,
      isActive: member.isActive !== false,
      charterClubIds: [
        ...(charterClubsByMember.get(member._id.toString()) || []),
      ],
    });

    const superCoaches = [];
    const coaches = [];

    for (const member of members) {
      if (member.role === "SUPERCOACH") {
        superCoaches.push(toPerson(member, "SUPERCOACH"));
      } else if (charterClubsByMember.has(member._id.toString())) {
        coaches.push(toPerson(member, "CHARTER_COACH"));
      } else {
        coaches.push(toPerson(member, "COACH"));
      }
    }

    return NextResponse.json({
      success: true,
      clubs: clubs.map((club) => ({
        ...club,
        _id: club._id.toString(),
        superCoachId: club.superCoachId
          ? club.superCoachId.toString()
          : null,
        coachIds: Array.isArray(club.coachIds)
          ? club.coachIds.map(String)
          : [],
      })),
      superCoaches,
      coaches,
    });
  } catch (error) {
    console.error("GET CLUB OPERATIONS ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to load club operations." },
      { status: 500 }
    );
  }
}