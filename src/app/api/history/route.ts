import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { AuditLog } from "@/lib/models/AuditLog";
import { mockStore } from "@/lib/db/mockStore";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const entityType = searchParams.get("entityType");
    const search = searchParams.get("search")?.trim();

    const conn = await connectToDatabase();
    if (conn) {
      try {
        const query: Record<string, any> = {};
        if (entityType && entityType !== "all") {
          query.entityType = entityType;
        }
        if (search) {
          query.$or = [
            { userName: { $regex: search, $options: "i" } },
            { action: { $regex: search, $options: "i" } },
            { entityType: { $regex: search, $options: "i" } },
            { entityId: { $regex: search, $options: "i" } },
          ];
        }
        const logs = await AuditLog.find(query).sort({ createdAt: -1 }).limit(100);
        return NextResponse.json({ success: true, logs });
      } catch {}
    }

    let logs = mockStore.getAuditLogs(100);
    if (entityType && entityType !== "all") {
      logs = logs.filter((l) => l.entityType === entityType);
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

    return NextResponse.json({ success: true, logs });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load history." },
      { status: 500 }
    );
  }
}
