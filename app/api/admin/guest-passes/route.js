import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { ObjectId } from "mongodb";
import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

const STATUSES = ["INVITED", "REGISTERED", "ATTENDED", "CONVERTED", "CANCELLED"];
const adminOnly = (s) => s?.user && String(s.user.role || "").toUpperCase() === "ADMIN";

export async function GET(request) {
  try {
    const session = await auth();
    if (!adminOnly(session)) return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });

    const db = await getDB();
    const p = new URL(request.url).searchParams;
    const search = (p.get("search") || "").trim().slice(0, 100);
    const status = (p.get("status") || "ALL").toUpperCase();
    const memberId = p.get("memberId");
    const includeMembers = p.get("includeMembers") === "true";
    const page = Math.max(1, Number(p.get("page")) || 1);
    const limit = Math.min(100, Math.max(1, Number(p.get("limit")) || 20));

    if (memberId && !ObjectId.isValid(memberId)) return NextResponse.json({ success: false, message: "Invalid member ID" }, { status: 400 });
    if (status !== "ALL" && !STATUSES.includes(status)) return NextResponse.json({ success: false, message: "Invalid status" }, { status: 400 });

    const match = {};
    if (status !== "ALL") match.status = status;
    if (memberId) match.$or = [{ inviterMemberId: new ObjectId(memberId) }, { memberId: new ObjectId(memberId) }];

    const pipeline = [
      { $match: match },
      { $set: { _inviterId: { $ifNull: ["$inviterMemberId", "$memberId"] } } },
      { $lookup: { from: "members", localField: "_inviterId", foreignField: "_id", as: "_inviter" } },
      { $unwind: { path: "$_inviter", preserveNullAndEmptyArrays: true } },
    ];
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = { $regex: escaped, $options: "i" };
      pipeline.push({ $match: { $or: [
        { inviteToken: regex }, { guestName: regex }, { guestEmail: regex }, { guestMobile: regex },
        { "guest.name": regex }, { "guest.email": regex }, { "guest.mobile": regex },
        { "_inviter.name": regex }, { "_inviter.email": regex }, { "_inviter.mobile": regex },
      ] } });
    }

    const [countRows, invites, members] = await Promise.all([
      db.collection("guest_invites").aggregate([...pipeline, { $count: "total" }]).toArray(),
      db.collection("guest_invites").aggregate([...pipeline,
        { $sort: { createdAt: -1, _id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit },
        { $project: {
          _id: 1, inviterMemberId: { $ifNull: ["$inviterMemberId", "$memberId"] },
          guestUserId: 1, guestName: { $ifNull: ["$guestName", "$guest.name"] },
          guestEmail: { $ifNull: ["$guestEmail", "$guest.email"] }, guestMobile: { $ifNull: ["$guestMobile", "$guest.mobile"] },
          eventId: 1, eventName: 1, registrationId: 1, referralId: 1, inviteToken: 1, status: 1,
          createdAt: 1, updatedAt: 1, registeredAt: 1, attendedAt: 1, convertedAt: 1,
          inviterName: { $ifNull: ["$_inviter.name", "$_inviter.fullName"] }, inviterEmail: "$_inviter.email", inviterMobile: "$_inviter.mobile",
        } },
      ]).toArray(),
      includeMembers ? db.collection("members").find({ isActive: { $ne: false } }, { projection: { name: 1, fullName: 1, email: 1, mobile: 1 } }).sort({ name: 1 }).limit(1000).toArray() : Promise.resolve(null),
    ]);

    const origin = new URL(request.url).origin;
    const total = countRows[0]?.total || 0;
    return NextResponse.json({
      success: true,
      invites: invites.map((i) => ({
        ...i, _id: i._id.toString(), inviterMemberId: i.inviterMemberId?.toString?.() || null,
        guestUserId: i.guestUserId?.toString?.() || null, eventId: i.eventId?.toString?.() || null,
        registrationId: i.registrationId?.toString?.() || null, referralId: i.referralId?.toString?.() || null,
        inviteUrl: i.inviteToken ? `${origin}/guest-invite/${encodeURIComponent(i.inviteToken)}` : null,
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      ...(members ? { members: members.map((m) => ({ _id: m._id.toString(), name: m.name || m.fullName || "Unnamed member", email: m.email || "", mobile: m.mobile || "" })) } : {}),
    });
  } catch (error) {
    console.error("GET GUEST INVITES ERROR:", error);
    return NextResponse.json({ success: false, message: "Failed to fetch guest invites" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const session = await auth();
    if (!adminOnly(session)) return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const inviterId = String(body.inviterMemberId || body.memberId || "");
    const guestName = String(body.guestName || "").trim();
    const guestEmail = String(body.guestEmail || "").trim().toLowerCase();
    const guestMobile = String(body.guestMobile || "").replace(/\D/g, "");
    const eventId = body.eventId ? String(body.eventId) : "";

    if (!ObjectId.isValid(inviterId)) return NextResponse.json({ success: false, message: "Choose the inviting member" }, { status: 400 });
    if (!guestName) return NextResponse.json({ success: false, message: "Guest name is required" }, { status: 400 });
    if (!guestEmail && !guestMobile) return NextResponse.json({ success: false, message: "Enter a guest mobile number or email" }, { status: 400 });
    if (guestMobile && !/^[0-9]{10}$/.test(guestMobile)) return NextResponse.json({ success: false, message: "Enter a valid 10-digit mobile number" }, { status: 400 });
    if (eventId && !ObjectId.isValid(eventId)) return NextResponse.json({ success: false, message: "Invalid event ID" }, { status: 400 });

    const db = await getDB();
    const inviterMemberId = new ObjectId(inviterId);
    const inviter = await db.collection("members").findOne({ _id: inviterMemberId });
    if (!inviter) return NextResponse.json({ success: false, message: "Inviting member not found" }, { status: 404 });

    const event = eventId ? await db.collection("events").findOne({ _id: new ObjectId(eventId) }) : null;
    if (eventId && !event) return NextResponse.json({ success: false, message: "Event not found" }, { status: 404 });

    const now = new Date();
    const inviteToken = randomUUID();
    const invite = {
      inviterMemberId, guestUserId: null, guestName, guestEmail: guestEmail || null, guestMobile: guestMobile || null,
      eventId: event?._id || null, eventName: event?.name || null, registrationId: null, referralId: null,
      inviteToken, status: "INVITED", createdAt: now, updatedAt: now, registeredAt: null, attendedAt: null, convertedAt: null,
      createdBy: session.user.id || session.user._id || null,
    };
    const inserted = await db.collection("guest_invites").insertOne(invite);
    const origin = new URL(request.url).origin;
    return NextResponse.json({ success: true, message: "Guest invite created successfully", invite: {
      ...invite, _id: inserted.insertedId.toString(), inviterMemberId: inviterMemberId.toString(),
      inviterName: inviter.name || inviter.fullName || "Unnamed member",
      inviteUrl: `${origin}/guest-invite/${encodeURIComponent(inviteToken)}`,
    } }, { status: 201 });
  } catch (error) {
    console.error("CREATE GUEST INVITE ERROR:", error);
    return NextResponse.json({ success: false, message: "Failed to create guest invite" }, { status: 500 });
  }
}
