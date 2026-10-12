
import { NextResponse } from "next/server";
import { getDB } from "@/lib/db";
import { auth } from "@/lib/auth";

function isAdmin(session) {
  return session?.user?.role === "ADMIN";
}

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

export async function GET() {
  try {
    const session = await auth();

    if (!isAdmin(session)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const db = await getDB();

    const clubs = await db
      .collection("clubs")
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json({
      success: true,
      clubs: clubs.map((club) => ({
        ...club,
        _id: club._id.toString(),
        isCharterMembershipAvailable:
          club.isCharterMembershipAvailable === true,
      })),
    });
  } catch (error) {
    console.error("GET CLUBS ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch clubs" },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const session = await auth();

    if (!isAdmin(session)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const body = await request.json();

    const name = clean(body.name);
    const city = clean(body.city);
    const area = clean(body.area);
    const location = clean(body.location);

    if (!name || !city || !area || !location) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Club name, city, area, and location are required",
        },
        { status: 400 }
      );
    }

    if (
      body.isCharterMembershipAvailable !== undefined &&
      typeof body.isCharterMembershipAvailable !== "boolean"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid Charter Membership availability value",
        },
        { status: 400 }
      );
    }

    const db = await getDB();
    const now = new Date();

    const club = {
      name,
      city,
      area,
      location,
      status: "INACTIVE",
      isCharterMembershipAvailable:
        body.isCharterMembershipAvailable === true,
      superCoachId: null,
      createdBy: session.user.id,
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection("clubs").insertOne(club);

    return NextResponse.json(
      {
        success: true,
        message: "Club created successfully",
        club: {
          ...club,
          _id: result.insertedId.toString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("CREATE CLUB ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to create club" },
      { status: 500 }
    );
  }
}