import { NextRequest, NextResponse } from "next/server";
import { mockStore } from "@/lib/db/mockStore";
import { Vendor } from "@/lib/models/Vendor";
import { Invoice } from "@/lib/models/Invoice";
import { PurchaseOrder } from "@/lib/models/PurchaseOrder";
import { connectToDatabase } from "@/lib/db/mongodb";

function attachVendorRecords<T extends { _id: any; name: string; invoiceCount?: number }>(
  vendors: T[],
  invoices: { vendorId?: any; vendorName?: string }[],
  purchaseOrders: { vendorId?: any; vendorName?: string }[]
) {
  const recordIds = new Set<string>();
  const recordNames = new Set<string>();

  for (const inv of invoices) {
    if (inv.vendorId) recordIds.add(String(inv.vendorId));
    if (inv.vendorName) recordNames.add(inv.vendorName.trim().toLowerCase());
  }
  for (const po of purchaseOrders) {
    if (po.vendorId) recordIds.add(String(po.vendorId));
    if (po.vendorName) recordNames.add(po.vendorName.trim().toLowerCase());
  }

  return vendors.map((v) => {
    const idStr = String(v._id);
    const nameKey = (v.name || "").trim().toLowerCase();
    const hasRecords =
      recordIds.has(idStr) ||
      recordNames.has(nameKey) ||
      (v.invoiceCount || 0) > 0;
    return { ...v, hasRecords };
  });
}

export async function GET(req: NextRequest) {
  const conn = await connectToDatabase();
  if (conn) {
    try {
      const [vendors, invoices, purchaseOrders] = await Promise.all([
        Vendor.find().sort({ totalSpend: -1 }).lean(),
        Invoice.find({}, { vendorId: 1, vendorName: 1 }).lean(),
        PurchaseOrder.find({}, { vendorId: 1, vendorName: 1 }).lean(),
      ]);
      return NextResponse.json({
        success: true,
        vendors: attachVendorRecords(vendors as any[], invoices as any[], purchaseOrders as any[]),
      });
    } catch {}
  }
  const vendors = attachVendorRecords(
    mockStore.getVendors(),
    mockStore.getInvoices(),
    mockStore.getPurchaseOrders()
  );
  return NextResponse.json({ success: true, vendors });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, vendorCode, taxId, email, paymentTerms } = body;

    // Server-side validation
    if (!name || typeof name !== "string" || name.trim().length < 2) {
      return NextResponse.json(
        { error: "Vendor name is required (at least 2 characters)." },
        { status: 400 }
      );
    }

    if (!vendorCode || typeof vendorCode !== "string" || vendorCode.trim().length < 2) {
      return NextResponse.json(
        { error: "Vendor code is required." },
        { status: 400 }
      );
    }

    if (!taxId || typeof taxId !== "string" || taxId.trim().length < 4) {
      return NextResponse.json(
        { error: "A valid Tax ID / EIN is required." },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email.trim())) {
      return NextResponse.json(
        { error: "A valid billing email address is required." },
        { status: 400 }
      );
    }

    const cleanData = {
      name: name.trim(),
      vendorCode: vendorCode.trim().toUpperCase(),
      taxId: taxId.trim(),
      email: email.trim().toLowerCase(),
      paymentTerms: paymentTerms || "Net 30",
    };

    let newVendor: any = null;
    const conn = await connectToDatabase();
    if (conn) {
      try {
        newVendor = await Vendor.create(cleanData);
      } catch {}
    }
    if (!newVendor) {
      newVendor = mockStore.createVendor(cleanData);
    }
    return NextResponse.json({ success: true, vendor: newVendor }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to create vendor" }, { status: 500 });
  }
}
