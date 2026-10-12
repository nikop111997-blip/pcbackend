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

    const [clubs, members] = await Promise.all([
      db.collection("clubs")
        .find({})
        .sort({ createdAt: -1 })
        .toArray(),

      db.collection("members")
        .find(
          {
            role: {
              $in: ["SUPERCOACH", "COACH", "CHARTER_COACH"],
            },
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
        .toArray(),
    ]);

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

      superCoaches: members
        .filter((member) => member.role === "SUPERCOACH")
        .map((member) => ({
          _id: member._id.toString(),
          name: member.name || "Unnamed Member",
          email: member.email || "",
          mobile: member.mobile || "",
          role: member.role,
          isActive: member.isActive !== false,
        })),

      coaches: members
        .filter(
          (member) =>
            member.role === "COACH" ||
            member.role === "CHARTER_COACH"
        )
        .map((member) => ({
          _id: member._id.toString(),
          name: member.name || "Unnamed Member",
          email: member.email || "",
          mobile: member.mobile || "",
          role: member.role,
          isActive: member.isActive !== false,
        })),
    });
  } catch (error) {
    console.error("GET CLUB OPERATIONS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load club operations.",
      },
      { status: 500 }
    );
  }
}