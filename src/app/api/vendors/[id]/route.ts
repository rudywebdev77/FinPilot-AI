import { NextRequest, NextResponse } from "next/server";
import { mockStore } from "@/lib/db/mockStore";
import { Vendor } from "@/lib/models/Vendor";
import { Invoice } from "@/lib/models/Invoice";
import { PurchaseOrder } from "@/lib/models/PurchaseOrder";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getAuthUser } from "@/lib/auth/rbac";
import { logAudit } from "@/lib/audit/logger";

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
      const vendor = await Vendor.findById(id);
      if (vendor) {
        return NextResponse.json({ success: true, vendor });
      }
    } catch {}
  }

  const mockVendor = mockStore.getVendorById(id);
  if (!mockVendor) {
    return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, vendor: mockVendor });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = getAuthUser(req);
    const { id } = await params;
    const body = await req.json();

    const { name, vendorCode, taxId, email, paymentTerms, status, address, phone } = body;

    // Field validations if provided
    if (name !== undefined && (typeof name !== "string" || name.trim().length < 2)) {
      return NextResponse.json(
        { error: "Vendor name must be at least 2 characters." },
        { status: 400 }
      );
    }

    if (email !== undefined) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        return NextResponse.json(
          { error: "Please provide a valid billing email address." },
          { status: 400 }
        );
      }
    }

    if (status !== undefined && !["active", "inactive"].includes(status)) {
      return NextResponse.json(
        { error: "Status must be either 'active' or 'inactive'." },
        { status: 400 }
      );
    }

    const updates: any = {};
    if (name !== undefined) updates.name = name.trim();
    if (vendorCode !== undefined) updates.vendorCode = vendorCode.trim().toUpperCase();
    if (taxId !== undefined) updates.taxId = taxId.trim();
    if (email !== undefined) updates.email = email.trim().toLowerCase();
    if (paymentTerms !== undefined) updates.paymentTerms = paymentTerms;
    if (status !== undefined) updates.status = status;
    if (address !== undefined) updates.address = address;
    if (phone !== undefined) updates.phone = phone;

    let previousStatus: string | undefined;
    let updatedVendor: any = null;
    const conn = await connectToDatabase();
    if (conn) {
      try {
        const existing = await Vendor.findById(id).lean();
        if (existing) {
          previousStatus = (existing as any).status;
          updatedVendor = await Vendor.findByIdAndUpdate(id, updates, { new: true });
        }
      } catch {}
    }

    if (!updatedVendor) {
      const existingMock = mockStore.getVendorById(id);
      if (existingMock) {
        previousStatus = existingMock.status;
        updatedVendor = mockStore.updateVendor(id, updates);
      }
    }

    if (!updatedVendor) {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    const isDeactivation = updates.status === "inactive" && previousStatus !== "inactive";

    await logAudit({
      userId: authUser?.userId || "user_sys",
      userName: authUser?.name || "User",
      userRole: authUser?.role || "admin",
      action: isDeactivation ? "VENDOR_DEACTIVATE" : "VENDOR_UPDATE",
      entityType: "Vendor",
      entityId: id,
      details: {
        vendorName: updatedVendor.name,
        vendorCode: updatedVendor.vendorCode,
        status: updatedVendor.status,
        ...(previousStatus ? { previousStatus } : {}),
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
    const { id } = await params;

    let deleted = false;
    let vendorName = "";
    let vendorCode = "";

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
        deleted = mockStore.deleteVendor(id);
      }
    }

    if (!deleted) {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    await logAudit({
      userId: authUser?.userId || "user_sys",
      userName: authUser?.name || "User",
      userRole: authUser?.role || "admin",
      action: "VENDOR_DELETE",
      entityType: "Vendor",
      entityId: id,
      details: { vendorName, vendorCode },
    });

    return NextResponse.json({ success: true, message: `Vendor ${vendorName} deleted successfully` });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to delete vendor" },
      { status: 500 }
    );
  }
}
