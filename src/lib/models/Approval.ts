import mongoose, { Schema, Document, Model } from "mongoose";
import { UserRole } from "@/types";

export interface IApprovalDocument extends Document {
  invoiceId: mongoose.Types.ObjectId;
  ruleId?: mongoose.Types.ObjectId;
  approverId: mongoose.Types.ObjectId;
  approverName: string;
  approverRole: UserRole;
  status: "pending" | "approved" | "rejected";
  comments?: string;
  decidedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ApprovalSchema = new Schema<IApprovalDocument>(
  {
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice", required: true },
    ruleId: { type: Schema.Types.ObjectId, ref: "ApprovalRule" },
    approverId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    approverName: { type: String, required: true },
    approverRole: {
      type: String,
      enum: ["admin", "accountant", "manager", "finance", "senior_approver"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    comments: { type: String },
    decidedAt: { type: Date },
  },
  { timestamps: true }
);

export const Approval: Model<IApprovalDocument> =
  mongoose.models.Approval || mongoose.model<IApprovalDocument>("Approval", ApprovalSchema);
