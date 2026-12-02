import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { AuditLog } from "@/lib/models/AuditLog";
import { mockStore } from "@/lib/db/mockStore";
import { getAuthUser } from "@/lib/auth/rbac";

const FINANCE_ENTITY_TYPES = ["Invoice", "PurchaseOrder", "Vendor", "ApprovalRule"];

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json({ success: true, logs: [] });
    }

    const { searchParams } = new URL(req.url);
    const entityType = searchParams.get("entityType");
    const search = searchParams.get("search")?.trim();
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");

    const fromDate = fromParam ? new Date(`${fromParam}T00:00:00.000Z`) : null;
    const toDate = toParam ? new Date(`${toParam}T23:59:59.999Z`) : null;

    const role = authUser.role;
    const userId = authUser.userId;

    const conn = await connectToDatabase();
    if (conn) {
      try {
        const query: Record<string, any> = {};
        const andConditions: Record<string, any>[] = [];

        if (entityType && entityType !== "all") {
          andConditions.push({ entityType });
        }

        if (fromDate && !isNaN(fromDate.getTime())) {
          andConditions.push({ createdAt: { $gte: fromDate } });
        }
        if (toDate && !isNaN(toDate.getTime())) {
          andConditions.push({ createdAt: { $lte: toDate } });
        }

        // Role-based scoping
        if (role === "accountant") {
          andConditions.push({
            $or: [
              ...(userId ? [{ userId }] : []),
              ...(authUser.name ? [{ userName: authUser.name }] : []),
            ],
          });
        } else if (role === "finance") {
          andConditions.push({
            $or: [
              { entityType: { $in: FINANCE_ENTITY_TYPES } },
              ...(userId ? [{ userId }] : []),
            ],
          });
        }

        if (search) {
          andConditions.push({
            $or: [
              { userName: { $regex: search, $options: "i" } },
              { action: { $regex: search, $options: "i" } },
              { entityType: { $regex: search, $options: "i" } },
              { entityId: { $regex: search, $options: "i" } },
              { "details.invoiceNumber": { $regex: search, $options: "i" } },
              { "details.vendorName": { $regex: search, $options: "i" } },
              { "details.vendorCode": { $regex: search, $options: "i" } },
              { "details.summary": { $regex: search, $options: "i" } },
            ],
          });
        }

        if (andConditions.length === 1) {
          Object.assign(query, andConditions[0]);
        } else if (andConditions.length > 1) {
          query.$and = andConditions;
        }

        const logs = await AuditLog.find(query).sort({ createdAt: -1 }).limit(200);
        return NextResponse.json({ success: true, logs });
      } catch {}
    }

    let logs = mockStore.getAuditLogs(300);

    // Role-based scoping on mockStore
    if (role === "accountant") {
      logs = logs.filter(
        (l) =>
          (userId && l.userId === userId) ||
          (authUser.name && l.userName === authUser.name)
      );
    } else if (role === "finance") {
      logs = logs.filter(
        (l) =>
          FINANCE_ENTITY_TYPES.includes(l.entityType) ||
          (userId && l.userId === userId)
      );
    }

    if (entityType && entityType !== "all") {
      logs = logs.filter((l) => l.entityType === entityType);
    }

    if (fromDate && !isNaN(fromDate.getTime())) {
      logs = logs.filter((l) => new Date(l.createdAt) >= fromDate);
    }
    if (toDate && !isNaN(toDate.getTime())) {
      logs = logs.filter((l) => new Date(l.createdAt) <= toDate);
    }

    if (search) {
      const q = search.toLowerCase();
      logs = logs.filter(
        (l) =>
          l.userName.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.entityType.toLowerCase().includes(q) ||
          (l.entityId && l.entityId.toLowerCase().includes(q)) ||
          JSON.stringify(l.details || {}).toLowerCase().includes(q)
      );
    }

    return NextResponse.json({ success: true, logs: logs.slice(0, 200) });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load history." },
      { status: 500 }
    );
  }
}
