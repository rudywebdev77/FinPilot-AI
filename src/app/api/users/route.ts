import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectToDatabase } from "@/lib/db/mongodb";
import { User } from "@/lib/models/User";
import { mockStore } from "@/lib/db/mockStore";
import { logAudit } from "@/lib/audit/logger";
import { getAuthUser } from "@/lib/auth/rbac";

export async function GET() {
  const conn = await connectToDatabase();
  if (conn) {
    try {
      const dbUsers = await User.find({ role: { $in: ["admin", "finance", "accountant"] } })
        .select("-passwordHash")
        .sort({ createdAt: -1 })
        .lean();
      if (dbUsers && dbUsers.length > 0) {
        return NextResponse.json({ success: true, users: dbUsers });
      }
    } catch {}
  }

  const users = mockStore.getUsers().map(({ passwordHash, ...rest }) => rest);
  return NextResponse.json({ success: true, users });
}

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    const { name, email, password, role, department } = await req.json();

    if (!name || !email || !password || !role) {
      return NextResponse.json(
        { error: "Name, email, password, and role are required." },
        { status: 400 }
      );
    }

    if (name.trim().length < 2) {
      return NextResponse.json(
        { error: "Full name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const cleanEmail = email.toLowerCase().trim();

    // Check if user already exists
    const conn = await connectToDatabase();
    if (conn) {
      try {
        const existing = await User.findOne({ email: cleanEmail });
        if (existing) {
          return NextResponse.json(
            { error: "A user with this email address already exists." },
            { status: 400 }
          );
        }
      } catch {}
    }

    if (mockStore.findUserByEmail(cleanEmail)) {
      return NextResponse.json(
        { error: "A user with this email address already exists." },
        { status: 400 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const avatar =
      role === "finance"
        ? "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=128&auto=format&fit=crop&q=80"
        : role === "admin"
        ? "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=128&auto=format&fit=crop&q=80"
        : "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=128&auto=format&fit=crop&q=80";

    const dept =
      department ||
      (role === "finance" ? "Financial Management" : role === "admin" ? "Administration" : "Accounts Payable");

    let createdUser: any = null;

    if (conn) {
      try {
        const doc = await User.create({
          name: name.trim(),
          email: cleanEmail,
          passwordHash,
          role,
          department: dept,
          avatar,
        });
        createdUser = doc.toObject();
        delete createdUser.passwordHash;
      } catch {}
    }

    const mockUser = mockStore.createUser({
      name: name.trim(),
      email: cleanEmail,
      passwordHash,
      role,
      department: dept,
      avatar,
    });

    if (!createdUser) {
      const { passwordHash: _, ...rest } = mockUser;
      createdUser = rest;
    }

    await logAudit({
      userId: authUser?.userId || "usr_admin_01",
      userName: authUser?.name || "Admin",
      userRole: authUser?.role || "admin",
      action: "USER_CREATE",
      entityType: "User",
      entityId: createdUser._id,
      details: {
        createdUserName: name,
        createdUserEmail: cleanEmail,
        assignedRole: role,
        department: dept,
      },
    });

    return NextResponse.json({ success: true, user: createdUser });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to create user." },
      { status: 500 }
    );
  }
}
