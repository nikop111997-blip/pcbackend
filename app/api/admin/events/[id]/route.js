import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

const ALLOWED_STATUSES = [
  "DRAFT",
  "PUBLISHED",
  "CANCELLED",
  "COMPLETED",
];

const ACTIVE_REGISTRATION_STATUSES = [
  "REGISTERED",
  "ATTENDED",
];

const ACTIVE_GUEST_STATUSES = [
  "RESERVED",
  "ATTENDED",
];

function serializeEvent(event, club = null) {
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
    createdBy: event.createdBy?.toString?.() || null,
  };
}

async function getEventStats(db, eventId, capacity = 0) {
  const [
    memberRegistrations,
    guestReservations,
    attendedMembers,
    attendedGuests,
  ] = await Promise.all([
    db.collection("event_registrations").countDocuments({
      eventId,
      status: { $in: ACTIVE_REGISTRATION_STATUSES },
    }),

    db.collection("event_registrations").countDocuments({
      eventId,
      status: { $in: ACTIVE_REGISTRATION_STATUSES },
      "guest.enabled": true,
      "guest.status": { $in: ACTIVE_GUEST_STATUSES },
    }),

    db.collection("attendance").countDocuments({
      eventId,
      type: "EVENT",
      status: "PRESENT",
    }),

    db.collection("attendance").countDocuments({
      eventId,
      type: "GUEST_PASS",
      status: "PRESENT",
    }),
  ]);

  const registeredCount =
    memberRegistrations + guestReservations;

  const attendedCount =
    attendedMembers + attendedGuests;

  return {
    memberRegistrations,
    guestReservations,
    registeredCount,
    availableCount: Math.max(
      Number(capacity || 0) - registeredCount,
      0
    ),
    attendedMembers,
    attendedGuests,
    attendedCount,
  };
}

async function getEventClub(db, event) {
  if (!event.clubId) {
    return null;
  }

  return db.collection("clubs").findOne(
    { _id: event.clubId },
    { projection: { name: 1 } }
  );
}

/*
 * GET
 * /api/admin/events/[id]
 */
export async function GET(request, { params }) {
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
          message: "Invalid event ID.",
        },
        { status: 400 }
      );
    }

    const db = await getDB();

    const event = await db.collection("events").findOne({
      _id: new ObjectId(id),
    });

    if (!event) {
      return NextResponse.json(
        {
          success: false,
          message: "Event not found.",
        },
        { status: 404 }
      );
    }

    const [club, stats] = await Promise.all([
      getEventClub(db, event),
      getEventStats(
        db,
        event._id,
        Number(event.capacity || 0)
      ),
    ]);

    return NextResponse.json({
      success: true,
      event: {
        ...serializeEvent(event, club),
        capacity: Number(event.capacity || 0),
        ...stats,
      },
    });
  } catch (error) {
    console.error("ADMIN EVENT GET ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch event.",
      },
      { status: 500 }
    );
  }
}

/*
 * PATCH
 * /api/admin/events/[id]
 */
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
          message: "Invalid event ID.",
        },
        { status: 400 }
      );
    }

    const db = await getDB();

    const eventsCollection = db.collection("events");
    const clubsCollection = db.collection("clubs");

    const eventId = new ObjectId(id);

    const existingEvent = await eventsCollection.findOne({
      _id: eventId,
    });

    if (!existingEvent) {
      return NextResponse.json(
        {
          success: false,
          message: "Event not found.",
        },
        { status: 404 }
      );
    }

    const body = await request.json();
    const update = {};

    if (body.name !== undefined) {
      const name = body.name?.toString().trim() || "";

      if (!name) {
        return NextResponse.json(
          {
            success: false,
            message: "Event name cannot be empty.",
          },
          { status: 400 }
        );
      }

      update.name = name;
    }

    if (body.description !== undefined) {
      update.description =
        body.description?.toString().trim() || "";
    }

    if (body.date !== undefined) {
      const date = body.date?.toString().trim() || "";

      if (!date) {
        return NextResponse.json(
          {
            success: false,
            message: "Event date cannot be empty.",
          },
          { status: 400 }
        );
      }

      update.date = date;
    }

    if (body.startTime !== undefined) {
      const startTime =
        body.startTime?.toString().trim() || "";

      if (!startTime) {
        return NextResponse.json(
          {
            success: false,
            message: "Start time cannot be empty.",
          },
          { status: 400 }
        );
      }

      update.startTime = startTime;
    }

    if (body.endTime !== undefined) {
      const endTime =
        body.endTime?.toString().trim() || "";

      if (!endTime) {
        return NextResponse.json(
          {
            success: false,
            message: "End time cannot be empty.",
          },
          { status: 400 }
        );
      }

      update.endTime = endTime;
    }

    if (body.location !== undefined) {
      const location =
        body.location?.toString().trim() || "";

      if (!location) {
        return NextResponse.json(
          {
            success: false,
            message: "Event location cannot be empty.",
          },
          { status: 400 }
        );
      }

      update.location = location;
    }

    /*
     * Update associated club.
     * Send clubId as a string from the frontend.
     */
    if (body.clubId !== undefined) {
      const clubId = body.clubId?.toString().trim() || "";

      if (!ObjectId.isValid(clubId)) {
        return NextResponse.json(
          {
            success: false,
            message: "A valid club is required.",
          },
          { status: 400 }
        );
      }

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

      update.clubId = clubObjectId;
    }

    /*
     * Validate capacity against occupied seats.
     */
    if (body.capacity !== undefined) {
      const capacity = Number(body.capacity);

      if (!Number.isInteger(capacity) || capacity <= 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Capacity must be a positive number.",
          },
          { status: 400 }
        );
      }

      const stats = await getEventStats(
        db,
        eventId,
        Number(existingEvent.capacity || 0)
      );

      if (capacity < stats.registeredCount) {
        return NextResponse.json(
          {
            success: false,
            message: `Capacity cannot be lower than current occupied seats (${stats.registeredCount}).`,
            occupied: stats.registeredCount,
          },
          { status: 400 }
        );
      }

      update.capacity = capacity;
    }

    if (body.status !== undefined) {
      if (!ALLOWED_STATUSES.includes(body.status)) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid event status.",
          },
          { status: 400 }
        );
      }

      update.status = body.status;
    }

    update.updatedAt = new Date();

    await eventsCollection.updateOne(
      { _id: eventId },
      { $set: update }
    );

    const updatedEvent = await eventsCollection.findOne({
      _id: eventId,
    });

    const [club, stats] = await Promise.all([
      getEventClub(db, updatedEvent),
      getEventStats(
        db,
        eventId,
        Number(updatedEvent.capacity || 0)
      ),
    ]);

    return NextResponse.json({
      success: true,
      message: "Event updated successfully.",
      event: {
        ...serializeEvent(updatedEvent, club),
        capacity: Number(updatedEvent.capacity || 0),
        ...stats,
      },
    });
  } catch (error) {
    console.error("ADMIN EVENT UPDATE ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update event.",
      },
      { status: 500 }
    );
  }
}

/*
 * DELETE
 * /api/admin/events/[id]
 *
 * Soft delete = CANCELLED
 */
export async function DELETE(request, { params }) {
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
          message: "Invalid event ID.",
        },
        { status: 400 }
      );
    }

    const db = await getDB();

    const result = await db.collection("events").updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          status: "CANCELLED",
          updatedAt: new Date(),
        },
      }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Event not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Event cancelled successfully.",
    });
  } catch (error) {
    console.error("ADMIN EVENT DELETE ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to cancel event.",
      },
      { status: 500 }
    );
  }
}