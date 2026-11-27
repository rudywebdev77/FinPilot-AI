import { NextRequest, NextResponse } from "next/server";
import { mockStore } from "@/lib/db/mockStore";
import { PurchaseOrder } from "@/lib/models/PurchaseOrder";
import { connectToDatabase } from "@/lib/db/mongodb";

export async function GET(req: NextRequest) {
  const conn = await connectToDatabase();
  if (conn) {
    try {
      const pos = await PurchaseOrder.find().sort({ createdAt: -1 });
      return NextResponse.json({ success: true, purchaseOrders: pos });
    } catch {}
  }
  const pos = mockStore.getPurchaseOrders();
  return NextResponse.json({ success: true, purchaseOrders: pos });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { poNumber, vendorName, items, notes } = body;

    // Server-side validation
    if (!poNumber || typeof poNumber !== "string" || poNumber.trim().length < 2) {
      return NextResponse.json(
        { error: "PO Number is required." },
        { status: 400 }
      );
    }

    if (!vendorName || typeof vendorName !== "string" || vendorName.trim().length < 2) {
      return NextResponse.json(
        { error: "Vendor name is required." },
        { status: 400 }
      );
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "At least one line item is required." },
        { status: 400 }
      );
    }

    for (const item of items) {
      if (!item.description || item.description.trim().length === 0) {
        return NextResponse.json(
          { error: "Line item description cannot be empty." },
          { status: 400 }
        );
      }
      if (typeof item.quantity !== "number" || item.quantity <= 0) {
        return NextResponse.json(
          { error: "Line item quantity must be greater than 0." },
          { status: 400 }
        );
      }
      if (typeof item.unitPrice !== "number" || item.unitPrice <= 0) {
        return NextResponse.json(
          { error: "Line item unit price must be greater than 0." },
          { status: 400 }
        );
      }
    }

    const subtotal = (items || []).reduce(
      (sum: number, it: any) => sum + (Number(it.amount) || 0),
      0
    );
    const totalAmount = subtotal;

    const payload: any = {
      poNumber: poNumber || `PO-2024-${Math.floor(100 + Math.random() * 900)}`,
      vendorName,
      items: items || [],
      subtotal,
      taxAmount: 0,
      totalAmount,
      status: "open",
      notes,
      orderDate: new Date(),
    };

    let newPO: any = null;
    const conn = await connectToDatabase();
    if (conn) {
      try {
        newPO = await PurchaseOrder.create(payload);
      } catch {}
    }
    if (!newPO) {
      newPO = mockStore.createPurchaseOrder(payload);
    }

    return NextResponse.json({ success: true, purchaseOrder: newPO }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
