import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { User } from "@/lib/models/User";
import { mockStore } from "@/lib/db/mockStore";
import { getAuthUser } from "@/lib/auth/rbac";
import { signToken } from "@/lib/auth/jwt";
import { logAudit } from "@/lib/audit/logger";

function sanitizeProfile(u: any) {
  const isFinance = u.role === "finance";
  return {
    id: String(u._id),
    name: u.name,
    email: u.email,
    role: u.role,
    department: u.department || "Accounting",
    avatar: u.avatar || "",
    twoFactorEnabled: isFinance ? true : Boolean(u.twoFactorEnabled),
    twoFactorDevice: u.twoFactorDevice || "Authenticator App (Primary)",
    notificationPreferences: {
      invoiceAlerts: u.notificationPreferences?.invoiceAlerts ?? true,
      approvalAlerts: u.notificationPreferences?.approvalAlerts ?? true,
      overdueReminders: u.notificationPreferences?.overdueReminders ?? true,
      securityAlerts: u.notificationPreferences?.securityAlerts ?? true,
    },
    language: u.language || "en-US",
    timezone: u.timezone || "Asia/Karachi",
  };
}

export async function GET(req: NextRequest) {
  const authUser = getAuthUser(req);
  if (!authUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let foundUser: any = null;
  const conn = await connectToDatabase();
  if (conn) {
    try {
      const query = mongoose.Types.ObjectId.isValid(authUser.userId)
        ? { _id: authUser.userId }
        : { email: authUser.email.toLowerCase() };
      foundUser = await User.findOne(query).lean();
    } catch {}
  }

  if (!foundUser) {
    foundUser = mockStore.users.find(
      (u) => u._id === authUser.userId || u.email.toLowerCase() === authUser.email.toLowerCase()
    );
  }

  if (!foundUser) {
    return NextResponse.json({ error: "User profile not found." }, { status: 404 });
  }

  return NextResponse.json({ success: true, profile: sanitizeProfile(foundUser) });
}

export async function PUT(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = await req.json();
    const {
      name,
      avatar,
      email,
      role,
      twoFactorEnabled,
      twoFactorDevice,
      notificationPreferences,
      language,
      timezone,
      currentPassword,
      newPassword,
    } = body;

    let dbUser: any = null;
    const conn = await connectToDatabase();
    if (conn) {
      try {
        const query = mongoose.Types.ObjectId.isValid(authUser.userId)
          ? { _id: authUser.userId }
          : { email: authUser.email.toLowerCase() };
        dbUser = await User.findOne(query);
      } catch {}
    }

    const mockUser = mockStore.users.find(
      (u) => u._id === authUser.userId || u.email.toLowerCase() === authUser.email.toLowerCase()
    );

    const activeUser = dbUser || mockUser;
    if (!activeUser) {
      return NextResponse.json({ error: "User account not found." }, { status: 404 });
    }

    // Strict locks: email & role cannot be self-modified
    if (
      email !== undefined &&
      typeof email === "string" &&
      email.trim().toLowerCase() !== activeUser.email.toLowerCase()
    ) {
      return NextResponse.json(
        { error: "Email address can only be changed by System Admin." },
        { status: 403 }
      );
    }

    if (role !== undefined && role !== activeUser.role) {
      return NextResponse.json(
        { error: "Role and approval limits cannot be changed here." },
        { status: 403 }
      );
    }

    // Mandatory 2FA check for Finance Manager
    if (activeUser.role === "finance" && twoFactorEnabled === false) {
      return NextResponse.json(
        { error: "Two-Factor Authentication (2FA) is mandatory for Finance Manager accounts." },
        { status: 400 }
      );
    }

    const changes: string[] = [];
    const updates: Record<string, any> = {};

    if (name !== undefined) {
      if (typeof name !== "string" || name.trim().length < 2) {
        return NextResponse.json(
          { error: "Name must be at least 2 characters." },
          { status: 400 }
        );
      }
      if (name.trim() !== activeUser.name) {
        updates.name = name.trim();
        changes.push(`Name updated (${activeUser.name} → ${updates.name})`);
      }
    }

    if (avatar !== undefined && typeof avatar === "string") {
      if (avatar.length > 750000) {
        return NextResponse.json(
          { error: "Profile image is too large (max 500KB)." },
          { status: 400 }
        );
      }
      updates.avatar = avatar.trim();
      changes.push("Profile photo updated");
    }

    if (twoFactorEnabled !== undefined) {
      const enforced = activeUser.role === "finance" ? true : Boolean(twoFactorEnabled);
      if (enforced !== Boolean(activeUser.twoFactorEnabled)) {
        updates.twoFactorEnabled = enforced;
        changes.push(`2FA ${enforced ? "enabled" : "disabled"}`);
      }
    }

    if (twoFactorDevice !== undefined && typeof twoFactorDevice === "string" && twoFactorDevice.trim()) {
      if (twoFactorDevice.trim() !== activeUser.twoFactorDevice) {
        updates.twoFactorDevice = twoFactorDevice.trim();
        changes.push(`2FA device updated (${updates.twoFactorDevice})`);
      }
    }

    if (notificationPreferences && typeof notificationPreferences === "object") {
      updates.notificationPreferences = {
        invoiceAlerts: Boolean(notificationPreferences.invoiceAlerts),
        approvalAlerts: Boolean(notificationPreferences.approvalAlerts),
        overdueReminders: Boolean(notificationPreferences.overdueReminders),
        securityAlerts: Boolean(notificationPreferences.securityAlerts),
      };
      changes.push("Notification preferences updated");
    }

    if (language !== undefined && typeof language === "string" && language.trim()) {
      updates.language = language.trim();
    }
    if (timezone !== undefined && typeof timezone === "string" && timezone.trim()) {
      updates.timezone = timezone.trim();
    }

    // Password change with old password verification
    if (newPassword !== undefined && newPassword !== "") {
      if (!currentPassword || typeof currentPassword !== "string") {
        return NextResponse.json(
          { error: "Current password is required to set a new password." },
          { status: 400 }
        );
      }
      if (typeof newPassword !== "string" || newPassword.length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters." },
          { status: 400 }
        );
      }
      const isMatch = await bcrypt.compare(currentPassword, activeUser.passwordHash || "");
      if (!isMatch) {
        return NextResponse.json(
          { error: "Current password is incorrect." },
          { status: 400 }
        );
      }
      updates.passwordHash = await bcrypt.hash(newPassword, 10);
      changes.push("Password changed");
    }

    if (dbUser) {
      Object.assign(dbUser, updates);
      await dbUser.save();
    }
    if (mockUser) {
      Object.assign(mockUser, updates, { updatedAt: new Date().toISOString() });
    }

    const updated = dbUser || mockUser;

    await logAudit({
      userId: String(updated._id),
      userName: updated.name,
      userRole: updated.role,
      action: "USER_UPDATE",
      entityType: "User",
      entityId: String(updated._id),
      details: {
        summary:
          changes.length > 0
            ? `${changes.join("; ")} by ${updated.name}`
            : `Profile preferences updated by ${updated.name}`,
      },
    });

    const response = NextResponse.json({
      success: true,
      message: "Profile updated successfully.",
      profile: sanitizeProfile(updated),
    });

    // Refresh JWT cookie if name changed
    if (updates.name) {
      const token = signToken({
        userId: String(updated._id),
        name: updated.name,
        email: updated.email,
        role: updated.role,
        department: updated.department,
      });
      response.cookies.set("finpilot_token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60,
        path: "/",
      });
    }

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to update profile." },
      { status: 500 }
    );
  }
}
