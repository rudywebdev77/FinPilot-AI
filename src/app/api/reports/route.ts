import { NextRequest, NextResponse } from "next/server";
import { mockStore } from "@/lib/db/mockStore";
import { Invoice } from "@/lib/models/Invoice";
import { connectToDatabase } from "@/lib/db/mongodb";
import { computeSpendingTrend } from "@/lib/analytics/spendingTrend";
import { isInvoiceOverdue, getDaysOverdue } from "@/lib/utils";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");

    let invoices: any[] = [];

    const conn = await connectToDatabase();
    if (conn) {
      try {
        invoices = await Invoice.find().sort({ createdAt: -1 }).lean();
      } catch {}
    }

    if (invoices.length === 0) {
      invoices = mockStore.getInvoices();
    }

    if (fromParam || toParam) {
      const fromDate = fromParam ? new Date(`${fromParam}T00:00:00.000Z`) : null;
      const toDate = toParam ? new Date(`${toParam}T23:59:59.999Z`) : null;
      invoices = invoices.filter((inv) => {
        const d = new Date(inv.invoiceDate || inv.createdAt);
        if (isNaN(d.getTime())) return false;
        if (fromDate && !isNaN(fromDate.getTime()) && d < fromDate) return false;
        if (toDate && !isNaN(toDate.getTime()) && d > toDate) return false;
        return true;
      });
    }

    const spendInvoices = invoices.filter((i) =>
      ["pending_approval", "approved", "paid"].includes(i.status)
    );

    const vendorPayablesMap: Record<
      string,
      { totalAmount: number; invoiceCount: number; pendingCount: number }
    > = {};

    for (const inv of spendInvoices) {
      const vName = inv.vendorName || "Unknown";
      if (!vendorPayablesMap[vName]) {
        vendorPayablesMap[vName] = { totalAmount: 0, invoiceCount: 0, pendingCount: 0 };
      }
      vendorPayablesMap[vName].totalAmount += Number(inv.totalAmount) || 0;
      vendorPayablesMap[vName].invoiceCount += 1;
      if (inv.status === "pending_approval") {
        vendorPayablesMap[vName].pendingCount += 1;
      }
    }

    const vendorPayables = Object.entries(vendorPayablesMap)
      .map(([vendor, data]) => ({
        vendor,
        ...data,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    const totalTax = spendInvoices.reduce((sum, i) => sum + (Number(i.taxAmount) || 0), 0);
    const totalSubtotal = spendInvoices.reduce((sum, i) => sum + (Number(i.subtotal) || 0), 0);
    const effectiveTaxRate = totalSubtotal > 0 ? (totalTax / totalSubtotal) * 100 : 0;

    const statusCounts = invoices.reduce((acc: Record<string, number>, i) => {
      acc[i.status] = (acc[i.status] || 0) + 1;
      return acc;
    }, {});

    const overdueList = invoices
      .filter((i) => isInvoiceOverdue(i))
      .map((i) => ({
        ...i,
        daysOverdue: getDaysOverdue(i),
      }))
      .sort((a, b) => b.daysOverdue - a.daysOverdue);

    const monthlyTrend = computeSpendingTrend(spendInvoices, "monthly").map((pt) => ({
      month: pt.label,
      spending: pt.spend,
      invoices: pt.invoices,
    }));

    return NextResponse.json({
      success: true,
      report: {
        totalSpend: spendInvoices.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0),
        totalTax,
        effectiveTaxRate: Number(effectiveTaxRate.toFixed(2)),
        vendorPayables,
        statusCounts,
        overdueList,
        monthlyTrend,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
