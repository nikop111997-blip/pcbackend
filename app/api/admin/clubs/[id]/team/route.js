import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

const fail = (message, status, extra = {}) =>
  NextResponse.json({ success: false, message, ...extra }, { status });

export async function PATCH(request, { params }) {
  try {
    const session = await auth();

    if (session?.user?.role !== "ADMIN") {
      return fail("Unauthorized", 401);
    }

    const { id } = await params;

    if (!id || !ObjectId.isValid(id)) {
      return fail("Invalid club ID.", 400);
    }

    const { headSuperCoachId, coachIds } = await request.json();

    if (
      typeof headSuperCoachId !== "string" ||
      !ObjectId.isValid(headSuperCoachId)
    ) {
      return fail("Select a valid Super Coach as Head.", 400);
    }

    if (!Array.isArray(coachIds)) {
      return fail("Coach assignments must be an array.", 400);
    }

    if (coachIds.length > 5) {
      return fail("A club can have a maximum of five coaches.", 400);
    }

    if (
      coachIds.some(
        (coachId) =>
          typeof coachId !== "string" || !ObjectId.isValid(coachId)
      )
    ) {
      return fail("One or more coach IDs are invalid.", 400);
    }

    const uniqueCoachIds = [...new Set(coachIds)];

    if (uniqueCoachIds.length !== coachIds.length) {
      return fail("A coach cannot be assigned more than once.", 400);
    }

    if (uniqueCoachIds.includes(headSuperCoachId)) {
      return fail(
        "The Head Super Coach cannot also occupy a coach position.",
        400
      );
    }

    const db = await getDB();
    const clubObjectId = new ObjectId(id);

    const club = await db.collection("clubs").findOne({ _id: clubObjectId });

    if (!club) {
      return fail("Club not found.", 404);
    }

    const head = await db.collection("members").findOne({
      _id: new ObjectId(headSuperCoachId),
      role: "SUPERCOACH",
      isActive: { $ne: false },
    });

    if (!head) {
      return fail("The selected Head must be an active Super Coach.", 400);
    }

    // Validate coaches: role COACH, or an active Charter Coach membership.
    if (uniqueCoachIds.length > 0) {
      const coachObjectIds = uniqueCoachIds.map(
        (coachId) => new ObjectId(coachId)
      );
      const now = new Date();

      const charterIds = await db.collection("memberships").distinct("memberId", {
        memberId: { $in: coachObjectIds },
        plan: "CHARTER_COACH",
        status: "ACTIVE",
        startDate: { $not: { $gt: now } },
        $or: [{ endDate: null }, { endDate: { $gt: now } }],
      });

      const validCoachCount = await db.collection("members").countDocuments({
        _id: { $in: coachObjectIds },
        isActive: { $ne: false },
        role: { $ne: "SUPERCOACH" },
        $or: [{ role: "COACH" }, { _id: { $in: charterIds } }],
      });

      if (validCoachCount !== uniqueCoachIds.length) {
        return fail(
          "All assigned coaches must be active Coaches or Charter Coaches.",
          400
        );
      }
    }

    // Club documents store these IDs as strings.
    const selectedIds = [headSuperCoachId, ...uniqueCoachIds];

    const existingAssignments = await db
      .collection("clubs")
      .find({
        _id: { $ne: clubObjectId },
        $or: [
          { superCoachId: { $in: selectedIds } },
          { coachIds: { $in: selectedIds } },
        ],
      })
      .project({ name: 1, city: 1, superCoachId: 1, coachIds: 1 })
      .toArray();

    if (existingAssignments.length > 0) {
      const found = existingAssignments.flatMap((assigned) => {
        const clubInfo = {
          clubName: assigned.name || "Unnamed club",
          city: assigned.city || "",
        };
        const headId = String(assigned.superCoachId || "");
        const teamIds = Array.isArray(assigned.coachIds)
          ? assigned.coachIds.map(String)
          : [];

        return [
          ...(selectedIds.includes(headId)
            ? [{ memberId: headId, role: "SUPERCOACH", ...clubInfo }]
            : []),
          ...teamIds
            .filter((coachId) => selectedIds.includes(coachId))
            .map((coachId) => ({
              memberId: coachId,
              role: "COACH",
              ...clubInfo,
            })),
        ];
      });

      // Fetch all names in one query.
      const people = await db
        .collection("members")
        .find(
          { _id: { $in: found.map((item) => new ObjectId(item.memberId)) } },
          { projection: { name: 1 } }
        )
        .toArray();

      const names = new Map(
        people.map((person) => [person._id.toString(), person.name])
      );

      return fail(
        "One or more selected members are already assigned to another club. Remove those assignments before continuing.",
        409,
        {
          conflicts: found.map((item) => ({
            ...item,
            memberName: names.get(item.memberId) || "Unknown member",
          })),
        }
      );
    }

    // The submitted team replaces the current team.
    const result = await db.collection("clubs").updateOne(
      { _id: clubObjectId },
      {
        $set: {
          superCoachId: headSuperCoachId,
          coachIds: uniqueCoachIds,
          updatedAt: new Date(),
          teamUpdatedBy: session.user.id || session.user._id || null,
        },
      }
    );

    if (!result.matchedCount) {
      return fail("Club not found.", 404);
    }

    return NextResponse.json({
      success: true,
      message: "Club team updated successfully.",
      team: { superCoachId: headSuperCoachId, coachIds: uniqueCoachIds },
    });
  } catch (error) {
    console.error("UPDATE CLUB TEAM ERROR:", error);
    return fail("Failed to update the club team.", 500);
  }
}