import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { User } from "@/lib/models/User";
import { mockStore } from "@/lib/db/mockStore";
import { logAudit } from "@/lib/audit/logger";
import { getAuthUser } from "@/lib/auth/rbac";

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

  const conn = await connectToDatabase();
  if (conn) {
    try {
      await User.findByIdAndDelete(id);
    } catch {}
  }

  mockStore.deleteUser(id);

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
