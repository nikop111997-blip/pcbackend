import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

export async function PATCH(request, { params }) {
  try {
    const session = await auth();

    if (session?.user?.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid club ID." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { headSuperCoachId, coachIds } = body;

    if (
      typeof headSuperCoachId !== "string" ||
      !ObjectId.isValid(headSuperCoachId)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Select a valid Super Coach as Head.",
        },
        { status: 400 }
      );
    }

    if (!Array.isArray(coachIds)) {
      return NextResponse.json(
        {
          success: false,
          message: "Coach assignments must be an array.",
        },
        { status: 400 }
      );
    }

    if (coachIds.length > 5) {
      return NextResponse.json(
        {
          success: false,
          message: "A club can have a maximum of five coaches.",
        },
        { status: 400 }
      );
    }

    if (
      coachIds.some(
        (coachId) =>
          typeof coachId !== "string" ||
          !ObjectId.isValid(coachId)
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "One or more coach IDs are invalid.",
        },
        { status: 400 }
      );
    }

    // Prevent duplicate coach assignments.
    const uniqueCoachIds = [...new Set(coachIds)];

    if (uniqueCoachIds.length !== coachIds.length) {
      return NextResponse.json(
        {
          success: false,
          message: "A coach cannot be assigned more than once.",
        },
        { status: 400 }
      );
    }

    // Head Super Coach cannot also be a coach in this club.
    if (uniqueCoachIds.includes(headSuperCoachId)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "The Head Super Coach cannot also occupy a coach position.",
        },
        { status: 400 }
      );
    }

    const db = await getDB();
    const clubObjectId = new ObjectId(id);

    // Confirm the club exists.
    const club = await db.collection("clubs").findOne({
      _id: clubObjectId,
    });

    if (!club) {
      return NextResponse.json(
        { success: false, message: "Club not found." },
        { status: 404 }
      );
    }

    // Validate the Head Super Coach.
    const head = await db.collection("members").findOne({
      _id: new ObjectId(headSuperCoachId),
      role: "SUPERCOACH",
      isActive: { $ne: false },
    });

    if (!head) {
      return NextResponse.json(
        {
          success: false,
          message: "The selected Head must be an active Super Coach.",
        },
        { status: 400 }
      );
    }

    // Validate coaches.
    if (uniqueCoachIds.length > 0) {
      const validCoaches = await db
        .collection("members")
        .find({
          _id: {
            $in: uniqueCoachIds.map((coachId) => new ObjectId(coachId)),
          },
          role: { $in: ["COACH", "CHARTER_COACH"] },
          isActive: { $ne: false },
        })
        .toArray();

      if (validCoaches.length !== uniqueCoachIds.length) {
        return NextResponse.json(
          {
            success: false,
            message:
              "All assigned coaches must be active Coaches or Charter Coaches.",
          },
          { status: 400 }
        );
      }
    }

    /*
     * Check whether any selected person is already assigned
     * to another club as either:
     * - Head Super Coach: superCoachId
     * - Coach: coachIds
     *
     * Your club documents store these IDs as strings.
     */

    const selectedIds = [headSuperCoachId, ...uniqueCoachIds];

    const existingAssignments = await db
      .collection("clubs")
      .find({
        _id: { $ne: clubObjectId },
        $or: [
          {
            superCoachId: { $in: selectedIds },
          },
          {
            coachIds: { $in: selectedIds },
          },
        ],
      })
      .project({
        name: 1,
        city: 1,
        superCoachId: 1,
        coachIds: 1,
      })
      .toArray();

    if (existingAssignments.length > 0) {
      const conflicts = [];

      for (const assignedClub of existingAssignments) {
        const assignedHeadId = String(
          assignedClub.superCoachId || ""
        );

        if (selectedIds.includes(assignedHeadId)) {
          const member = await db.collection("members").findOne(
            { _id: new ObjectId(assignedHeadId) },
            { projection: { name: 1, mobile: 1 } }
          );

          conflicts.push({
            memberId: assignedHeadId,
            memberName: member?.name || "Unknown member",
            role: "SUPERCOACH",
            clubName: assignedClub.name || "Unnamed club",
            city: assignedClub.city || "",
          });
        }

        const assignedCoachIds = Array.isArray(assignedClub.coachIds)
          ? assignedClub.coachIds.map(String)
          : [];

        for (const coachId of assignedCoachIds) {
          if (!selectedIds.includes(coachId)) continue;

          const member = await db.collection("members").findOne(
            { _id: new ObjectId(coachId) },
            { projection: { name: 1, mobile: 1 } }
          );

          conflicts.push({
            memberId: coachId,
            memberName: member?.name || "Unknown member",
            role: "COACH",
            clubName: assignedClub.name || "Unnamed club",
            city: assignedClub.city || "",
          });
        }
      }

      // Remove duplicate conflict entries.
      const uniqueConflicts = [
        ...new Map(
          conflicts.map((conflict) => [
            `${conflict.memberId}-${conflict.clubName}-${conflict.role}`,
            conflict,
          ])
        ).values(),
      ];

      return NextResponse.json(
        {
          success: false,
          message:
            "One or more selected members are already assigned to another club. Remove those assignments before continuing.",
          conflicts: uniqueConflicts,
        },
        { status: 409 }
      );
    }

    /*
     * Also prevent someone already assigned to another position
     * within this club from being reassigned across roles.
     *
     * Since this is a full team update, the submitted team replaces
     * the current team. People omitted from the new team are removed.
     */

    const result = await db.collection("clubs").updateOne(
      { _id: clubObjectId },
      {
        $set: {
          superCoachId: headSuperCoachId,
          coachIds: uniqueCoachIds,
          updatedAt: new Date(),
          teamUpdatedBy:
            session.user.id || session.user._id || null,
        },
      }
    );

    if (!result.matchedCount) {
      return NextResponse.json(
        { success: false, message: "Club not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Club team updated successfully.",
      team: {
        superCoachId: headSuperCoachId,
        coachIds: uniqueCoachIds,
      },
    });
  } catch (error) {
    console.error("UPDATE CLUB TEAM ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update the club team.",
      },
      { status: 500 }
    );
  }
}