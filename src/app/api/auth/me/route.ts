import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getAuthUser } from "@/lib/auth/rbac";
import { signToken } from "@/lib/auth/jwt";
import { mockStore } from "@/lib/db/mockStore";
import { User } from "@/lib/models/User";
import { connectToDatabase } from "@/lib/db/mongodb";

export async function GET(req: NextRequest) {
  const authPayload = getAuthUser(req);

  if (!authPayload) {
    // If no session exists, default to accountant for seamless demo onboarding
    const defaultUser = mockStore.users.find((u) => u.role === "accountant") || mockStore.users[0];
    return NextResponse.json({
      authenticated: false,
      user: defaultUser
        ? {
            id: defaultUser._id,
            name: defaultUser.name,
            email: defaultUser.email,
            role: defaultUser.role,
            department: defaultUser.department,
            avatar: defaultUser.avatar,
          }
        : null,
    });
  }

  let userAvatar = undefined;
  const conn = await connectToDatabase();
  if (conn) {
    try {
      const dbUser = await User.findById(authPayload.userId);
      if (dbUser) userAvatar = dbUser.avatar;
    } catch {}
  }

  if (!userAvatar) {
    const mockUser = mockStore.findUserById(authPayload.userId);
    if (mockUser) userAvatar = mockUser.avatar;
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: authPayload.userId,
      name: authPayload.name,
      email: authPayload.email,
      role: authPayload.role,
      department: authPayload.department,
      avatar: userAvatar,
    },
  });
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.toLowerCase().trim() : "";

    if (!name) {
      return NextResponse.json({ error: "Display name is required." }, { status: 400 });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    const authPayload = getAuthUser(req);
    const fallbackUser =
      mockStore.users.find((u) => u.role === "accountant") || mockStore.users[0];

    const userId = authPayload?.userId || fallbackUser?._id || "usr_admin_01";
    const oldEmail = authPayload?.email || fallbackUser?.email || "";
    const role = authPayload?.role || fallbackUser?.role || "admin";
    const existingDepartment =
      authPayload?.department || fallbackUser?.department || "Accounting";
    const department =
      typeof body.department === "string"
        ? body.department.trim()
        : existingDepartment;

    if (!department) {
      return NextResponse.json({ error: "Department is required." }, { status: 400 });
    }

    let userAvatar: string | undefined = mockStore.findUserById(userId)?.avatar;

    const conn = await connectToDatabase();
    if (conn) {
      const existingByEmail = await User.findOne({ email });
      if (
        existingByEmail &&
        existingByEmail._id.toString() !== userId &&
        existingByEmail.email !== oldEmail
      ) {
        return NextResponse.json(
          { error: "This email address is already in use." },
          { status: 409 }
        );
      }

      const query = mongoose.Types.ObjectId.isValid(userId)
        ? { _id: userId }
        : { email: oldEmail };

      const dbUser = await User.findOneAndUpdate(
        query,
        { name, email, department },
        { new: true }
      );
      if (dbUser?.avatar) {
        userAvatar = dbUser.avatar;
      }
    }

    const duplicateMock = mockStore.users.find(
      (u) =>
        u.email.toLowerCase() === email &&
        u._id !== userId &&
        u.email.toLowerCase() !== oldEmail.toLowerCase()
    );
    if (duplicateMock) {
      return NextResponse.json(
        { error: "This email address is already in use." },
        { status: 409 }
      );
    }

    mockStore.updateUser(userId, { name, email, department });

    const token = signToken({
      userId,
      name,
      email,
      role,
      department,
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: userId,
        name,
        email,
        role,
        department,
        avatar: userAvatar,
      },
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

    return response;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to update profile." }, { status: 500 });
  }
}
