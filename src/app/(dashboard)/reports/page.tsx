"use client";

import React, { useState, useEffect } from "react";
import { Topbar } from "@/components/layout/Topbar";
import {
  BarChart3,
  Download,
  Building2,
  Calendar,
  Percent,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Receipt,
  FileSpreadsheet,
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { PermissionGuard } from "@/components/auth/PermissionGuard";

export default function ReportsPage() {
  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/reports")
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setReportData(data.report);
        }
      })
      .catch((err) => console.error("Report fetch error:", err))
      .finally(() => setLoading(false));
  }, []);

  const handleExportCSV = () => {
    if (!reportData?.vendorPayables) return;
    const headers = "Vendor,Invoice Count,Pending Invoices,Total Amount\n";
    const rows = reportData.vendorPayables
      .map(
        (v: any) =>
          `"${v.vendor}",${v.invoiceCount},${v.pendingCount},${v.totalAmount.toFixed(2)}`
      )
      .join("\n");

    const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `FinPilot_Financial_Report_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) {
    return (
      <div>
        <Topbar title="Reports" subtitle="Loading financial data..." />
        <div className="p-8 text-center text-slate-500 text-xs">Computing spending and tax summaries...</div>
      </div>
    );
  }

  const { totalSpend, totalTax, effectiveTaxRate, vendorPayables, overdueList } =
    reportData || {};

  return (
    <PermissionGuard
      allowedRoles={["finance", "admin"]}
      fallbackTitle="Reports Access Restricted"
      fallbackMessage="Financial reports and tax summaries are restricted to Finance Managers and Admins. Switch role to access."
    >
      <div>
        <Topbar
          title="Reports"
          subtitle="View spending summaries, vendor totals, and tax reports."
        />

      <div className="p-8 max-w-7xl mx-auto space-y-6">
        {/* Header Action */}
        <div className="flex items-center justify-between">
          <p className="text-xs text-slate-500">
            Real-time aggregate data as of {new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.
          </p>

          <button
            onClick={handleExportCSV}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Export Vendor Payables (CSV)</span>
          </button>
        </div>

        {/* Top Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 block mb-1">
              Gross Invoice Spend
            </span>
            <p className="text-2xl font-bold text-slate-900">
              {formatCurrency(totalSpend || 0)}
            </p>
            <span className="text-[11px] text-emerald-600 font-medium mt-1 block">
              Across all recorded invoices
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 block mb-1">
              Total Incurred Tax
            </span>
            <p className="text-2xl font-bold text-slate-900">
              {formatCurrency(totalTax || 0)}
            </p>
            <span className="text-[11px] text-slate-500 font-medium mt-1 block">
              Effective tax rate: {effectiveTaxRate || 0}%
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 block mb-1">
              Overdue Balances
            </span>
            <p className="text-2xl font-bold text-rose-600">
              {formatCurrency(
                (overdueList || []).reduce((s: number, i: any) => s + (i.totalAmount || 0), 0)
              )}
            </p>
            <span className="text-[11px] text-rose-600 font-medium mt-1 block">
              {overdueList?.length || 0} overdue invoice(s)
            </span>
          </div>
        </div>

        {/* Vendor Wise Payable Breakdown */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-700" />
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Vendor-Wise Spend & Liability Breakdown
              </h4>
            </div>
            <span className="text-xs text-slate-500">{vendorPayables?.length || 0} suppliers</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Vendor Name</th>
                  <th className="py-3 px-4 text-center">Invoices Recorded</th>
                  <th className="py-3 px-4 text-center">Pending Approvals</th>
                  <th className="py-3 px-4 text-right">Aggregate Spend</th>
                  <th className="py-3 px-4 text-right">Share of AP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendorPayables?.map((v: any, idx: number) => {
                  const share = totalSpend > 0 ? (v.totalAmount / totalSpend) * 100 : 0;

                  return (
                    <tr key={idx} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4 font-bold text-slate-900">{v.vendor}</td>
                      <td className="py-3 px-4 text-center text-slate-600">{v.invoiceCount}</td>
                      <td className="py-3 px-4 text-center">
                        {v.pendingCount > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[10px]">
                            {v.pendingCount} pending
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[10px]">0</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900">
                        {formatCurrency(v.totalAmount)}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-600 font-semibold">
                        {share.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Overdue Invoices Report */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-rose-50/50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-rose-600" />
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Overdue Invoices Audit
              </h4>
            </div>
            <span className="text-xs font-semibold text-rose-700">
              {overdueList?.length || 0} Delinquent
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Amount Due</th>
                  <th className="py-3 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overdueList && overdueList.length > 0 ? (
                  overdueList.map((inv: any) => (
                    <tr key={inv._id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{inv.vendorName}</td>
                      <td className="py-3 px-4 text-rose-600 font-semibold">
                        {formatDate(inv.dueDate)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900">
                        {formatCurrency(inv.totalAmount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          OVERDUE
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No overdue invoices currently on file.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </PermissionGuard>
  );
}
