import { NextRequest, NextResponse } from "next/server";
import { signToken } from "@/lib/auth/jwt";
import { mockStore } from "@/lib/db/mockStore";
import { UserRole } from "@/types";

export async function POST(req: NextRequest) {
  try {
    const { role } = await req.json();

    if (!role) {
      return NextResponse.json({ error: "Role is required" }, { status: 400 });
    }

    const targetUser = mockStore.users.find((u) => u.role === (role as UserRole));

    if (!targetUser) {
      return NextResponse.json({ error: `No demo user found for role: ${role}` }, { status: 404 });
    }

    const payload = {
      userId: targetUser._id,
      name: targetUser.name,
      email: targetUser.email,
      role: targetUser.role,
      department: targetUser.department,
    };

    const token = signToken(payload);

    const response = NextResponse.json({
      success: true,
      message: `Switched active role to ${targetUser.role} (${targetUser.name})`,
      user: {
        id: targetUser._id,
        name: targetUser.name,
        email: targetUser.email,
        role: targetUser.role,
        department: targetUser.department,
        avatar: targetUser.avatar,
      },
      token,
    });

    response.cookies.set("finpilot_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60,
      path: "/",
    });

    return response;
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
