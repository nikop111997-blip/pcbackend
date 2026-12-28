import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phoneKey = (v) => String(v || "").replace(/\D/g, "").slice(-10);
const emailKey = (v) => String(v || "").trim().toLowerCase();

export async function GET(request) {
  try {
    const session = await auth();
    if (session?.user?.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page"), 10) || 1);
    const limit = 20;
    const status = searchParams.get("status") || "all";
    const search = (searchParams.get("search") || "").trim();

    const filter = {};
    if (status !== "all") filter.status = status;
    if (search) {
      const regex = { $regex: escapeRegex(search), $options: "i" };
      filter.$or = [
        "txnId", "productName", "customer.firstName",
        "customer.lastName", "customer.email", "customer.phone",
      ].map((field) => ({ [field]: regex }));
    }

    const db = await getDB();
    const col = db.collection("payments");

    const [rows, total, revenue] = await Promise.all([
      col.find(filter, { projection: { verificationResponse: 0, checkoutUrl: 0 } })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      col.countDocuments(filter),
      col.aggregate([
        { $match: { $and: [filter, { status: "success" }] } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]).toArray(),
    ]);

    // Find members by memberId, phone or email
    const ids = rows
      .map((p) => String(p.memberId || ""))
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));
    const phones = rows.map((p) => phoneKey(p.customer?.phone)).filter(Boolean);
    const emails = rows.map((p) => emailKey(p.customer?.email)).filter(Boolean);

    const members = rows.length
      ? await db.collection("members").find(
          { $or: [{ _id: { $in: ids } }, { mobile: { $in: phones } }, { email: { $in: emails } }] },
          { projection: { name: 1, email: 1, mobile: 1, city: 1, isActive: 1 } }
        ).toArray()
      : [];

    const matched = rows.map((p) => {
      if (p.memberId) {
        const member = members.find((m) => String(m._id) === String(p.memberId));
        return { member, matchedBy: "member ID" };
      }
      const phone = phoneKey(p.customer?.phone);
      let member = phone && members.find((m) => phoneKey(m.mobile) === phone);
      if (member) return { member, matchedBy: "mobile" };
      const email = emailKey(p.customer?.email);
      member = email && members.find((m) => emailKey(m.email) === email);
      return { member, matchedBy: "email" };
    });

    const memberIds = matched.flatMap(({ member }) => (member ? [member._id] : []));
    const memberships = memberIds.length
      ? await db.collection("memberships")
          .find({ memberId: { $in: memberIds } })
          .sort({ createdAt: -1 })
          .toArray()
      : [];

    const clubIds = memberships.map((m) => m.clubId).filter(Boolean);
    const clubs = clubIds.length
      ? await db.collection("clubs")
          .find({ _id: { $in: clubIds } }, { projection: { name: 1 } })
          .toArray()
      : [];

    const now = new Date();
    const payments = rows.map((p, i) => {
      const { member, matchedBy } = matched[i];
      const own = member
        ? memberships.filter((m) => String(m.memberId) === String(member._id))
        : [];
      // Active and unexpired first, otherwise the latest
      const ms =
        own.find((m) => m.status === "ACTIVE" && (!m.endDate || m.endDate > now)) || own[0];

      return {
        ...p,
        member: member ? { ...member, matchedBy } : null,
        membership: ms
          ? {
              plan: ms.plan,
              status: ms.status === "ACTIVE" && ms.endDate && ms.endDate <= now ? "EXPIRED" : ms.status,
              endDate: ms.endDate || null,
              clubName: clubs.find((c) => String(c._id) === String(ms.clubId))?.name || null,
            }
          : null,
      };
    });

    return NextResponse.json({
      payments,
      total,
      totalPages: Math.ceil(total / limit),
      revenue: revenue[0]?.total || 0,
    });
  } catch (error) {
    console.error("GET PAYMENTS ERROR:", error);
    return NextResponse.json({ message: "Failed to load payments." }, { status: 500 });
  }
}