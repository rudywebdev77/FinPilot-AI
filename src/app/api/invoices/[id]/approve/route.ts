import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, canUserApproveInvoice } from "@/lib/auth/rbac";
import { getRoleDisplayName } from "@/lib/utils";
import { mockStore } from "@/lib/db/mockStore";
import { Invoice } from "@/lib/models/Invoice";
import { Vendor } from "@/lib/models/Vendor";
import { connectToDatabase } from "@/lib/db/mongodb";
import { logAudit } from "@/lib/audit/logger";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authUser = getAuthUser(req) || {
      userId: "usr_senior_01",
      name: "David Montgomery",
      email: "senior@finpilot.ai",
      role: "senior_approver" as const,
      department: "VP of Finance",
    };

    const { action, comments } = await req.json(); // "approved" | "rejected" | "requested_review" | "voided" | "paid"

    if (!["approved", "rejected", "requested_review", "voided", "paid"].includes(action)) {
      return NextResponse.json({ error: "Invalid approval action." }, { status: 400 });
    }

    // Load invoice
    let invoice: any = null;
    try {
      await connectToDatabase();
      invoice = await Invoice.findById(id);
    } catch {
      invoice = mockStore.getInvoiceById(id);
    }

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const hasDiscrepancy =
      invoice.poMatchResult?.status === "over_po" ||
      (invoice.poMatchResult?.difference && invoice.poMatchResult.difference > 0);

    if (action === "paid") {
      if (!["finance", "admin", "senior_approver"].includes(authUser.role)) {
        return NextResponse.json(
          { error: "Only Finance Managers or Administrators can mark an invoice as paid." },
          { status: 403 }
        );
      }
      if (invoice.status !== "approved") {
        return NextResponse.json(
          { error: "Only approved invoices can be marked as paid." },
          { status: 400 }
        );
      }
    } else if (action === "voided") {
      if (!["finance", "admin", "senior_approver"].includes(authUser.role)) {
        return NextResponse.json(
          { error: "Only Finance Managers or Administrators can void/reverse an approved invoice." },
          { status: 403 }
        );
      }
      if (invoice.status !== "approved") {
        return NextResponse.json(
          { error: "Only approved invoices can be voided/reversed." },
          { status: 400 }
        );
      }
      if (!comments || !String(comments).trim()) {
        return NextResponse.json(
          { error: "A reason is required to void/reverse an approved invoice." },
          { status: 400 }
        );
      }
    } else {
      if (action === "approved") {
        const normalizedVendor = (invoice.vendorName || "").trim().toLowerCase();
        let matchedVendor: any = null;
        try {
          const conn = await connectToDatabase();
          if (conn) {
            if (invoice.vendorId) {
              matchedVendor = await Vendor.findById(invoice.vendorId).lean();
            }
            if (!matchedVendor && normalizedVendor) {
              const allVendors = await Vendor.find({}, { name: 1, status: 1 }).lean();
              matchedVendor = allVendors.find(
                (v: any) => (v.name || "").trim().toLowerCase() === normalizedVendor
              );
            }
          }
        } catch {}
        if (!matchedVendor) {
          matchedVendor = mockStore
            .getVendors()
            .find(
              (v) =>
                (invoice.vendorId && v._id === String(invoice.vendorId)) ||
                v.name.trim().toLowerCase() === normalizedVendor
            );
        }
        if (matchedVendor && matchedVendor.status === "inactive") {
          return NextResponse.json(
            {
              error: `Cannot approve invoice: vendor "${matchedVendor.name}" is inactive. Activate the vendor first.`,
            },
            { status: 400 }
          );
        }
      }

      // Enforce role-based approval limits
      const check = canUserApproveInvoice(authUser.role, invoice.totalAmount, hasDiscrepancy);
      if (!check.canApprove && action === "approved") {
        return NextResponse.json(
          {
            error:
              check.reason ||
              `Your role (${authUser.role}) does not have permission to approve this $${invoice.totalAmount.toLocaleString()} invoice.`,
          },
          { status: 403 }
        );
      }
    }

    const newStatus =
      action === "paid"
        ? "paid"
        : action === "approved"
        ? "approved"
        : action === "rejected" || action === "voided"
        ? "rejected"
        : "pending_approval";

    const isAdminOverride =
      action === "approved" &&
      authUser.role === "admin" &&
      invoice.requiredApprovalRole &&
      invoice.requiredApprovalRole !== "admin";

    const historyEntry = {
      step: (invoice.approvalHistory?.length || 0) + 1,
      approverRole: authUser.role,
      approverId: authUser.userId,
      approverName: authUser.name,
      action,
      comments:
        (typeof comments === "string" && comments.trim()) ||
        (isAdminOverride
          ? `Approved via System Admin override by ${authUser.name}.`
          : `Invoice ${action} by ${authUser.name} (${getRoleDisplayName(authUser.role)}).`),
      timestamp: new Date().toISOString(),
    };

    let updatedInvoice: any = null;
    try {
      await connectToDatabase();
      updatedInvoice = await Invoice.findByIdAndUpdate(
        id,
        {
          $set: { status: newStatus },
          $push: { approvalHistory: historyEntry },
        },
        { new: true }
      );
    } catch {
      updatedInvoice = mockStore.updateInvoice(id, {
        status: newStatus,
        approvalHistory: [...(invoice.approvalHistory || []), historyEntry],
      });
    }

    // Write audit log
    await logAudit({
      userId: authUser.userId,
      userName: authUser.name,
      userRole: authUser.role,
      action:
        action === "paid"
          ? "INVOICE_PAID"
          : action === "approved"
          ? "APPROVAL_APPROVED"
          : action === "voided"
          ? "INVOICE_VOIDED"
          : "APPROVAL_REJECTED",
      entityType: "Invoice",
      entityId: id,
      details: {
        invoiceNumber: invoice.invoiceNumber,
        vendor: invoice.vendorName,
        amount: invoice.totalAmount,
        action,
        comments: historyEntry.comments,
        override: isAdminOverride,
        role: authUser.role,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Invoice ${invoice.invoiceNumber} has been ${action}.`,
      invoice: updatedInvoice,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
