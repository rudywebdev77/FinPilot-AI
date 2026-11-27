import mongoose, { Schema, Document, Model } from "mongoose";
import { AuditAction, UserRole } from "@/types";

export interface IAuditLogDocument extends Document {
  userId: string;
  userName: string;
  userRole: UserRole;
  action: AuditAction;
  entityType: "Invoice" | "PurchaseOrder" | "Vendor" | "ApprovalRule" | "User" | "System";
  entityId?: string;
  details: Record<string, any>;
  ipAddress?: string;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLogDocument>(
  {
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    userRole: { type: String, required: true },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String },
    details: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const AuditLog: Model<IAuditLogDocument> =
  mongoose.models.AuditLog || mongoose.model<IAuditLogDocument>("AuditLog", AuditLogSchema);
