import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

function roleOf(member) {
  const values = [
    member?.role,
    typeof member?.profile === "string" ? member.profile : member?.profile?.role,
    ...(Array.isArray(member?.roles) ? member.roles : []),
  ].filter(Boolean).map((value) => String(value).toUpperCase());

  return values.find((role) =>
    ["COACH", "CHARTER_COACH", "SUPERCOACH"].includes(role)
  ) || "";
}

export async function PATCH(request, { params }) {
  try {
    const session = await auth();

    if (!session?.user || String(session.user.role || "").toUpperCase() !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { id } = await params;
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ message: "Invalid member ID." }, { status: 400 });
    }

    const body = await request.json();
    const coachId = body?.coachId;
    const db = await getDB();
    const memberObjectId = new ObjectId(id);

    const member = await db.collection("members").findOne({ _id: memberObjectId });
    if (!member) {
      return NextResponse.json({ message: "Member not found." }, { status: 404 });
    }

    if (coachId === null || coachId === "") {
      await db.collection("members").updateOne(
        { _id: memberObjectId },
        { $unset: { assignedCoachId: "", coachId: "", assignedCoach: "" }, $set: { updatedAt: new Date() } }
      );
      return NextResponse.json({ message: "Coach assignment removed.", assignedCoach: null });
    }

    if (!ObjectId.isValid(String(coachId))) {
      return NextResponse.json({ message: "Invalid coach ID." }, { status: 400 });
    }

    const coachObjectId = new ObjectId(String(coachId));
    const coach = await db.collection("members").findOne({ _id: coachObjectId, isActive: { $ne: false } });

    if (!coach || !roleOf(coach)) {
      return NextResponse.json({ message: "Choose an active coach, charter coach, or supercoach." }, { status: 400 });
    }

    if (coachObjectId.equals(memberObjectId)) {
      return NextResponse.json({ message: "A member cannot be assigned as their own coach." }, { status: 400 });
    }

    await db.collection("members").updateOne(
      { _id: memberObjectId },
      {
        $set: {
          assignedCoachId: coachObjectId,
          coachId: coachObjectId,
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      message: "Coach assigned successfully.",
      assignedCoach: {
        _id: coachObjectId.toString(),
        name: coach.name || coach.fullName || "Unnamed coach",
        role: roleOf(coach),
      },
    });
  } catch (error) {
    console.error("ASSIGN MEMBER COACH ERROR:", error);
    return NextResponse.json({ message: "Unable to update coach assignment." }, { status: 500 });
  }
}
