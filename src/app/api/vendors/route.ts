import { NextRequest, NextResponse } from "next/server";
import { mockStore } from "@/lib/db/mockStore";
import { Vendor } from "@/lib/models/Vendor";
import { Invoice } from "@/lib/models/Invoice";
import { PurchaseOrder } from "@/lib/models/PurchaseOrder";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getAuthUser } from "@/lib/auth/rbac";
import { logAudit } from "@/lib/audit/logger";
import { isInvoiceOverdue } from "@/lib/utils";

const TAX_ID_REGEX = /^\d{2}-\d{7}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getCodeSequence(code?: string): number {
  if (!code) return Number.MAX_SAFE_INTEGER;
  const match = code.match(/(\d+)$/);
  return match ? parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

function attachVendorStats<T extends { _id: any; name: string; vendorCode?: string; invoiceCount?: number }>(
  vendors: T[],
  invoices: any[],
  purchaseOrders: any[]
) {
  return vendors
    .map((v) => {
      const idStr = String(v._id);
      const nameKey = (v.name || "").trim().toLowerCase();

      const matchedInvoices = invoices.filter(
        (inv) =>
          (inv.vendorId && String(inv.vendorId) === idStr) ||
          (inv.vendorName || "").trim().toLowerCase() === nameKey
      );
      const matchedPOs = purchaseOrders.filter(
        (po) =>
          (po.vendorId && String(po.vendorId) === idStr) ||
          (po.vendorName || "").trim().toLowerCase() === nameKey
      );

      const totalSpend = matchedInvoices.reduce(
        (sum, inv) => sum + (Number(inv.totalAmount) || 0),
        0
      );
      const invoiceCount = matchedInvoices.length;
      const openInvoices = matchedInvoices.filter(
        (inv) => inv.status !== "paid" && inv.status !== "rejected"
      );
      const openInvoiceCount = openInvoices.length;
      const outstandingBalance = openInvoices.reduce(
        (sum, inv) => sum + (Number(inv.totalAmount) || 0),
        0
      );
      const overdueBalance = matchedInvoices
        .filter((inv) => isInvoiceOverdue(inv))
        .reduce((sum, inv) => sum + (Number(inv.totalAmount) || 0), 0);

      const hasRecords = invoiceCount > 0 || matchedPOs.length > 0;

      return {
        ...v,
        totalSpend,
        invoiceCount,
        openInvoiceCount,
        outstandingBalance,
        overdueBalance,
        hasRecords,
      };
    })
    .sort((a, b) => getCodeSequence(a.vendorCode) - getCodeSequence(b.vendorCode));
}

export async function GET(req: NextRequest) {
  const conn = await connectToDatabase();
  if (conn) {
    try {
      const [vendors, invoices, purchaseOrders] = await Promise.all([
        Vendor.find().lean(),
        Invoice.find().lean(),
        PurchaseOrder.find({}, { vendorId: 1, vendorName: 1 }).lean(),
      ]);
      return NextResponse.json({
        success: true,
        vendors: attachVendorStats(vendors as any[], invoices as any[], purchaseOrders as any[]),
      });
    } catch {}
  }
  const vendors = attachVendorStats(
    mockStore.getVendors(),
    mockStore.getInvoices(),
    mockStore.getPurchaseOrders()
  );
  return NextResponse.json({ success: true, vendors });
}

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { error: "Authentication required to add vendors." },
        { status: 401 }
      );
    }
    if (!["admin", "finance"].includes(authUser.role)) {
      return NextResponse.json(
        { error: "Only Admin or Finance users can add vendors." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { name, vendorCode, taxId, email, paymentTerms, address, phone, status } = body;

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

    if (!taxId || typeof taxId !== "string" || !TAX_ID_REGEX.test(taxId.trim())) {
      return NextResponse.json(
        { error: "Tax ID / EIN must match format XX-XXXXXXX (e.g. 12-3456789)." },
        { status: 400 }
      );
    }

    if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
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
      phone: typeof phone === "string" ? phone.trim() : "",
      paymentTerms: paymentTerms || "Net 30",
      status: status === "inactive" ? ("inactive" as const) : ("active" as const),
      address: {
        street: address?.street?.trim() || "",
        city: address?.city?.trim() || "",
        state: address?.state?.trim() || "",
        zipCode: address?.zipCode?.trim() || "",
        country: address?.country?.trim() || "USA",
      },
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

    await logAudit({
      userId: authUser?.userId || "user_sys",
      userName: authUser?.name || "User",
      userRole: authUser?.role || "admin",
      action: "VENDOR_CREATE",
      entityType: "Vendor",
      entityId: String(newVendor._id),
      details: {
        vendorName: newVendor.name,
        vendorCode: newVendor.vendorCode,
        summary: `Vendor ${newVendor.name} (${newVendor.vendorCode}) created by ${authUser?.name || "User"}`,
      },
    });

    return NextResponse.json({ success: true, vendor: newVendor }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to create vendor" }, { status: 500 });
  }
}
