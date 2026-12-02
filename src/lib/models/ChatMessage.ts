import mongoose, { Schema, Document, Model } from "mongoose";
import { UserRole } from "@/types";

export interface IChatMessageDocument extends Document {
  userId: string;
  userName: string;
  userRole: UserRole;
  sessionId: string;
  sessionTitle: string;
  question: string;
  answer: string;
  sources: string[];
  snapshotAt: Date;
  snapshotSummary?: {
    totalInvoicesCount: number;
    totalPayableAmount: number;
    pendingApprovalCount: number;
    overdueCount: number;
    discrepancyCount: number;
    duplicateCount: number;
  };
  hiddenFromUser: boolean;
  createdAt: Date;
}

const ChatMessageSchema = new Schema<IChatMessageDocument>(
  {
    userId: { type: String, required: true, index: true },
    userName: { type: String, required: true },
    userRole: { type: String, required: true },
    sessionId: { type: String, required: true, index: true },
    sessionTitle: { type: String, required: true },
    question: { type: String, required: true },
    answer: { type: String, required: true },
    sources: [{ type: String }],
    snapshotAt: { type: Date, required: true, default: Date.now },
    snapshotSummary: { type: Schema.Types.Mixed, default: {} },
    hiddenFromUser: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const ChatMessage: Model<IChatMessageDocument> =
  mongoose.models.ChatMessage ||
  mongoose.model<IChatMessageDocument>("ChatMessage", ChatMessageSchema);
