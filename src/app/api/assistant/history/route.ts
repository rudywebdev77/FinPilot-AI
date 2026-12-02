import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/mongodb";
import { ChatMessage } from "@/lib/models/ChatMessage";
import { mockStore } from "@/lib/db/mockStore";
import { getAuthUser } from "@/lib/auth/rbac";
import { IChatMessage, IChatSessionSummary } from "@/types";

export async function GET(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope") || "mine";
    const sessionId = searchParams.get("sessionId");
    const search = searchParams.get("search")?.trim().toLowerCase() || "";

    if (scope === "all" && authUser && authUser.role !== "admin") {
      return NextResponse.json(
        { error: "Only Admin can view organization-wide AI chat audit logs." },
        { status: 403 }
      );
    }

    const userIdFilter =
      scope === "all" ? undefined : authUser?.userId || "usr_demo";
    const includeHidden = scope === "all";

    let rawMessages: IChatMessage[] = [];
    const conn = await connectToDatabase();
    if (conn) {
      try {
        const query: Record<string, any> = {};
        if (!includeHidden) query.hiddenFromUser = { $ne: true };
        if (userIdFilter) query.userId = userIdFilter;
        if (sessionId) query.sessionId = sessionId;
        const dbDocs = await ChatMessage.find(query).sort({ createdAt: 1 }).lean();
        rawMessages = dbDocs.map((d: any) => ({
          _id: String(d._id),
          userId: d.userId,
          userName: d.userName,
          userRole: d.userRole,
          sessionId: d.sessionId,
          sessionTitle: d.sessionTitle,
          question: d.question,
          answer: d.answer,
          sources: d.sources || [],
          snapshotAt: new Date(d.snapshotAt || d.createdAt).toISOString(),
          snapshotSummary: d.snapshotSummary,
          hiddenFromUser: Boolean(d.hiddenFromUser),
          createdAt: new Date(d.createdAt).toISOString(),
        }));
      } catch {}
    }

    if (rawMessages.length === 0) {
      rawMessages = mockStore.getChatMessages({
        userId: userIdFilter,
        sessionId: sessionId || undefined,
        includeHidden,
      });
    }

    if (search) {
      rawMessages = rawMessages.filter(
        (m) =>
          m.question.toLowerCase().includes(search) ||
          m.answer.toLowerCase().includes(search) ||
          m.sessionTitle.toLowerCase().includes(search) ||
          m.userName.toLowerCase().includes(search) ||
          (m.sources || []).some((s) => s.toLowerCase().includes(search))
      );
    }

    // Build session summaries grouped by sessionId
    const sessionMap = new Map<string, IChatSessionSummary>();
    for (const msg of rawMessages) {
      const existing = sessionMap.get(msg.sessionId);
      if (!existing) {
        sessionMap.set(msg.sessionId, {
          sessionId: msg.sessionId,
          title: msg.sessionTitle || msg.question.slice(0, 60),
          userId: msg.userId,
          userName: msg.userName,
          userRole: msg.userRole,
          lastMessageAt: msg.createdAt,
          snapshotAt: msg.snapshotAt,
          messageCount: 1,
        });
      } else {
        existing.messageCount += 1;
        if (new Date(msg.createdAt) >= new Date(existing.lastMessageAt)) {
          existing.lastMessageAt = msg.createdAt;
          existing.snapshotAt = msg.snapshotAt;
        }
      }
    }

    const sessions = Array.from(sessionMap.values()).sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    );

    return NextResponse.json({
      success: true,
      sessions,
      messages: rawMessages,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load AI chat history." },
      { status: 500 }
    );
  }
}
