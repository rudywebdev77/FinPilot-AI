import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { mockStore } from "@/lib/db/mockStore";
import { Invoice } from "@/lib/models/Invoice";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getAuthUser } from "@/lib/auth/rbac";
import { logAudit } from "@/lib/audit/logger";

async function findInvoiceById(id: string) {
  const conn = await connectToDatabase();
  if (conn && mongoose.Types.ObjectId.isValid(id)) {
    try {
      const invoice = await Invoice.findById(id);
      if (invoice) return { invoice, isMongo: true };
    } catch {}
  }
  const mockInvoice = mockStore.getInvoiceById(id);
  if (mockInvoice) return { invoice: mockInvoice, isMongo: false };
  return null;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const found = await findInvoiceById(id);
  if (!found) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  const plain =
    typeof (found.invoice as any)?.toObject === "function"
      ? (found.invoice as any).toObject()
      : { ...found.invoice };
  if (plain.requiredApprovalRole === "manager") {
    plain.requiredApprovalRole = "finance";
  } else if (plain.requiredApprovalRole === "senior_approver") {
    plain.requiredApprovalRole = "admin";
  }
  return NextResponse.json({ success: true, invoice: plain });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const authUser = getAuthUser(req);
  const updates = await req.json();

  const found = await findInvoiceById(id);
  if (!found) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  if (found.invoice.status === "approved" || found.invoice.status === "paid") {
    return NextResponse.json(
      { error: "Approved or paid invoices cannot be edited. Void or reverse the invoice instead." },
      { status: 403 }
    );
  }

  const conn = await connectToDatabase();
  let updatedInvoice: any = null;
  if (conn && mongoose.Types.ObjectId.isValid(id)) {
    try {
      const updated = await Invoice.findByIdAndUpdate(id, updates, { new: true });
      if (updated) updatedInvoice = updated;
    } catch {}
  }

  const updatedMock = mockStore.updateInvoice(id, updates);
  if (!updatedInvoice) updatedInvoice = updatedMock;

  if (!updatedInvoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  await logAudit({
    userId: authUser?.userId || "usr_admin_01",
    userName: authUser?.name || "Admin",
    userRole: authUser?.role || "admin",
    action: "INVOICE_UPDATE",
    entityType: "Invoice",
    entityId: id,
    details: {
      invoiceNumber: updatedInvoice.invoiceNumber,
      vendorName: updatedInvoice.vendorName,
    },
  });

  return NextResponse.json({ success: true, invoice: updatedInvoice });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const authUser = getAuthUser(req);

  if (authUser && authUser.role !== "admin") {
    return NextResponse.json(
      { error: "Only Administrators are authorized to delete invoices." },
      { status: 403 }
    );
  }

  const found = await findInvoiceById(id);
  if (!found) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  if (found.invoice.status !== "draft" && found.invoice.status !== "rejected") {
    return NextResponse.json(
      { error: "Only draft or rejected invoices can be deleted. Approved invoices must be voided." },
      { status: 403 }
    );
  }

  const conn = await connectToDatabase();
  if (conn && mongoose.Types.ObjectId.isValid(id)) {
    try {
      await Invoice.findByIdAndDelete(id);
    } catch {}
  }
  mockStore.deleteInvoice(id);

  await logAudit({
    userId: authUser?.userId || "usr_admin_01",
    userName: authUser?.name || "Admin",
    userRole: authUser?.role || "admin",
    action: "INVOICE_DELETE",
    entityType: "Invoice",
    entityId: id,
    details: {
      invoiceNumber: found.invoice.invoiceNumber,
      vendorName: found.invoice.vendorName,
    },
  });

  return NextResponse.json({ success: true, message: "Invoice deleted" });
}
