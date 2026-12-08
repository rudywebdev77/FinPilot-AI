"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Topbar } from "@/components/layout/Topbar";
import {
  Download,
  Building2,
  Calendar,
  Clock,
  ChevronDown,
  FileText,
  FileSpreadsheet,
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { ReportsSkeleton } from "@/components/ui/Skeleton";
import { downloadVendorPayablesPdf, downloadOverdueAuditPdf } from "@/lib/pdf/invoicePdf";

type DateRangePreset = "all" | "this_month" | "last_30" | "custom";

export default function ReportsPage() {
  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRangePreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [openExportMenu, setOpenExportMenu] = useState<"vendors" | "overdue" | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    const now = new Date();

    if (dateRange === "this_month") {
      const firstDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      params.set("from", firstDay.toISOString().split("T")[0]);
      params.set("to", now.toISOString().split("T")[0]);
    } else if (dateRange === "last_30") {
      const past = new Date(now.getTime() - 30 * 86400000);
      params.set("from", past.toISOString().split("T")[0]);
      params.set("to", now.toISOString().split("T")[0]);
    } else if (dateRange === "custom") {
      if (customFrom) params.set("from", customFrom);
      if (customTo) params.set("to", customTo);
    }

    const url = `/api/reports${params.toString() ? `?${params.toString()}` : ""}`;
    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setReportData(data.report);
        }
      })
      .catch((err) => console.error("Report fetch error:", err))
      .finally(() => setLoading(false));
  }, [dateRange, customFrom, customTo]);

  const escapeHtml = (value: unknown) =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const downloadStyledExcel = (
    filename: string,
    title: string,
    subtitle: string,
    columns: Array<{ label: string; width: number; align?: "left" | "center" | "right" }>,
    rows: Array<Array<{ value: string | number; isCurrency?: boolean }>>,
    totalRow: Array<{ value: string | number; isCurrency?: boolean }>
  ) => {
    const colGroup = columns.map((c) => `<col style="width:${c.width}px;" />`).join("");
    const headerCells = columns
      .map(
        (c) =>
          `<th style="background-color:#1e293b;color:#ffffff;font-weight:700;font-size:11pt;padding:12px 16px;border:1px solid #334155;text-align:${
            c.align || "left"
          };white-space:nowrap;">${escapeHtml(c.label)}</th>`
      )
      .join("");

    const bodyRows = rows
      .map((row, idx) => {
        const bg = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
        const cells = row
          .map((cell, cIdx) => {
            const align = columns[cIdx]?.align || "left";
            const numStyle = cell.isCurrency ? "mso-number-format:'$#,##0.00';" : "";
            return `<td style="background-color:${bg};color:#0f172a;font-size:10.5pt;padding:10px 16px;border:1px solid #cbd5e1;text-align:${align};${numStyle}">${escapeHtml(
              cell.value
            )}</td>`;
          })
          .join("");
        return `<tr>${cells}</tr>`;
      })
      .join("");

    const totalCells = totalRow
      .map((cell, cIdx) => {
        const align = columns[cIdx]?.align || "left";
        const numStyle = cell.isCurrency ? "mso-number-format:'$#,##0.00';" : "";
        return `<td style="background-color:#ecfdf5;color:#065f46;font-weight:700;font-size:11pt;padding:12px 16px;border:1px solid #a7f3d0;text-align:${align};${numStyle}">${escapeHtml(
          cell.value
        )}</td>`;
      })
      .join("");

    const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
<head><meta charset="UTF-8" /></head>
<body style="font-family:Calibri,Arial,sans-serif;margin:16px;">
  <table style="border-collapse:collapse;width:100%;">
    <colgroup>${colGroup}</colgroup>
    <tr>
      <td colspan="${columns.length}" style="background-color:#0f172a;color:#ffffff;font-size:14pt;font-weight:700;padding:14px 16px;border:1px solid #0f172a;">
        ${escapeHtml(title)}
      </td>
    </tr>
    <tr>
      <td colspan="${columns.length}" style="background-color:#0f172a;color:#94a3b8;font-size:10pt;padding:0 16px 12px 16px;border:1px solid #0f172a;">
        ${escapeHtml(subtitle)}
      </td>
    </tr>
    <tr>${headerCells}</tr>
    ${bodyRows}
    <tr>${totalCells}</tr>
  </table>
</body>
</html>`;

    const blob = new Blob(["\uFEFF" + html], {
      type: "application/vnd.ms-excel;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportVendorsCSV = () => {
    if (!reportData?.vendorPayables) return;
    const totalAmountSum = Number(reportData.totalSpend || 0);
    const totalInvCount = reportData.vendorPayables.reduce(
      (s: number, v: any) => s + (v.invoiceCount || 0),
      0
    );
    const totalPendCount = reportData.vendorPayables.reduce(
      (s: number, v: any) => s + (v.pendingCount || 0),
      0
    );

    const today = new Date().toISOString().split("T")[0];
    downloadStyledExcel(
      `vendor-payables-${today}.xls`,
      "FinPilot AI — Vendor Payables Report",
      `Generated on ${today} | Currency: USD`,
      [
        { label: "Vendor Name", width: 240, align: "left" },
        { label: "Invoices Recorded", width: 150, align: "center" },
        { label: "Pending Approvals", width: 150, align: "center" },
        { label: "Aggregate Spend (USD)", width: 180, align: "right" },
        { label: "Share of AP (%)", width: 140, align: "right" },
      ],
      reportData.vendorPayables.map((v: any) => {
        const amount = Number(v.totalAmount || 0);
        const share = totalAmountSum > 0 ? (amount / totalAmountSum) * 100 : 0;
        return [
          { value: v.vendor || "Unknown" },
          { value: v.invoiceCount || 0 },
          { value: v.pendingCount || 0 },
          { value: Number(amount.toFixed(2)), isCurrency: true },
          { value: `${share.toFixed(1)}%` },
        ];
      }),
      [
        { value: "Total" },
        { value: totalInvCount },
        { value: totalPendCount },
        { value: Number(totalAmountSum.toFixed(2)), isCurrency: true },
        { value: reportData.vendorPayables.length > 0 ? "100.0%" : "0.0%" },
      ]
    );
  };

  const handleExportOverdueCSV = () => {
    if (!reportData?.overdueList) return;
    const totalOverdue = reportData.overdueList.reduce(
      (s: number, inv: any) => s + (Number(inv.totalAmount) || 0),
      0
    );

    const today = new Date().toISOString().split("T")[0];
    downloadStyledExcel(
      `overdue-audit-${today}.xls`,
      "FinPilot AI — Overdue Invoices Audit Report",
      `Generated on ${today} | Total Overdue: ${reportData.overdueList.length}`,
      [
        { label: "Invoice #", width: 140, align: "left" },
        { label: "Vendor Name", width: 230, align: "left" },
        { label: "Due Date", width: 140, align: "center" },
        { label: "Days Overdue", width: 130, align: "center" },
        { label: "Amount Due (USD)", width: 170, align: "right" },
        { label: "Status", width: 120, align: "center" },
      ],
      reportData.overdueList.map((inv: any) => [
        { value: inv.invoiceNumber || "N/A" },
        { value: inv.vendorName || "Unknown" },
        { value: formatDate(inv.dueDate) },
        { value: `${inv.daysOverdue || 0} days` },
        { value: Number(Number(inv.totalAmount || 0).toFixed(2)), isCurrency: true },
        { value: "OVERDUE" },
      ]),
      [
        { value: `Total (${reportData.overdueList.length} Overdue)` },
        { value: "" },
        { value: "" },
        { value: "" },
        { value: Number(totalOverdue.toFixed(2)), isCurrency: true },
        { value: "" },
      ]
    );
  };

  if (loading) {
    return (
      <div>
        <Topbar title="Reports" subtitle="Financial spending, payables, and overdue audit." />
        <ReportsSkeleton />
      </div>
    );
  }

  const { totalSpend = 0, totalTax = 0, effectiveTaxRate = 0, vendorPayables = [], overdueList = [] } =
    reportData || {};

  const totalVendorInvoices = vendorPayables.reduce(
    (s: number, v: any) => s + (v.invoiceCount || 0),
    0
  );
  const totalVendorPending = vendorPayables.reduce(
    (s: number, v: any) => s + (v.pendingCount || 0),
    0
  );
  const totalOverdueAmount = overdueList.reduce(
    (s: number, i: any) => s + (Number(i.totalAmount) || 0),
    0
  );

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

        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
          {/* Date Filter & Export Bar */}
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                {[
                  { id: "all", label: "All Time" },
                  { id: "this_month", label: "This Month" },
                  { id: "last_30", label: "Last 30 Days" },
                  { id: "custom", label: "Custom" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDateRange(opt.id as DateRangePreset)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      dateRange === opt.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {dateRange === "custom" && (
                <div className="flex items-center gap-2 text-xs">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="border border-slate-200 bg-white rounded-lg px-2.5 py-1 text-xs text-slate-800"
                  />
                  <span className="text-slate-400">to</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="border border-slate-200 bg-white rounded-lg px-2.5 py-1 text-xs text-slate-800"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 relative">
              {openExportMenu && (
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setOpenExportMenu(null)}
                />
              )}

              <div className="relative z-20">
                <button
                  type="button"
                  onClick={() =>
                    setOpenExportMenu(openExportMenu === "vendors" ? null : "vendors")
                  }
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Vendor Payables</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                </button>
                {openExportMenu === "vendors" && (
                  <div className="absolute right-0 mt-1.5 w-44 bg-white rounded-xl border border-slate-200 shadow-lg py-1 z-30">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenExportMenu(null);
                        downloadVendorPayablesPdf(vendorPayables, totalSpend);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <FileText className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Download PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenExportMenu(null);
                        handleExportVendorsCSV();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Download Excel</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="relative z-20">
                <button
                  type="button"
                  onClick={() =>
                    setOpenExportMenu(openExportMenu === "overdue" ? null : "overdue")
                  }
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <Download className="w-4 h-4 text-rose-600" />
                  <span>Export Overdue Audit</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>
                {openExportMenu === "overdue" && (
                  <div className="absolute right-0 mt-1.5 w-44 bg-white rounded-xl border border-slate-200 shadow-lg py-1 z-30">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenExportMenu(null);
                        downloadOverdueAuditPdf(overdueList);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <FileText className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Download PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenExportMenu(null);
                        handleExportOverdueCSV();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-rose-600" />
                      <span>Download Excel</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Top Summary Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <span className="text-xs font-semibold text-slate-500 block mb-1">
                Gross Invoice Spend
              </span>
              <p className="text-2xl font-bold text-slate-900">
                {formatCurrency(totalSpend)}
              </p>
              <span className="text-[11px] text-emerald-700 font-medium mt-1 block">
                Across all recorded invoices
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <span className="text-xs font-semibold text-slate-500 block mb-1">
                Total Incurred Tax
              </span>
              <p className="text-2xl font-bold text-slate-900">
                {formatCurrency(totalTax)}
              </p>
              <span className="text-[11px] text-slate-600 font-medium mt-1 block">
                Effective tax rate: {effectiveTaxRate}%
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <span className="text-xs font-semibold text-slate-500 block mb-1">
                Overdue Balances
              </span>
              <p className="text-2xl font-bold text-rose-600">
                {formatCurrency(totalOverdueAmount)}
              </p>
              <span className="text-[11px] text-rose-700 font-medium mt-1 block">
                {overdueList.length} overdue invoice{overdueList.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>

          {/* Vendor Wise Payable Breakdown */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-slate-700" />
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Vendor-Wise Spend &amp; Liability Breakdown
                </h4>
              </div>
              <span className="text-xs text-slate-600 font-medium">
                {vendorPayables.length} supplier{vendorPayables.length === 1 ? "" : "s"}
              </span>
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
                  {vendorPayables.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No vendor spend recorded for this period.
                      </td>
                    </tr>
                  ) : (
                    vendorPayables.map((v: any, idx: number) => {
                      const share = totalSpend > 0 ? (v.totalAmount / totalSpend) * 100 : 0;

                      return (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="py-3 px-4 font-bold text-slate-900">{v.vendor}</td>
                          <td className="py-3 px-4 text-center text-slate-800 font-semibold">
                            {v.invoiceCount}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {v.pendingCount > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-xs">
                                {v.pendingCount} pending
                              </span>
                            ) : (
                              <span className="text-slate-700 font-semibold text-xs">0</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900">
                            {formatCurrency(v.totalAmount)}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-700 font-semibold">
                            {share.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {vendorPayables.length > 0 && (
                  <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                    <tr>
                      <td className="py-3 px-4">Total</td>
                      <td className="py-3 px-4 text-center">{totalVendorInvoices}</td>
                      <td className="py-3 px-4 text-center">{totalVendorPending}</td>
                      <td className="py-3 px-4 text-right">{formatCurrency(totalSpend)}</td>
                      <td className="py-3 px-4 text-right">100.0%</td>
                    </tr>
                  </tfoot>
                )}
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
                {overdueList.length} Overdue
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Vendor</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4 text-center">Days Overdue</th>
                    <th className="py-3 px-4 text-right">Amount Due</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overdueList.length > 0 ? (
                    overdueList.map((inv: any) => (
                      <tr key={inv._id} className="hover:bg-slate-50/50">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                          <Link href={`/invoices/${inv._id}`} className="hover:text-indigo-600">
                            {inv.invoiceNumber}
                          </Link>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {inv.vendorName}
                        </td>
                        <td className="py-3 px-4 text-rose-700 font-semibold whitespace-nowrap">
                          {formatDate(inv.dueDate)}
                        </td>
                        <td className="py-3 px-4 text-center font-semibold text-rose-700 whitespace-nowrap">
                          {inv.daysOverdue} {inv.daysOverdue === 1 ? "day" : "days"}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900 whitespace-nowrap">
                          {formatCurrency(inv.totalAmount)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            OVERDUE
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No overdue invoices currently on file.
                      </td>
                    </tr>
                  )}
                </tbody>
                {overdueList.length > 0 && (
                  <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                    <tr>
                      <td className="py-3 px-4" colSpan={4}>
                        Total ({overdueList.length} Overdue)
                      </td>
                      <td className="py-3 px-4 text-right">
                        {formatCurrency(totalOverdueAmount)}
                      </td>
                      <td className="py-3 px-4" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      </div>
    </PermissionGuard>
  );
}
