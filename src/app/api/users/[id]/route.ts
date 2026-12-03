import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { User } from "@/lib/models/User";
import { mockStore } from "@/lib/db/mockStore";
import { logAudit } from "@/lib/audit/logger";
import { getAuthUser } from "@/lib/auth/rbac";
import { signToken } from "@/lib/auth/jwt";
import { UserRole } from "@/types";

const ALLOWED_ROLES: UserRole[] = ["admin", "accountant", "manager", "finance", "senior_approver"];

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authUser = getAuthUser(req);
    const body = await req.json();

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.toLowerCase().trim() : "";
    const department = typeof body.department === "string" ? body.department.trim() : "";
    const role = body.role as UserRole;

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Full name must be at least 2 characters." },
        { status: 400 }
      );
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }
    if (!department) {
      return NextResponse.json({ error: "Department is required." }, { status: 400 });
    }
    if (!ALLOWED_ROLES.includes(role)) {
      return NextResponse.json({ error: "Invalid role selected." }, { status: 400 });
    }

    let updatedUser: any = null;
    let oldEmail: string | null = null;
    const conn = await connectToDatabase();

    if (conn) {
      try {
        const existingByEmail = await User.findOne({ email });
        if (existingByEmail && existingByEmail._id.toString() !== id) {
          return NextResponse.json(
            { error: "A user with this email address already exists." },
            { status: 409 }
          );
        }

        if (mongoose.Types.ObjectId.isValid(id)) {
          // Update se pehle purani email save karein (mock store sync ke liye)
          const oldDoc = await User.findById(id).select("email").lean();
          oldEmail = oldDoc?.email ?? null;

          const doc = await User.findByIdAndUpdate(
            id,
            { name, email, department, role },
            { new: true }
          ).select("-passwordHash");
          if (doc) updatedUser = doc.toObject();
        }
      } catch (err: any) {
        if (err?.code === 11000) {
          return NextResponse.json(
            { error: "A user with this email address already exists." },
            { status: 409 }
          );
        }
      }
    }

    const duplicateMock = mockStore.users.find(
      (u) => u.email.toLowerCase() === email && u._id !== id
    );
    if (duplicateMock) {
      return NextResponse.json(
        { error: "A user with this email address already exists." },
        { status: 409 }
      );
    }

    // Mock record id se dhoondein, warna purani email se
    const mockTarget =
      mockStore.findUserById(id) ||
      (oldEmail ? mockStore.findUserByEmail(oldEmail) : undefined);

    const mockUpdated = mockTarget
      ? mockStore.updateUser(mockTarget._id, { name, email, department, role })
      : undefined;
    if (!updatedUser && mockUpdated) {
      const { passwordHash: _, ...rest } = mockUpdated;
      updatedUser = rest;
    }

    if (!updatedUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    await logAudit({
      userId: authUser?.userId || "usr_admin_01",
      userName: authUser?.name || "Admin",
      userRole: authUser?.role || "admin",
      action: "USER_UPDATE",
      entityType: "User",
      entityId: id,
      details: { name, email, department, role },
    });

    const response = NextResponse.json({ success: true, user: updatedUser });

    if (authUser && authUser.userId === id) {
      const token = signToken({
        userId: id,
        name,
        email,
        role,
        department,
      });
      const isHttps =
        req.nextUrl.protocol === "https:" ||
        req.headers.get("x-forwarded-proto") === "https";
      response.cookies.set("finpilot_token", token, {
        httpOnly: true,
        secure: isHttps,
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60,
        path: "/",
      });
    }

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to update user." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const authUser = getAuthUser(req);

  // Prevent admin from deleting their own active account
  if (authUser && authUser.userId === id) {
    return NextResponse.json(
      { error: "You cannot delete your own active administrator account." },
      { status: 400 }
    );
  }

  let deletedEmail: string | null = null;
  const conn = await connectToDatabase();
  if (conn) {
    try {
      if (mongoose.Types.ObjectId.isValid(id)) {
        const u = await User.findById(id).select("email").lean();
        deletedEmail = u?.email ?? null;
      }
      await User.findByIdAndDelete(id);
    } catch {}
  }

  mockStore.deleteUser(id);

  // Mock mein usi email wala record bhi hatayein
  if (deletedEmail) {
    const mockMatch = mockStore.findUserByEmail(deletedEmail);
    if (mockMatch) mockStore.deleteUser(mockMatch._id);
  }

  await logAudit({
    userId: authUser?.userId || "usr_admin_01",
    userName: authUser?.name || "Admin",
    userRole: authUser?.role || "admin",
    action: "USER_DELETE",
    entityType: "User",
    entityId: id,
    details: { deletedUserId: id },
  });

  return NextResponse.json({ success: true, message: "User deleted successfully." });
}