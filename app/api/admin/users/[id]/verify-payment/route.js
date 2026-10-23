
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { auth } from "@/lib/auth";
import { getDB } from "@/lib/db";

export async function PATCH(request, { params }) {
  try {
    const session = await auth();

    if (!session?.user || session.user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid user ID" },
        { status: 400 }
      );
    }

    const body = await request.json();

    if (body.action !== "verify") {
      return NextResponse.json(
        { success: false, message: "Invalid action" },
        { status: 400 }
      );
    }

    const db = await getDB();
    const members = db.collection("members");

    const member = await members.findOne({
      _id: new ObjectId(id),
    });

    if (!member) {
      return NextResponse.json(
        { success: false, message: "Member not found" },
        { status: 404 }
      );
    }

    // Don't modify legacy members without payment information.
    if (
      !member.paymentReference &&
      !member.paymentStatus
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "No payment details found. This member may be a legacy member.",
        },
        { status: 409 }
      );
    }

    if (!member.paymentReference) {
      return NextResponse.json(
        {
          success: false,
          message: "Payment reference is missing.",
        },
        { status: 400 }
      );
    }

    const now = new Date();

    await members.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          paymentStatus: "VERIFIED",
          registrationStatus: "ACTIVE",
          isActive: true,
          paymentVerifiedAt: now,
          updatedAt: now,
        },
      }
    );

    return NextResponse.json({
      success: true,
      message: "Payment verified and member activated.",
      user: {
        _id: id,
        paymentStatus: "VERIFIED",
        registrationStatus: "ACTIVE",
        isActive: true,
        paymentVerifiedAt: now,
      },
    });
  } catch (error) {
    console.error("Verify payment error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to verify payment.",
      },
      { status: 500 }
    );
  }
}
