import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { User } from "@/lib/models/User";
import { mockStore } from "@/lib/db/mockStore";
import { getAuthUser } from "@/lib/auth/rbac";
import { signResetToken } from "@/lib/auth/jwt";
import { resolveDeliveryEmail, sendPasswordResetEmail } from "@/lib/email/mailer";
import { logAudit } from "@/lib/audit/logger";
import { getRoleDisplayName } from "@/lib/utils";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (authUser.role !== "admin") {
      return NextResponse.json(
        { error: "Only System Admin can send password reset links." },
        { status: 403 }
      );
    }

    const { id } = await params;
    let deliveryEmail = "";
    try {
      const body = await req.json();
      if (typeof body?.deliveryEmail === "string") {
        deliveryEmail = body.deliveryEmail.trim();
      }
    } catch {}

    let targetUser: any = null;
    const conn = await connectToDatabase();
    if (conn && mongoose.Types.ObjectId.isValid(id)) {
      try {
        targetUser = await User.findById(id).lean();
      } catch {}
    }
    if (!targetUser) {
      targetUser = mockStore.users.find((u) => u._id === id);
    }

    if (!targetUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const userId = String(targetUser._id);
    const pwdSig = String(targetUser.passwordHash || "").slice(0, 12);
    const token = signResetToken({
      userId,
      email: targetUser.email,
      role: targetUser.role,
      pwdSig,
    });

    const origin = req.nextUrl.origin || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(token)}`;
    const recipient = resolveDeliveryEmail(targetUser.email, deliveryEmail);

    await sendPasswordResetEmail({
      to: recipient,
      userName: targetUser.name,
      userRole: getRoleDisplayName(targetUser.role),
      resetUrl,
      initiatedBy: `Admin ${authUser.name}`,
    });

    await logAudit({
      userId: authUser.userId,
      userName: authUser.name,
      userRole: authUser.role,
      action: "USER_UPDATE",
      entityType: "User",
      entityId: userId,
      details: {
        summary: `Password reset link sent to ${targetUser.name} (${recipient}) by ${authUser.name}`,
        targetEmail: targetUser.email,
        recipient,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Password reset link sent to ${recipient}.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to send password reset link." },
      { status: 500 }
    );
  }
}
