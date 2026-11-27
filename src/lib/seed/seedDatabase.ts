import { connectToDatabase } from "@/lib/db/mongodb";
import { User } from "@/lib/models/User";
import { Vendor } from "@/lib/models/Vendor";
import { PurchaseOrder } from "@/lib/models/PurchaseOrder";
import { Invoice } from "@/lib/models/Invoice";
import { ApprovalRule } from "@/lib/models/ApprovalRule";
import { AuditLog } from "@/lib/models/AuditLog";
import {
  DEMO_USERS,
  DEMO_VENDORS,
  DEMO_PURCHASE_ORDERS,
  DEMO_INVOICES,
  DEMO_APPROVAL_RULES,
  DEMO_AUDIT_LOGS,
} from "@/lib/seed/demoData";
import { mockStore } from "@/lib/db/mockStore";

export async function seedDatabase(): Promise<{ success: boolean; message: string; counts: any }> {
  // Always reset in-memory store so fallback works immediately
  mockStore.reset();

  try {
    const mongooseConn = await connectToDatabase();
    if (!mongooseConn) {
      return {
        success: true,
        message: "Demo data reset successfully in Mock Store (MongoDB not reachable).",
        counts: {
          users: DEMO_USERS.length,
          vendors: DEMO_VENDORS.length,
          purchaseOrders: DEMO_PURCHASE_ORDERS.length,
          invoices: DEMO_INVOICES.length,
          rules: DEMO_APPROVAL_RULES.length,
        },
      };
    }

    // Clear existing
    await Promise.all([
      User.deleteMany({}),
      Vendor.deleteMany({}),
      PurchaseOrder.deleteMany({}),
      Invoice.deleteMany({}),
      ApprovalRule.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);

    // Insert Users
    const users = await User.insertMany(
      DEMO_USERS.map(({ _id, ...rest }) => rest)
    );

    // Insert Vendors
    const vendors = await Vendor.insertMany(
      DEMO_VENDORS.map(({ _id, ...rest }) => rest)
    );

    // Map vendor IDs to POs
    const vendorMap = new Map(vendors.map((v) => [v.name, v._id]));

    // Insert Purchase Orders
    const pos = await PurchaseOrder.insertMany(
      DEMO_PURCHASE_ORDERS.map(({ _id, vendorName, matchedInvoiceIds, ...rest }) => ({
        ...rest,
        vendorName,
        vendorId: vendorMap.get(vendorName) || vendors[0]._id,
        matchedInvoiceIds: [],
      }))
    );

    // Insert Approval Rules
    const rules = await ApprovalRule.insertMany(
      DEMO_APPROVAL_RULES.map(({ _id, ...rest }) => rest)
    );

    // Insert Invoices
    const invoices = await Invoice.insertMany(
      DEMO_INVOICES.map(({ _id, vendorName, ...rest }) => ({
        ...rest,
        vendorName,
        vendorId: vendorMap.get(vendorName) || vendors[0]._id,
      }))
    );

    // Insert Audit Logs
    await AuditLog.insertMany(
      DEMO_AUDIT_LOGS.map(({ _id, ...rest }) => rest)
    );

    return {
      success: true,
      message: "MongoDB Atlas seeded successfully with complete FinPilot AI demo scenario!",
      counts: {
        users: users.length,
        vendors: vendors.length,
        purchaseOrders: pos.length,
        invoices: invoices.length,
        rules: rules.length,
      },
    };
  } catch (err: any) {
    console.warn("MongoDB connection failed or skipped. Utilizing in-memory mock store.", err?.message);
    return {
      success: true,
      message: "Loaded demo scenario in memory store (MongoDB Atlas offline or not yet configured).",
      counts: {
        users: DEMO_USERS.length,
        vendors: DEMO_VENDORS.length,
        purchaseOrders: DEMO_PURCHASE_ORDERS.length,
        invoices: DEMO_INVOICES.length,
        rules: DEMO_APPROVAL_RULES.length,
      },
    };
  }
}
