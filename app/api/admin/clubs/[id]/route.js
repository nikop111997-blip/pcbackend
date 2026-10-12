
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDB } from "@/lib/db";
import { auth } from "@/lib/auth";
function isAdmin(session) {
  return session?.user?.role === "ADMIN";
}

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

export async function PATCH(request, { params }) {
  try {
    const session = await auth();

    if (!isAdmin(session)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const { id } = await params;

    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid club ID" },
        { status: 400 }
      );
    }

    const body = await request.json();
    const updates = { updatedAt: new Date() };

    if ("name" in body) {
      updates.name = clean(body.name);

      if (!updates.name) {
        return NextResponse.json(
          { success: false, message: "Club name is required" },
          { status: 400 }
        );
      }
    }

    if ("city" in body) {
      updates.city = clean(body.city);

      if (!updates.city) {
        return NextResponse.json(
          { success: false, message: "City is required" },
          { status: 400 }
        );
      }
    }

    if ("area" in body) {
      updates.area = clean(body.area);

      if (!updates.area) {
        return NextResponse.json(
          { success: false, message: "Area is required" },
          { status: 400 }
        );
      }
    }

    if ("location" in body) {
      updates.location = clean(body.location);

      if (!updates.location) {
        return NextResponse.json(
          { success: false, message: "Location is required" },
          { status: 400 }
        );
      }
    }

    if ("status" in body) {
      if (!["ACTIVE", "INACTIVE"].includes(body.status)) {
        return NextResponse.json(
          { success: false, message: "Invalid club status" },
          { status: 400 }
        );
      }

      updates.status = body.status;
    }

    if ("isCharterMembershipAvailable" in body) {
      if (typeof body.isCharterMembershipAvailable !== "boolean") {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid Charter Membership availability value",
          },
          { status: 400 }
        );
      }

      updates.isCharterMembershipAvailable =
        body.isCharterMembershipAvailable;
    }

    const db = await getDB();

    const result = await db.collection("clubs").updateOne(
      { _id: new ObjectId(id) },
      { $set: updates }
    );

    if (!result.matchedCount) {
      return NextResponse.json(
        { success: false, message: "Club not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Club updated successfully",
    });
  } catch (error) {
    console.error("UPDATE CLUB ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update club" },
      { status: 500 }
    );
  }
}

export async function DELETE(request, { params }) {
  try {
    const session = await auth();

    if (!isAdmin(session)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const { id } = await params;

    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid club ID" },
        { status: 400 }
      );
    }

    const db = await getDB();

    const result = await db.collection("clubs").deleteOne({
      _id: new ObjectId(id),
    });

    if (!result.deletedCount) {
      return NextResponse.json(
        { success: false, message: "Club not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Club deleted successfully",
    });
  } catch (error) {
    console.error("DELETE CLUB ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to delete club" },
      { status: 500 }
    );
  }
}