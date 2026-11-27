import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth/rbac";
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
