import mongoose from "mongoose";
import { ILineItem, IPOMatchResult, POMatchStatus } from "@/types";
import { PurchaseOrder } from "@/lib/models/PurchaseOrder";
import { mockStore } from "@/lib/db/mockStore";

interface MatchPOParams {
  poNumber?: string;
  vendorName: string;
  invoiceAmount: number;
  invoiceItems: ILineItem[];
}

export async function matchPurchaseOrder({
  poNumber,
  vendorName,
  invoiceAmount,
  invoiceItems,
}: MatchPOParams): Promise<IPOMatchResult> {
  let po: any = null;

  // Try Mongoose only if connection is active
  if (mongoose.connection.readyState === 1) {
    try {
      if (poNumber && poNumber.trim() !== "") {
        po = await PurchaseOrder.findOne({
          poNumber: { $regex: new RegExp(`^${poNumber.trim()}$`, "i") },
        });
      }
      if (!po && vendorName) {
        po = await PurchaseOrder.findOne({
          vendorName: { $regex: new RegExp(`^${vendorName.trim()}$`, "i") },
          status: { $in: ["open", "partially_matched"] },
        }).sort({ createdAt: -1 });
      }
    } catch {
      // Fallback
    }
  }

  // Fallback to in-memory mock store
  if (!po && poNumber && poNumber.trim() !== "") {
    po = mockStore.getPurchaseOrderByNumber(poNumber);
  }

  if (!po && vendorName) {
    po = mockStore.purchaseOrders.find(
      (p) =>
        p.vendorName.toLowerCase().includes(vendorName.toLowerCase()) ||
        vendorName.toLowerCase().includes(p.vendorName.toLowerCase())
    );
  }

  if (!po) {
    return {
      isMatched: false,
      poAmount: 0,
      invoiceAmount,
      difference: invoiceAmount,
      status: "unmatched",
      discrepancyReason: poNumber
        ? `Purchase Order "${poNumber}" was not found in active records.`
        : "No matching Purchase Order found for this vendor.",
    };
  }

  const poAmount = po.totalAmount;
  const diff = Number((invoiceAmount - poAmount).toFixed(2));
  let status: POMatchStatus = "exact";
  let discrepancyReason: string | undefined;

  // Check line item matching
  const lineItemMatches: IPOMatchResult["lineItemMatches"] = [];

  for (const invItem of invoiceItems || []) {
    const matchedPoItem = po.items?.find((poi: any) =>
      poi.description.toLowerCase().includes(invItem.description.toLowerCase()) ||
      invItem.description.toLowerCase().includes(poi.description.toLowerCase())
    );

    if (matchedPoItem) {
      const qDiff = invItem.quantity - matchedPoItem.quantity;
      const pDiff = Number((invItem.unitPrice - matchedPoItem.unitPrice).toFixed(2));
      const hasVariance = qDiff !== 0 || Math.abs(pDiff) > 0.01;

      lineItemMatches.push({
        invoiceItem: invItem.description,
        poItem: matchedPoItem.description,
        quantityDiff: qDiff,
        priceDiff: pDiff,
        status: hasVariance ? "variance" : "match",
      });
    } else {
      lineItemMatches.push({
        invoiceItem: invItem.description,
        quantityDiff: invItem.quantity,
        priceDiff: invItem.unitPrice,
        status: "unmatched",
      });
    }
  }

  if (Math.abs(diff) < 0.01) {
    status = "exact";
    discrepancyReason = undefined;
  } else if (diff > 0) {
    status = "over_po";
    discrepancyReason = `Invoice amount ($${invoiceAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}) exceeds Purchase Order ${po.poNumber} ($${poAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}) by $${diff.toLocaleString("en-US", { minimumFractionDigits: 2 })}. Requires Senior Approver sign-off.`;
  } else {
    status = "under_po";
    discrepancyReason = `Invoice is under Purchase Order ${po.poNumber} ($${poAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}) by $${Math.abs(diff).toLocaleString("en-US", { minimumFractionDigits: 2 })}. Partial billing.`;
  }

  return {
    isMatched: true,
    poId: po._id?.toString(),
    poNumber: po.poNumber,
    poAmount,
    invoiceAmount,
    difference: diff,
    status,
    discrepancyReason,
    lineItemMatches,
  };
}
