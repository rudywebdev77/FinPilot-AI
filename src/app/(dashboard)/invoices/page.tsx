"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Topbar } from "@/components/layout/Topbar";
import {
  Receipt,
  Search,
  Filter,
  ArrowUpDown,
  AlertTriangle,
  CheckCircle2,
  Clock,
  UploadCloud,
  ChevronRight,
  ShieldAlert,
  Trash2,
  Download,
  FilePlus2,
} from "lucide-react";
import { downloadInvoicePdf } from "@/lib/pdf/invoicePdf";
import {
  formatCurrency,
  formatDate,
  getStatusBadgeClasses,
  getRoleBadgeColor,
  getRoleDisplayName,
  isInvoiceOverdue,
} from "@/lib/utils";
import { IInvoice } from "@/types";
import { useAuth } from "@/components/auth/AuthProvider";
import { useToast } from "@/components/ui/Toast";
import { fetchWithClientCache, invalidateClientCache } from "@/lib/clientCache";
import { TableRowsSkeleton } from "@/components/ui/Skeleton";

export default function InvoicesPage() {
  const { role } = useAuth();
  const { toast } = useToast();
  const [invoices, setInvoices] = useState<IInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [invoiceToDelete, setInvoiceToDelete] = useState<IInvoice | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const f = new URLSearchParams(window.location.search).get("filter");
      if (f && ["overdue", "discrepancy", "duplicates", "pending_approval", "approved", "paid", "rejected"].includes(f)) {
        setStatusFilter(f);
      }
    }
  }, []);

  const fetchInvoices = async () => {
    try {
      const isSpecialFilter = ["overdue", "discrepancy", "duplicates"].includes(statusFilter);
      let url = "/api/invoices";
      const params = new URLSearchParams();
      if (!isSpecialFilter && statusFilter !== "all") params.append("status", statusFilter);
      if (searchQuery) params.append("search", searchQuery);
      if (params.toString()) url += `?${params.toString()}`;

      const data = await fetchWithClientCache<{ success: boolean; invoices: IInvoice[] }>(url);
      if (data?.success) {
        let list = data.invoices;
        if (statusFilter === "overdue") {
          list = list.filter((i) => isInvoiceOverdue(i));
        } else if (statusFilter === "discrepancy") {
          list = list.filter(
            (i) =>
              i.poMatchResult?.status === "over_po" ||
              (i.poMatchResult?.difference && i.poMatchResult.difference > 0)
          );
        } else if (statusFilter === "duplicates") {
          list = list.filter(
            (i) =>
              i.validationResult?.checks?.duplicateInvoiceNumber ||
              i.validationResult?.errors?.some((e) => e.toLowerCase().includes("duplicate"))
          );
        }
        setInvoices(list);
      }
    } catch (err) {
      console.error("Failed to load invoices:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, [statusFilter, searchQuery]);

  const handleDeleteInvoice = async () => {
    if (!invoiceToDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/invoices/${invoiceToDelete._id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(
          "Invoice Deleted Successfully!",
          `Invoice #${invoiceToDelete.invoiceNumber} has been deleted.`
        );
        setInvoiceToDelete(null);
        invalidateClientCache("/api/invoices");
        fetchInvoices();
      } else {
        const data = await res.json();
        toast.error("Delete Failed", data.error || "Could not delete invoice.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to delete invoice.");
    } finally {
      setDeleting(false);
    }
  };

  const handleMarkAsPaid = async (inv: IInvoice) => {
    setMarkingPaidId(inv._id);
    try {
      const res = await fetch(`/api/invoices/${inv._id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "paid" }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(
          "Invoice Marked as Paid!",
          `Invoice #${inv.invoiceNumber} has been marked as paid.`
        );
        invalidateClientCache("/api/invoices");
        fetchInvoices();
      } else {
        toast.error("Action Failed", data.error || "Could not mark invoice as paid.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to update invoice.");
    } finally {
      setMarkingPaidId(null);
    }
  };

  return (
    <div>
      <Topbar
        title="Invoices"
        subtitle="View and manage all vendor invoices."
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto space-y-6">
        {/* Header Actions */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {["all", "pending_approval", "approved", "paid", "rejected", "overdue"].map((tab) => (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                  statusFilter === tab
                    ? "bg-slate-800 text-white shadow-xs"
                    : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                }`}
              >
                {tab.replace("_", " ")}
              </button>
            ))}
            {(statusFilter === "discrepancy" || statusFilter === "duplicates") && (
              <button
                onClick={() => setStatusFilter("all")}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize bg-amber-100 text-amber-900 border border-amber-300"
              >
                {statusFilter} ×
              </button>
            )}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search vendor, invoice #, PO..."
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            {(role === "accountant" || role === "admin") && (
              <Link
                href="/invoices/create"
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors flex-shrink-0"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Create Invoice</span>
              </Link>
            )}

            <Link
              href="/invoices/upload"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors flex-shrink-0"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Upload Invoice</span>
            </Link>
          </div>
        </div>

        {/* Invoices Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap">Invoice #</th>
                  <th className="py-3 px-4 whitespace-nowrap">Vendor</th>
                  <th className="py-3 px-4 whitespace-nowrap">Issue Date</th>
                  <th className="py-3 px-4 whitespace-nowrap">Due Date</th>
                  <th className="py-3 px-4 whitespace-nowrap">PO Match Status</th>
                  <th className="py-3 px-4 whitespace-nowrap">Total Amount</th>
                  <th className="py-3 px-4 whitespace-nowrap">Approver</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <TableRowsSkeleton rows={5} cols={9} />
                ) : invoices.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500">
                      No invoices found matching criteria.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => {
                    const badge = getStatusBadgeClasses(inv.status);
                    const isOverPO = inv.poMatchResult?.status === "over_po";
                    const isOverdue = isInvoiceOverdue(inv);
                    const lastApproval = [...(inv.approvalHistory || [])]
                      .reverse()
                      .find((h) => h.action === "approved");

                    return (
                      <tr
                        key={inv._id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          isOverPO ? "bg-amber-50/30" : ""
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          <Link
                            href={`/invoices/${inv._id}`}
                            className="hover:text-indigo-600 flex items-center gap-1.5"
                          >
                            <span>{inv.invoiceNumber}</span>
                          </Link>
                        </td>

                        <td className="py-3 px-4">
                          <div>
                            <span className="font-semibold text-slate-900 block truncate max-w-[180px]">
                              {inv.vendorName}
                            </span>
                            {inv.poNumber && (
                              <span className="text-[10px] text-slate-500 font-mono whitespace-nowrap">
                                PO: {inv.poNumber}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {formatDate(inv.invoiceDate)}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {formatDate(inv.dueDate)}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          {inv.poMatchResult?.status === "exact" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>2-Way Match ($0)</span>
                            </span>
                          ) : inv.poMatchResult?.status === "over_po" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              <span>+${inv.poMatchResult.difference.toFixed(2)} Over PO</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              <span>No PO Match</span>
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 font-bold text-slate-900 text-sm whitespace-nowrap">
                          {formatCurrency(inv.totalAmount, inv.currency)}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          {(inv.status === "approved" || inv.status === "paid") && lastApproval ? (
                            <div className="flex items-center gap-1.5 whitespace-nowrap">
                              <span className="font-semibold text-slate-800">
                                {lastApproval.approverName}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${getRoleBadgeColor(
                                  lastApproval.approverRole
                                )}`}
                              >
                                {getRoleDisplayName(lastApproval.approverRole)}
                              </span>
                            </div>
                          ) : (
                            <span
                              className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${getRoleBadgeColor(
                                inv.requiredApprovalRole || "finance"
                              )}`}
                            >
                              {getRoleDisplayName(inv.requiredApprovalRole || "finance")}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wide whitespace-nowrap ${badge.bg} ${badge.text} ${badge.border}`}
                            >
                              {inv.status.replace("_", " ")}
                            </span>
                            {isOverdue && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 uppercase tracking-wide whitespace-nowrap">
                                Overdue
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                            {inv.status === "approved" &&
                              (role === "finance" || role === "admin") && (
                                <button
                                  type="button"
                                  disabled={markingPaidId === inv._id}
                                  onClick={() => handleMarkAsPaid(inv)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>
                                    {markingPaidId === inv._id ? "Updating..." : "Mark Paid"}
                                  </span>
                                </button>
                              )}

                            <button
                              type="button"
                              onClick={() => downloadInvoicePdf(inv)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap"
                              title="Download invoice PDF"
                            >
                              <Download className="w-3.5 h-3.5 text-emerald-600" />
                              <span>PDF</span>
                            </button>

                            <Link
                              href={`/invoices/${inv._id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
                            >
                              <span>Inspect</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </Link>

                            {role === "admin" && (inv.status === "draft" || inv.status === "rejected") && (
                              <button
                                type="button"
                                onClick={() => setInvoiceToDelete(inv)}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                                title="Delete invoice"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Custom Delete Confirmation Modal */}
        {invoiceToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200 flex-shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Delete Invoice #{invoiceToDelete.invoiceNumber}?
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Are you sure you want to delete this invoice for{" "}
                    <span className="font-semibold text-slate-800">
                      {invoiceToDelete.vendorName}
                    </span>
                    ? This action cannot be undone.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setInvoiceToDelete(null)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteInvoice}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deleting ? "Deleting..." : "Yes, Delete Invoice"}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
