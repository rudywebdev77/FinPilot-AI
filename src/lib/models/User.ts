import mongoose, { Schema, Document, Model } from "mongoose";
import { UserRole } from "@/types";

export interface IUserDocument extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  department: string;
  avatar?: string;
  twoFactorEnabled?: boolean;
  twoFactorDevice?: string;
  notificationPreferences?: {
    invoiceAlerts: boolean;
    approvalAlerts: boolean;
    overdueReminders: boolean;
    securityAlerts: boolean;
  };
  language?: string;
  timezone?: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUserDocument>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ["admin", "accountant", "manager", "finance", "senior_approver"],
      default: "accountant",
      required: true,
    },
    department: { type: String, default: "Accounting" },
    avatar: { type: String },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorDevice: { type: String, default: "Authenticator App (Primary)" },
    notificationPreferences: {
      invoiceAlerts: { type: Boolean, default: true },
      approvalAlerts: { type: Boolean, default: true },
      overdueReminders: { type: Boolean, default: true },
      securityAlerts: { type: Boolean, default: true },
    },
    language: { type: String, default: "en-US" },
    timezone: { type: String, default: "Asia/Karachi" },
  },
  { timestamps: true }
);

export const User: Model<IUserDocument> =
  mongoose.models.User || mongoose.model<IUserDocument>("User", UserSchema);
