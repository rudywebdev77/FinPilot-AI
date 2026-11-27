import mongoose, { Schema, Document, Model } from "mongoose";
import { ILineItem, POStatus } from "@/types";

export interface IPurchaseOrderDocument extends Document {
  poNumber: string;
  vendorId: mongoose.Types.ObjectId;
  vendorName: string;
  orderDate: Date;
  expectedDeliveryDate: Date;
  items: ILineItem[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  status: POStatus;
  notes?: string;
  matchedInvoiceIds: mongoose.Types.ObjectId[];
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

const PurchaseOrderSchema = new Schema<IPurchaseOrderDocument>(
  {
    poNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
    vendorName: { type: String, required: true },
    orderDate: { type: Date, default: Date.now },
    expectedDeliveryDate: { type: Date },
    items: [LineItemSchema],
    subtotal: { type: Number, required: true, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["open", "partially_matched", "matched", "closed"],
      default: "open",
    },
    notes: { type: String },
    matchedInvoiceIds: [{ type: Schema.Types.ObjectId, ref: "Invoice" }],
  },
  { timestamps: true }
);

export const PurchaseOrder: Model<IPurchaseOrderDocument> =
  mongoose.models.PurchaseOrder ||
  mongoose.model<IPurchaseOrderDocument>("PurchaseOrder", PurchaseOrderSchema);
