import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { User } from "@/lib/models/User";
import { mockStore } from "@/lib/db/mockStore";
import { verifyResetToken } from "@/lib/auth/jwt";
import { logAudit } from "@/lib/audit/logger";

export async function POST(req: NextRequest) {
  try {
    const { token, password } = await req.json();

    if (!token || typeof token !== "string") {
      return NextResponse.json({ error: "Reset token is required." }, { status: 400 });
    }
    if (!password || typeof password !== "string" || password.length < 6) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const decoded = verifyResetToken(token);
    if (!decoded) {
      return NextResponse.json(
        { error: "This password reset link is invalid or has expired." },
        { status: 400 }
      );
    }

    const newHash = await bcrypt.hash(password, 10);
    let updatedUser: any = null;

    const conn = await connectToDatabase();
    if (conn) {
      try {
        const dbUser = mongoose.Types.ObjectId.isValid(decoded.userId)
          ? await User.findById(decoded.userId)
          : await User.findOne({ email: decoded.email.toLowerCase() });
        if (dbUser) {
          const currentSig = String(dbUser.passwordHash || "").slice(0, 12);
          if (decoded.pwdSig && currentSig && currentSig !== decoded.pwdSig) {
            return NextResponse.json(
              { error: "This password reset link has already been used." },
              { status: 400 }
            );
          }
          dbUser.passwordHash = newHash;
          await dbUser.save();
          updatedUser = dbUser;
        }
      } catch {}
    }

    const mockUser = mockStore.users.find(
      (u) => u._id === decoded.userId || u.email.toLowerCase() === decoded.email.toLowerCase()
    );
    if (mockUser) {
      if (!updatedUser) {
        const currentSig = String(mockUser.passwordHash || "").slice(0, 12);
        if (decoded.pwdSig && currentSig && currentSig !== decoded.pwdSig) {
          return NextResponse.json(
            { error: "This password reset link has already been used." },
            { status: 400 }
          );
        }
      }
      mockUser.passwordHash = newHash;
      mockUser.updatedAt = new Date().toISOString();
      if (!updatedUser) updatedUser = mockUser;
    }

    if (!updatedUser) {
      return NextResponse.json({ error: "User account not found." }, { status: 404 });
    }

    await logAudit({
      userId: String(updatedUser._id),
      userName: updatedUser.name,
      userRole: updatedUser.role,
      action: "USER_UPDATE",
      entityType: "User",
      entityId: String(updatedUser._id),
      details: {
        summary: `Password reset completed by ${updatedUser.name}`,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Password updated successfully. You can now sign in.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to reset password." },
      { status: 500 }
    );
  }
}
