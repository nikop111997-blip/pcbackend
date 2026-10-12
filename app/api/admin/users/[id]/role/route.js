import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

const ALLOWED_ROLES = [
  "USER",
  "COACH",
  "CHARTER_COACH",
  "SUPERCOACH",
];

export async function PATCH(request, { params }) {
  try {
    const session = await auth();

    if (session?.user?.role !== "ADMIN") {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid member ID.",
        },
        { status: 400 }
      );
    }

    const body = await request.json();
    const role = body?.role;

    if (!ALLOWED_ROLES.includes(role)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid member role.",
        },
        { status: 400 }
      );
    }

    const db = await getDB();
    const now = new Date();

    const result = await db.collection("members").updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          role,
          updatedAt: now,
          roleUpdatedAt: now,
          roleUpdatedBy:
            session.user.id || session.user._id || null,
        },
      }
    );

    if (!result.matchedCount) {
      return NextResponse.json(
        {
          success: false,
          message: "Member not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Member role updated to ${role.replaceAll("_", " ")}.`,
      member: {
        id,
        role,
      },
    });
  } catch (error) {
    console.error("UPDATE MEMBER ROLE ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update member role.",
      },
      { status: 500 }
    );
  }
}