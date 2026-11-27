import mongoose, { Schema, Document, Model } from "mongoose";
import { UserRole } from "@/types";

export interface IApprovalRuleDocument extends Document {
  name: string;
  minAmount: number;
  maxAmount: number;
  requiredRole: UserRole;
  requiresDiscrepancyReview: boolean;
  isActive: boolean;
  priorityOrder: number;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ApprovalRuleSchema = new Schema<IApprovalRuleDocument>(
  {
    name: { type: String, required: true },
    minAmount: { type: Number, required: true, default: 0 },
    maxAmount: { type: Number, required: true },
    requiredRole: {
      type: String,
      enum: ["admin", "accountant", "manager", "finance", "senior_approver"],
      required: true,
    },
    requiresDiscrepancyReview: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    priorityOrder: { type: Number, default: 0 },
    description: { type: String },
  },
  { timestamps: true }
);

export const ApprovalRule: Model<IApprovalRuleDocument> =
  mongoose.models.ApprovalRule ||
  mongoose.model<IApprovalRuleDocument>("ApprovalRule", ApprovalRuleSchema);
