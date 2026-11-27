import mongoose, { Schema, Document, Model } from "mongoose";
import { VendorStatus } from "@/types";

export interface IVendorDocument extends Document {
  name: string;
  vendorCode: string;
  taxId: string;
  email: string;
  phone: string;
  address: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
  };
  paymentTerms: string;
  bankDetails?: {
    bankName: string;
    accountNumber: string;
    routingNumber: string;
  };
  totalSpend: number;
  invoiceCount: number;
  status: VendorStatus;
  createdAt: Date;
  updatedAt: Date;
}

const VendorSchema = new Schema<IVendorDocument>(
  {
    name: { type: String, required: true, trim: true },
    vendorCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    taxId: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: "" },
    address: {
      street: { type: String, default: "" },
      city: { type: String, default: "" },
      state: { type: String, default: "" },
      zipCode: { type: String, default: "" },
      country: { type: String, default: "USA" },
    },
    paymentTerms: { type: String, default: "Net 30" },
    bankDetails: {
      bankName: { type: String },
      accountNumber: { type: String },
      routingNumber: { type: String },
    },
    totalSpend: { type: Number, default: 0 },
    invoiceCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["active", "inactive", "pending_verification"],
      default: "active",
    },
  },
  { timestamps: true }
);

export const Vendor: Model<IVendorDocument> =
  mongoose.models.Vendor || mongoose.model<IVendorDocument>("Vendor", VendorSchema);
