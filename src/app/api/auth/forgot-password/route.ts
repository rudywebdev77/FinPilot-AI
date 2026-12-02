import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { User } from "@/lib/models/User";
import { mockStore } from "@/lib/db/mockStore";
import { signResetToken } from "@/lib/auth/jwt";
import { resolveDeliveryEmail, sendPasswordResetEmail } from "@/lib/email/mailer";
import { logAudit } from "@/lib/audit/logger";
import { getRoleDisplayName } from "@/lib/utils";

export async function POST(req: NextRequest) {
  try {
    const { email, deliveryEmail } = await req.json();

    if (!email || typeof email !== "string" || !email.trim()) {
      return NextResponse.json({ error: "Email address is required." }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();

    let targetUser: any = null;
    const conn = await connectToDatabase();
    if (conn) {
      try {
        targetUser = await User.findOne({ email: cleanEmail }).lean();
      } catch {}
    }
    if (!targetUser) {
      targetUser = mockStore.users.find((u) => u.email.toLowerCase() === cleanEmail);
    }

    if (!targetUser) {
      return NextResponse.json(
        { error: "No account found with this email address." },
        { status: 404 }
      );
    }

    if (targetUser.role !== "admin") {
      return NextResponse.json(
        {
          error:
            "Self-service Forgot Password is only available for System Admin. Please ask your System Admin to send you a reset link from the Users page.",
        },
        { status: 403 }
      );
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
      initiatedBy: "Self-service Admin request",
    });

    await logAudit({
      userId,
      userName: targetUser.name,
      userRole: targetUser.role,
      action: "USER_UPDATE",
      entityType: "User",
      entityId: userId,
      details: {
        summary: `Admin password reset email sent to ${recipient} (${targetUser.email})`,
        recipient,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Password reset link sent to ${recipient}.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to send password reset email." },
      { status: 500 }
    );
  }
}
