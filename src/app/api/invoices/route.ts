import { NextRequest, NextResponse } from "next/server";
import { mockStore } from "@/lib/db/mockStore";
import { Invoice } from "@/lib/models/Invoice";
import { Vendor } from "@/lib/models/Vendor";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getAuthUser } from "@/lib/auth/rbac";
import { getRoleDisplayName } from "@/lib/utils";
import { logAudit } from "@/lib/audit/logger";
import { validateInvoiceData } from "@/lib/validation/invoiceValidator";
import { matchPurchaseOrder } from "@/lib/matching/poMatcher";

function normalizeInvoiceRole(inv: any) {
  const plain = typeof inv?.toObject === "function" ? inv.toObject() : { ...inv };
  if (plain.requiredApprovalRole === "manager") {
    plain.requiredApprovalRole = "finance";
  } else if (plain.requiredApprovalRole === "senior_approver") {
    plain.requiredApprovalRole = "admin";
  }
  return plain;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const vendor = searchParams.get("vendor");
  const search = searchParams.get("search");

  const conn = await connectToDatabase();
  if (conn) {
    try {
      const query: any = {};
      if (status && status !== "all") query.status = status;
      if (vendor) query.vendorName = { $regex: vendor, $options: "i" };
      if (search) {
        query.$or = [
          { invoiceNumber: { $regex: search, $options: "i" } },
          { vendorName: { $regex: search, $options: "i" } },
          { poNumber: { $regex: search, $options: "i" } },
        ];
      }
      const invoices = (
        await Invoice.find(query).select("-rawText").sort({ createdAt: -1 }).lean()
      ).map(normalizeInvoiceRole);
      return NextResponse.json({ success: true, invoices });
    } catch {}
  }

  // Instant in-memory response (< 1ms)
  let invoices = mockStore.getInvoices().map(normalizeInvoiceRole);
  if (status && status !== "all") {
    invoices = invoices.filter((i) => i.status === status);
  }
  if (vendor) {
    invoices = invoices.filter((i) =>
      i.vendorName.toLowerCase().includes(vendor.toLowerCase())
    );
  }
  if (search) {
    const q = search.toLowerCase();
    invoices = invoices.filter(
      (i) =>
        i.invoiceNumber.toLowerCase().includes(q) ||
        i.vendorName.toLowerCase().includes(q) ||
        (i.poNumber && i.poNumber.toLowerCase().includes(q))
    );
  }
  return NextResponse.json({ success: true, invoices });
}

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    const body = await req.json();

    const {
      invoiceNumber,
      vendorName,
      vendorTaxId,
      vendorEmail,
      poNumber,
      invoiceDate,
      dueDate,
      currency = "USD",
      paymentTerms = "Net 30",
      items,
      subtotal,
      taxAmount = 0,
      totalAmount,
      fileName,
      fileType,
      fileUrl,
      extractedText,
    } = body;

    // Block uploading/creating an invoice for an inactive vendor
    if (vendorName && typeof vendorName === "string") {
      const normalizedVendor = vendorName.trim().toLowerCase();
      let matchedVendor: any = null;
      const connCheck = await connectToDatabase();
      if (connCheck) {
        try {
          const allVendors = await Vendor.find({}, { name: 1, status: 1 }).lean();
          matchedVendor = allVendors.find(
            (v: any) => (v.name || "").trim().toLowerCase() === normalizedVendor
          );
        } catch {}
      }
      if (!matchedVendor) {
        matchedVendor = mockStore
          .getVendors()
          .find((v) => v.name.trim().toLowerCase() === normalizedVendor);
      }
      if (matchedVendor && matchedVendor.status === "inactive") {
        return NextResponse.json(
          {
            error: `Vendor "${matchedVendor.name}" is inactive. Activate the vendor before uploading an invoice.`,
          },
          { status: 400 }
        );
      }
    }

    const validationResult = await validateInvoiceData({
      invoiceNumber,
      vendorName,
      invoiceDate,
      dueDate,
      items,
      subtotal,
      taxAmount,
      totalAmount,
    });

    const poMatchResult = await matchPurchaseOrder({
      poNumber,
      vendorName,
      invoiceAmount: totalAmount,
      invoiceItems: items,
    });

    let requiredApprovalRole: any = "finance";
    if (poMatchResult.status === "over_po" || poMatchResult.difference > 0 || totalAmount > 5000) {
      requiredApprovalRole = "admin";
    }

    const invoicePayload: any = {
      invoiceNumber,
      vendorName,
      vendorTaxId,
      vendorEmail,
      poNumber,
      invoiceDate: new Date(invoiceDate),
      dueDate: new Date(dueDate),
      currency,
      paymentTerms,
      items: items || [],
      subtotal: Number(subtotal),
      taxAmount: Number(taxAmount),
      totalAmount: Number(totalAmount),
      fileName,
      fileType,
      fileUrl,
      extractedText,
      status: "pending_approval",
      validationResult,
      poMatchResult,
      requiredApprovalRole,
      approvalHistory: [
        {
          step: 1,
          approverRole: authUser?.role || "accountant",
          approverId: authUser?.userId || "usr_accountant_01",
          approverName: authUser?.name || "Rachel Green",
          action: "requested_review",
          comments:
            poMatchResult.difference > 0
              ? `Invoice submitted with PO discrepancy: +$${poMatchResult.difference.toFixed(2)}. Escalated to ${getRoleDisplayName("admin")}.`
              : `Invoice extracted & validated. Routed to ${getRoleDisplayName(requiredApprovalRole)}.`,
          timestamp: new Date().toISOString(),
        },
      ],
      uploadedBy: {
        id: authUser?.userId || "usr_accountant_01",
        name: authUser?.name || "Rachel Green",
        email: authUser?.email || "accountant@finpilot.ai",
      },
    };

    let savedInvoice: any = null;
    const conn = await connectToDatabase();
    if (conn) {
      try {
        savedInvoice = await Invoice.create(invoicePayload);
      } catch {}
    }

    if (!savedInvoice) {
      savedInvoice = mockStore.createInvoice({
        ...invoicePayload,
        invoiceDate: invoicePayload.invoiceDate.toISOString(),
        dueDate: invoicePayload.dueDate.toISOString(),
      });
    }

    await logAudit({
      userId: authUser?.userId || "usr_accountant_01",
      userName: authUser?.name || "Rachel Green",
      userRole: authUser?.role || "accountant",
      action: "INVOICE_UPLOAD",
      entityType: "Invoice",
      entityId: savedInvoice._id.toString(),
      details: {
        invoiceNumber,
        vendorName,
        totalAmount,
        poNumber,
        poDiscrepancy: poMatchResult.difference,
        requiredRole: requiredApprovalRole,
      },
    });

    return NextResponse.json({ success: true, invoice: savedInvoice }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
