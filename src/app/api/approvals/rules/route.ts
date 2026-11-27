import { NextRequest, NextResponse } from "next/server";
import { mockStore } from "@/lib/db/mockStore";
import { ApprovalRule } from "@/lib/models/ApprovalRule";
import { connectToDatabase } from "@/lib/db/mongodb";

export async function GET(req: NextRequest) {
  const conn = await connectToDatabase();
  if (conn) {
    try {
      const rules = await ApprovalRule.find().sort({ priorityOrder: 1 });
      return NextResponse.json({ success: true, rules });
    } catch {}
  }
  const rules = mockStore.getApprovalRules();
  return NextResponse.json({ success: true, rules });
}
