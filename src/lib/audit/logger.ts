import mongoose from "mongoose";
import { AuditLog } from "@/lib/models/AuditLog";
import { AuditAction, UserRole } from "@/types";
import { mockStore } from "@/lib/db/mockStore";

interface LogAuditParams {
  userId: string;
  userName: string;
  userRole: UserRole;
  action: AuditAction;
  entityType: "Invoice" | "PurchaseOrder" | "Vendor" | "ApprovalRule" | "User" | "System";
  entityId?: string;
  details?: Record<string, any>;
  ipAddress?: string;
}

export async function logAudit({
  userId,
  userName,
  userRole,
  action,
  entityType,
  entityId,
  details = {},
  ipAddress,
}: LogAuditParams) {
  // Always log to in-memory store immediately (0ms)
  mockStore.addAuditLog({
    userId,
    userName,
    userRole,
    action,
    entityType,
    entityId,
    details,
    ipAddress,
  });

  if (mongoose.connection.readyState === 1) {
    try {
      await AuditLog.create({
        userId,
        userName,
        userRole,
        action,
        entityType,
        entityId,
        details,
        ipAddress,
      });
    } catch {
      // Ignore Mongo error
    }
  }
}
