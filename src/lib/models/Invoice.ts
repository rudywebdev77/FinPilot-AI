import mongoose, { Schema, Document, Model } from "mongoose";
import {
  ILineItem,
  InvoiceStatus,
  IValidationResult,
  IPOMatchResult,
  IApprovalHistory,
  UserRole,
} from "@/types";

export interface IInvoiceDocument extends Document {
  invoiceNumber: string;
  vendorId?: mongoose.Types.ObjectId;
  vendorName: string;
  vendorTaxId?: string;
  vendorEmail?: string;
  poNumber?: string;
  invoiceDate: Date;
  dueDate: Date;
  currency: string;
  paymentTerms: string;
  items: ILineItem[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  extractedText?: string;
  status: InvoiceStatus;
  validationResult: IValidationResult;
  poMatchResult: IPOMatchResult;
  requiredApprovalRole?: UserRole;
  approvalHistory: IApprovalHistory[];
  uploadedBy?: {
    id: string;
    name: string;
    email: string;
  };
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const LineItemSchema = new Schema<ILineItem>(
  {
    description: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    amount: { type: Number, required: true, min: 0 },
    matchedPoItemId: { type: String },
  },
  { _id: false }
);

const ApprovalHistorySchema = new Schema<IApprovalHistory>(
  {
    step: { type: Number, required: true },
    approverRole: { type: String, required: true },
    approverId: { type: String, required: true },
    approverName: { type: String, required: true },
    action: {
      type: String,
      enum: ["approved", "rejected", "requested_review", "voided", "paid"],
      required: true,
    },
    comments: { type: String },
    timestamp: { type: String, required: true },
  },
  { _id: false }
);

const InvoiceSchema = new Schema<IInvoiceDocument>(
  {
    invoiceNumber: { type: String, required: true, trim: true },
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor" },
    vendorName: { type: String, required: true, trim: true },
    vendorTaxId: { type: String },
    vendorEmail: { type: String },
    poNumber: { type: String, trim: true },
    invoiceDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    currency: { type: String, default: "USD" },
    paymentTerms: { type: String, default: "Net 30" },
    items: [LineItemSchema],
    subtotal: { type: Number, required: true, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    fileUrl: { type: String },
    fileName: { type: String },
    fileType: { type: String },
    extractedText: { type: String },
    status: {
      type: String,
      enum: [
        "draft",
        "extracted",
        "validated",
        "pending_approval",
        "approved",
        "rejected",
        "paid",
      ],
      default: "draft",
    },
    validationResult: {
      isValid: { type: Boolean, default: true },
      errors: [{ type: String }],
      warnings: [{ type: String }],
      checks: {
        missingFields: { type: Boolean, default: false },
        invalidDates: { type: Boolean, default: false },
        mathMismatch: { type: Boolean, default: false },
        taxMismatch: { type: Boolean, default: false },
        duplicateInvoiceNumber: { type: Boolean, default: false },
        vendorMismatch: { type: Boolean, default: false },
      },
    },
    poMatchResult: {
      isMatched: { type: Boolean, default: false },
      poId: { type: String },
      poNumber: { type: String },
      poAmount: { type: Number, default: 0 },
      invoiceAmount: { type: Number, default: 0 },
      difference: { type: Number, default: 0 },
      status: {
        type: String,
        enum: ["exact", "under_po", "over_po", "unmatched"],
        default: "unmatched",
      },
      discrepancyReason: { type: String },
      lineItemMatches: [
        {
          invoiceItem: { type: String },
          poItem: { type: String },
          quantityDiff: { type: Number },
          priceDiff: { type: Number },
          status: { type: String },
        },
      ],
    },
    requiredApprovalRole: {
      type: String,
      enum: ["admin", "accountant", "manager", "finance", "senior_approver"],
    },
    approvalHistory: [ApprovalHistorySchema],
    uploadedBy: {
      id: { type: String },
      name: { type: String },
      email: { type: String },
    },
    paidAt: { type: Date },
  },
  { timestamps: true }
);

// Compound index for fast duplicate checking by vendor + invoiceNumber
InvoiceSchema.index({ vendorName: 1, invoiceNumber: 1 });

export const Invoice: Model<IInvoiceDocument> =
  mongoose.models.Invoice || mongoose.model<IInvoiceDocument>("Invoice", InvoiceSchema);
