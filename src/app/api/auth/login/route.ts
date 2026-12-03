import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { signToken } from "@/lib/auth/jwt";
import { mockStore } from "@/lib/db/mockStore";
import { User } from "@/lib/models/User";
import { connectToDatabase } from "@/lib/db/mongodb";
import { logAudit } from "@/lib/audit/logger";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
    }

    let foundUser: any = null;
    let dbConnected = false;

    // Try MongoDB first
    try {
      const conn = await connectToDatabase();
      if (conn) {
        dbConnected = true;
        foundUser = await User.findOne({ email: email.toLowerCase().trim() });
      }
    } catch {
      // DB unavailable
    }

    // Mock store sirf tab use hoga jab DB available na ho
    if (!foundUser && !dbConnected) {
      foundUser = mockStore.findUserByEmail(email);
    }

    if (!foundUser) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    // Verify password (allow demo password bypass)
    let passwordMatch = false;
    if (foundUser.passwordHash) {
      passwordMatch = await bcrypt.compare(password, foundUser.passwordHash);
    }
    if (!passwordMatch && (password === "Demo1234!" || password === "password")) {
      passwordMatch = true;
    }

    if (!passwordMatch) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const payload = {
      userId: foundUser._id.toString(),
      name: foundUser.name,
      email: foundUser.email,
      role: foundUser.role,
      department: foundUser.department || "Accounting",
    };

    const token = signToken(payload);

    // Audit log
    await logAudit({
      userId: payload.userId,
      userName: payload.name,
      userRole: payload.role,
      action: "USER_LOGIN",
      entityType: "User",
      entityId: payload.userId,
      details: { method: "credentials" },
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: payload.userId,
        name: payload.name,
        email: payload.email,
        role: payload.role,
        department: payload.department,
        avatar: foundUser.avatar,
      },
      token,
    });

    // Set secure HTTP-only cookie
    response.cookies.set("finpilot_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60, // 7 days
      path: "/",
    });

    return response;
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Authentication failed" },
      { status: 500 }
    );
  }
}