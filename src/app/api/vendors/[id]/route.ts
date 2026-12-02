import { NextRequest, NextResponse } from "next/server";
import { mockStore } from "@/lib/db/mockStore";
import { Vendor } from "@/lib/models/Vendor";
import { Invoice } from "@/lib/models/Invoice";
import { PurchaseOrder } from "@/lib/models/PurchaseOrder";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getAuthUser } from "@/lib/auth/rbac";
import { logAudit } from "@/lib/audit/logger";

const TAX_ID_REGEX = /^\d{2}-\d{7}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const conn = await connectToDatabase();
  if (conn) {
    try {
      const vendor = await Vendor.findById(id).lean();
      if (vendor) {
        const nameRegex = new RegExp(`^${escapeRegex((vendor as any).name.trim())}$`, "i");
        const [invoices, purchaseOrders] = await Promise.all([
          Invoice.find({ $or: [{ vendorId: id }, { vendorName: nameRegex }] })
            .sort({ invoiceDate: -1 })
            .lean(),
          PurchaseOrder.find({ $or: [{ vendorId: id }, { vendorName: nameRegex }] })
            .sort({ orderDate: -1 })
            .lean(),
        ]);
        return NextResponse.json({ success: true, vendor, invoices, purchaseOrders });
      }
    } catch {}
  }

  const mockVendor = mockStore.getVendorById(id);
  if (!mockVendor) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  const nameKey = mockVendor.name.trim().toLowerCase();
  const invoices = mockStore
    .getInvoices()
    .filter(
      (inv) => inv.vendorId === id || (inv.vendorName || "").trim().toLowerCase() === nameKey
    );
  const purchaseOrders = mockStore
    .getPurchaseOrders()
    .filter(
      (po) => po.vendorId === id || (po.vendorName || "").trim().toLowerCase() === nameKey
    );

  return NextResponse.json({ success: true, vendor: mockVendor, invoices, purchaseOrders });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { error: "Authentication required to edit vendors." },
        { status: 401 }
      );
    }
    if (!["admin", "finance"].includes(authUser.role)) {
      return NextResponse.json(
        { error: "Only Admin or Finance users can edit vendors." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await req.json();

    const { name, vendorCode, taxId, email, paymentTerms, status, address, phone } = body;

    if (name !== undefined && (typeof name !== "string" || name.trim().length < 2)) {
      return NextResponse.json(
        { error: "Vendor name must be at least 2 characters." },
        { status: 400 }
      );
    }

    if (email !== undefined && (typeof email !== "string" || !EMAIL_REGEX.test(email.trim()))) {
      return NextResponse.json(
        { error: "Please provide a valid billing email address." },
        { status: 400 }
      );
    }

    if (taxId !== undefined && (typeof taxId !== "string" || !TAX_ID_REGEX.test(taxId.trim()))) {
      return NextResponse.json(
        { error: "Tax ID / EIN must match format XX-XXXXXXX (e.g. 12-3456789)." },
        { status: 400 }
      );
    }

    if (status !== undefined && !["active", "inactive"].includes(status)) {
      return NextResponse.json(
        { error: "Status must be either 'active' or 'inactive'." },
        { status: 400 }
      );
    }

    let existingVendor: any = null;
    const conn = await connectToDatabase();
    if (conn) {
      try {
        existingVendor = await Vendor.findById(id).lean();
      } catch {}
    }
    if (!existingVendor) {
      existingVendor = mockStore.getVendorById(id);
    }
    if (!existingVendor) {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    // Vendor Code is immutable once created
    if (
      vendorCode !== undefined &&
      typeof vendorCode === "string" &&
      vendorCode.trim().toUpperCase() !== String(existingVendor.vendorCode).toUpperCase()
    ) {
      return NextResponse.json(
        { error: "Vendor Code is locked after creation and cannot be changed." },
        { status: 400 }
      );
    }

    // Tax ID changes are restricted to Admin only
    if (
      taxId !== undefined &&
      taxId.trim() !== String(existingVendor.taxId || "").trim() &&
      authUser &&
      authUser.role !== "admin"
    ) {
      return NextResponse.json(
        { error: "Only Admin can change a vendor's Tax ID." },
        { status: 403 }
      );
    }

    const updates: any = {};
    if (name !== undefined) updates.name = name.trim();
    if (taxId !== undefined) updates.taxId = taxId.trim();
    if (email !== undefined) updates.email = email.trim().toLowerCase();
    if (paymentTerms !== undefined) updates.paymentTerms = paymentTerms;
    if (status !== undefined) updates.status = status;
    if (address !== undefined) updates.address = address;
    if (phone !== undefined) updates.phone = phone;

    let updatedVendor: any = null;
    if (conn) {
      try {
        updatedVendor = await Vendor.findByIdAndUpdate(id, updates, { new: true });
      } catch {}
    }
    if (!updatedVendor) {
      updatedVendor = mockStore.updateVendor(id, updates);
    }
    if (!updatedVendor) {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    const actorName = authUser?.name || "User";
    const changedFields: string[] = [];
    if (updates.name && updates.name !== existingVendor.name) {
      changedFields.push(`Name changed (${existingVendor.name} → ${updates.name})`);
    }
    if (updates.email && updates.email !== existingVendor.email) {
      changedFields.push(`Email changed (${existingVendor.email} → ${updates.email})`);
    }
    if (updates.taxId && updates.taxId !== existingVendor.taxId) {
      changedFields.push(`Tax ID changed (${existingVendor.taxId} → ${updates.taxId})`);
    }
    if (updates.paymentTerms && updates.paymentTerms !== existingVendor.paymentTerms) {
      changedFields.push(`Payment terms changed (${existingVendor.paymentTerms} → ${updates.paymentTerms})`);
    }
    if (updates.status && updates.status !== existingVendor.status) {
      changedFields.push(`Status changed (${existingVendor.status} → ${updates.status})`);
    }
    if (updates.address) {
      const prevAddr = `${existingVendor.address?.city || ""}, ${existingVendor.address?.state || ""}, ${existingVendor.address?.country || "USA"}`;
      const nextAddr = `${updates.address?.city || ""}, ${updates.address?.state || ""}, ${updates.address?.country || "USA"}`;
      if (prevAddr !== nextAddr) {
        changedFields.push("Address updated");
      }
    }

    const isDeactivation = updates.status === "inactive" && existingVendor.status !== "inactive";
    const summary =
      changedFields.length > 0
        ? `${changedFields.join("; ")} by ${actorName}`
        : `Vendor ${updatedVendor.name} updated by ${actorName}`;

    await logAudit({
      userId: authUser?.userId || "user_sys",
      userName: actorName,
      userRole: authUser?.role || "admin",
      action: isDeactivation ? "VENDOR_DEACTIVATE" : "VENDOR_UPDATE",
      entityType: "Vendor",
      entityId: id,
      details: {
        vendorName: updatedVendor.name,
        vendorCode: updatedVendor.vendorCode,
        status: updatedVendor.status,
        previousStatus: existingVendor.status,
        summary,
        updates,
      },
    });

    return NextResponse.json({ success: true, vendor: updatedVendor });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to update vendor" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) {
      return NextResponse.json(
        { error: "Authentication required to delete vendors." },
        { status: 401 }
      );
    }
    if (!["admin", "finance"].includes(authUser.role)) {
      return NextResponse.json(
        { error: "Only Admin or Finance users can delete vendors." },
        { status: 403 }
      );
    }
    const { id } = await params;

    let reason = "";
    try {
      const body = await req.json();
      if (typeof body?.reason === "string") {
        reason = body.reason.trim();
      }
    } catch {}

    let deleted = false;
    let vendorName = "";
    let vendorCode = "";
    let taxId = "";
    let status = "";

    const conn = await connectToDatabase();
    if (conn) {
      try {
        const found = await Vendor.findById(id);
        if (found) {
          const nameRegex = new RegExp(`^${escapeRegex(found.name.trim())}$`, "i");
          const [invCount, poCount] = await Promise.all([
            Invoice.countDocuments({ $or: [{ vendorId: id }, { vendorName: nameRegex }] }),
            PurchaseOrder.countDocuments({ $or: [{ vendorId: id }, { vendorName: nameRegex }] }),
          ]);
          if (invCount > 0 || poCount > 0 || (found.invoiceCount || 0) > 0) {
            return NextResponse.json(
              { error: "Has invoices, deactivate instead" },
              { status: 409 }
            );
          }
          vendorName = found.name;
          vendorCode = found.vendorCode;
          taxId = found.taxId;
          status = found.status;
          await Vendor.findByIdAndDelete(id);
          deleted = true;
        }
      } catch {}
    }

    if (!deleted) {
      const mockV = mockStore.getVendorById(id);
      if (mockV) {
        const nameKey = mockV.name.trim().toLowerCase();
        const hasMockInvoice = mockStore
          .getInvoices()
          .some(
            (inv) =>
              inv.vendorId === id || (inv.vendorName || "").trim().toLowerCase() === nameKey
          );
        const hasMockPo = mockStore
          .getPurchaseOrders()
          .some(
            (po) => po.vendorId === id || (po.vendorName || "").trim().toLowerCase() === nameKey
          );
        if (hasMockInvoice || hasMockPo || (mockV.invoiceCount || 0) > 0) {
          return NextResponse.json(
            { error: "Has invoices, deactivate instead" },
            { status: 409 }
          );
        }
        vendorName = mockV.name;
        vendorCode = mockV.vendorCode;
        taxId = mockV.taxId;
        status = mockV.status;
        deleted = mockStore.deleteVendor(id);
      }
    }

    if (!deleted) {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    const summary = `Vendor ${vendorName} (${vendorCode}, Tax ID: ${taxId || "N/A"}, Status: ${status || "active"}) deleted by ${authUser.name}${reason ? ` — Reason: ${reason}` : ""}`;

    await logAudit({
      userId: authUser.userId,
      userName: authUser.name,
      userRole: authUser.role,
      action: "VENDOR_DELETE",
      entityType: "Vendor",
      entityId: id,
      details: {
        vendorName,
        vendorCode,
        taxId,
        status,
        ...(reason ? { reason } : {}),
        summary,
      },
    });

    return NextResponse.json({ success: true, message: `Vendor ${vendorName} deleted successfully` });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to delete vendor" },
      { status: 500 }
    );
  }
}
