import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

export async function GET(request) {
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

    const { searchParams } = new URL(request.url);

    const search = searchParams.get("search")?.trim() || "";
    const status = searchParams.get("status") || "ALL";
    const clubId = searchParams.get("clubId") || "";

    const page = Math.max(
      Number(searchParams.get("page") || 1),
      1
    );

    const limit = Math.min(
      Math.max(
        Number(searchParams.get("limit") || 10),
        1
      ),
      100
    );

    const skip = (page - 1) * limit;

    const db = await getDB();

    const eventsCollection = db.collection("events");
    const clubsCollection = db.collection("clubs");

    const eventQuery = {};

    if (status !== "ALL") {
      eventQuery.status = status;
    }

    if (clubId) {
      if (!ObjectId.isValid(clubId)) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid club ID.",
          },
          { status: 400 }
        );
      }

      eventQuery.clubId = new ObjectId(clubId);
    }

    if (search) {
      const searchRegex = {
        $regex: search,
        $options: "i",
      };

      eventQuery.$or = [
        { name: searchRegex },
        { location: searchRegex },
        { description: searchRegex },
      ];
    }

    const events = await eventsCollection
      .find(eventQuery)
      .sort({
        date: 1,
        createdAt: -1,
      })
      .skip(skip)
      .limit(limit)
      .toArray();

    const total = await eventsCollection.countDocuments(eventQuery);

    const result = await Promise.all(
      events.map(async (event) => {
        const eventId = event._id;

        const [
          memberRegistrations,
          guestReservations,
          attendedMembers,
          attendedGuests,
          club,
        ] = await Promise.all([
          // Member registrations
          db.collection("event_registrations").countDocuments({
            eventId,
            status: {
              $in: ["REGISTERED", "ATTENDED"],
            },
          }),

          // Guest reservations
          db.collection("event_registrations").countDocuments({
            eventId,
            status: {
              $in: ["REGISTERED", "ATTENDED"],
            },
            "guest.enabled": true,
            "guest.status": {
              $in: ["RESERVED", "ATTENDED"],
            },
          }),

          // Member attendance
          db.collection("attendance").countDocuments({
            eventId,
            type: "EVENT",
            status: "PRESENT",
          }),

          // Guest attendance
          db.collection("attendance").countDocuments({
            eventId,
            type: "GUEST_PASS",
            status: "PRESENT",
          }),

          // Associated club
          event.clubId
            ? clubsCollection.findOne(
                { _id: event.clubId },
                { projection: { name: 1 } }
              )
            : null,
        ]);

        const registeredCount =
          memberRegistrations + guestReservations;

        const capacity = Number(event.capacity || 0);

        const availableCount = Math.max(
          capacity - registeredCount,
          0
        );

        const attendedCount =
          attendedMembers + attendedGuests;

        return {
          ...event,

          _id: event._id.toString(),

          clubId: event.clubId?.toString() || null,

          club: club
            ? {
                _id: club._id.toString(),
                name: club.name || "",
              }
            : null,

          createdBy:
            event.createdBy?.toString?.() || null,

          capacity,
          memberRegistrations,
          guestReservations,
          registeredCount,
          availableCount,
          attendedMembers,
          attendedGuests,
          attendedCount,
        };
      })
    );

    return NextResponse.json({
      success: true,
      events: result,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("ADMIN EVENTS GET ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch events.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request) {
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

    const body = await request.json();

    const name = body?.name?.toString().trim() || "";
    const description =
      body?.description?.toString().trim() || "";
    const date = body?.date?.toString().trim() || "";
    const startTime =
      body?.startTime?.toString().trim() || "";
    const endTime =
      body?.endTime?.toString().trim() || "";
    const location =
      body?.location?.toString().trim() || "";

    const clubId = body?.clubId?.toString().trim() || "";

    const capacity = Number(body?.capacity);

    if (!name) {
      return NextResponse.json(
        {
          success: false,
          message: "Event name is required.",
        },
        { status: 400 }
      );
    }

    if (!date) {
      return NextResponse.json(
        {
          success: false,
          message: "Event date is required.",
        },
        { status: 400 }
      );
    }

    if (!startTime) {
      return NextResponse.json(
        {
          success: false,
          message: "Start time is required.",
        },
        { status: 400 }
      );
    }

    if (!endTime) {
      return NextResponse.json(
        {
          success: false,
          message: "End time is required.",
        },
        { status: 400 }
      );
    }

    if (!location) {
      return NextResponse.json(
        {
          success: false,
          message: "Event location is required.",
        },
        { status: 400 }
      );
    }

    if (!ObjectId.isValid(clubId)) {
      return NextResponse.json(
        {
          success: false,
          message: "A valid club is required for this event.",
        },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(capacity) ||
      capacity <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Capacity must be a positive number.",
        },
        { status: 400 }
      );
    }

    const db = await getDB();

    const clubsCollection = db.collection("clubs");

    const clubObjectId = new ObjectId(clubId);

    const club = await clubsCollection.findOne(
      { _id: clubObjectId },
      { projection: { name: 1 } }
    );

    if (!club) {
      return NextResponse.json(
        {
          success: false,
          message: "Selected club was not found.",
        },
        { status: 404 }
      );
    }

    const now = new Date();

    const event = {
      name,
      description,
      date,
      startTime,
      endTime,
      location,
      capacity,

      // Club associated with this event
      clubId: clubObjectId,

      status: "DRAFT",

      createdBy: new ObjectId(session.user.id),

      createdAt: now,
      updatedAt: now,
    };

    const result = await db
      .collection("events")
      .insertOne(event);

    return NextResponse.json(
      {
        success: true,
        message: "Event created successfully.",
        event: {
          ...event,
          _id: result.insertedId.toString(),
          clubId: clubObjectId.toString(),
          club: {
            _id: clubObjectId.toString(),
            name: club.name || "",
          },
          createdBy: session.user.id,
        },

        // Counts are derived.
        memberRegistrations: 0,
        guestReservations: 0,
        registeredCount: 0,
        availableCount: capacity,
        attendedMembers: 0,
        attendedGuests: 0,
        attendedCount: 0,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("ADMIN EVENT CREATE ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create event.",
      },
      { status: 500 }
    );
  }
}