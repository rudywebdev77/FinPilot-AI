"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Topbar } from "@/components/layout/Topbar";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ShieldCheck,
  ChevronRight,
  Filter,
  UserCheck,
  Info,
} from "lucide-react";
import { formatCurrency, formatDate, getRoleBadgeColor, getRoleDisplayName } from "@/lib/utils";
import { IInvoice } from "@/types";
import { useAuth } from "@/components/auth/AuthProvider";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { useToast } from "@/components/ui/Toast";
import { fetchWithClientCache, invalidateClientCache } from "@/lib/clientCache";

export default function ApprovalsPage() {
  const { user, role, switchRole } = useAuth();
  const { toast } = useToast();
  const [invoices, setInvoices] = useState<IInvoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterMode, setFilterMode] = useState<"my_role" | "all">("my_role");
  const [selectedInvoice, setSelectedInvoice] = useState<IInvoice | null>(null);
  const [decisionComment, setDecisionComment] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const fetchInvoices = async () => {
    try {
      const data = await fetchWithClientCache<{ success: boolean; invoices: IInvoice[] }>("/api/invoices?status=pending_approval");
      if (data?.success) {
        setInvoices(data.invoices);
      }
    } catch (err) {
      console.error("Failed to load approvals queue:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, []);

  const handleDecision = async (invoiceId: string, action: "approved" | "rejected") => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, comments: decisionComment }),
      });
      const data = await res.json();
      if (res.ok) {
        if (action === "approved") {
          toast.success(
            "Invoice Approved!",
            `Invoice #${selectedInvoice?.invoiceNumber || invoiceId} has been authorized for payment.`
          );
        } else {
          toast.warning(
            "Invoice Rejected",
            `Invoice #${selectedInvoice?.invoiceNumber || invoiceId} has been rejected.`
          );
        }
        setSelectedInvoice(null);
        setDecisionComment("");
        invalidateClientCache("/api/invoices");
        fetchInvoices();
      } else {
        toast.error("Approval Action Failed", data.error || "Action failed.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to process decision.");
    } finally {
      setActionLoading(false);
    }
  };

  // Filter queue by active role
  const filteredInvoices =
    filterMode === "my_role"
      ? invoices.filter((i) => {
          if (role === "admin" || role === "finance") return true;
          if (role === "senior_approver") return i.requiredApprovalRole === "senior_approver";
          if (role === "manager") return i.requiredApprovalRole === "manager";
          return false;
        })
      : invoices;

  return (
    <PermissionGuard
      allowedRoles={["finance", "admin", "senior_approver"]}
      fallbackTitle="Approvals Restricted"
      fallbackMessage="Staff Accountants do not have authority to approve or reject invoices. Please switch to Finance Manager to review and approve invoices."
    >
      <div>
        <Topbar
          title="Approvals"
          subtitle="Review and approve pending invoices."
        />

      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Role Overview Banner */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-slate-900 text-white">
              <ShieldCheck className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Current Approver: {user?.name || "Rachel Green"}
                </h3>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded border ${getRoleBadgeColor(
                    role
                  )}`}
                >
                  {getRoleDisplayName(role)}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {role === "finance"
                  ? "Authorized to review invoices, approve/reject expenditures, and sign off PO discrepancies."
                  : role === "admin"
                  ? "Full administrative override for all approval thresholds."
                  : "Staff Accountant: Submits invoices and runs PO matching. Switch to Finance Manager to sign off."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            <button
              onClick={() => setFilterMode("my_role")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                filterMode === "my_role" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
              }`}
            >
              My Role Queue ({filteredInvoices.length})
            </button>
            <button
              onClick={() => setFilterMode("all")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                filterMode === "all" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
              }`}
            >
              All Queues ({invoices.length})
            </button>
          </div>
        </div>

        {/* Approvals Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" />
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Pending Approval Queue
              </h4>
            </div>
            <span className="text-xs font-medium text-slate-500">
              {filteredInvoices.length} invoices awaiting review
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">PO Verification</th>
                  <th className="py-3 px-4">Assigned Role Tier</th>
                  <th className="py-3 px-4 text-right">Decision Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      Loading pending approvals...
                    </td>
                  </tr>
                ) : filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      <div className="max-w-md mx-auto space-y-2">
                        <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                        <p className="font-bold text-slate-800">
                          Your queue is currently clear!
                        </p>
                        <p className="text-xs text-slate-500">
                          Check All Queues to see invoices assigned to other approvers.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => {
                    const isOverPO = inv.poMatchResult?.status === "over_po";
                    const isMyRole =
                      role === "admin" ||
                      role === "senior_approver" ||
                      inv.requiredApprovalRole === role;

                    return (
                      <tr
                        key={inv._id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          isOverPO ? "bg-amber-50/30" : ""
                        }`}
                      >
                        <td className="py-3.5 px-4 font-mono font-semibold text-slate-900">
                          <Link
                            href={`/invoices/${inv._id}`}
                            className="hover:text-indigo-600 flex items-center gap-1"
                          >
                            <span>{inv.invoiceNumber}</span>
                          </Link>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="font-semibold text-slate-900 block truncate max-w-[180px]">
                            {inv.vendorName}
                          </span>
                          {inv.poNumber && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              PO: {inv.poNumber}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-slate-600">{formatDate(inv.dueDate)}</td>

                        <td className="py-3.5 px-4 font-bold text-slate-900 text-sm">
                          {formatCurrency(inv.totalAmount)}
                        </td>

                        <td className="py-3.5 px-4">
                          {isOverPO ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              <span>+${inv.poMatchResult.difference.toFixed(2)} Discrepancy</span>
                            </span>
                          ) : inv.poMatchResult?.status === "exact" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>2-Way Match</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              <AlertTriangle className="w-3 h-3 text-amber-600" />
                              <span>No PO Match</span>
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${getRoleBadgeColor(
                              inv.requiredApprovalRole || "manager"
                            )}`}
                          >
                            {getRoleDisplayName(inv.requiredApprovalRole || "manager")}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {isMyRole ? (
                              <>
                                <button
                                  onClick={() => handleDecision(inv._id, "approved")}
                                  disabled={actionLoading}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold transition-colors disabled:opacity-50"
                                >
                                  Approve
                                </button>
                                <button
                                  onClick={() => handleDecision(inv._id, "rejected")}
                                  disabled={actionLoading}
                                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-xs font-semibold transition-colors disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </>
                            ) : (
                              <button
                                onClick={() => switchRole(inv.requiredApprovalRole as any)}
                                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 underline"
                              >
                                Switch to Sign Off
                              </button>
                            )}

                            <Link
                              href={`/invoices/${inv._id}`}
                              className="p-1 text-slate-400 hover:text-slate-700"
                              title="Inspect Full Invoice"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </Link>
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

        {/* Configured Approval Rules Matrix */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Info className="w-4 h-4 text-slate-500" />
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Active Routing Policy Matrix
            </h4>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-900 block">Tier 1: Department Manager</span>
              <span className="text-emerald-700 font-semibold block mt-1">$0.00 – $1,000.00</span>
              <p className="text-[11px] text-slate-600 mt-1">
                Standard operational and office supply purchases within threshold.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-900 block">Tier 2: Finance Manager</span>
              <span className="text-amber-700 font-semibold block mt-1">$1,000.01 – $5,000.00</span>
              <p className="text-[11px] text-slate-600 mt-1">
                Mid-level vendor expenditures, recurring services, and logistics.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-900 block">Tier 3: Senior VP of Finance</span>
              <span className="text-rose-700 font-semibold block mt-1">Above $5,000.00</span>
              <p className="text-[11px] text-slate-600 mt-1">
                High-value capital outlays, annual software, and infrastructure.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-300">
              <span className="font-bold text-amber-950 block">Exception: PO Discrepancy</span>
              <span className="text-amber-800 font-semibold block mt-1">Any Amount (Escalated)</span>
              <p className="text-[11px] text-amber-900 mt-1">
                ANY invoice exceeding PO total requires Senior VP of Finance authorization.
              </p>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] text-slate-600">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <span className="font-bold text-slate-800">No-PO Invoice Rule: </span>
              Invoices without a matching PO follow the standard amount-tier routing above and are flagged with a <span className="font-semibold text-amber-800">No PO Match</span> warning badge for reviewer verification.
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <span className="font-bold text-slate-800">Segregation of Duties: </span>
              The uploader (Staff Accountant) cannot approve their own invoice. Any <span className="font-semibold text-purple-800">System Admin</span> override is permanently logged in the audit trail.
            </div>
          </div>
        </div>
      </div>
    </div>
  </PermissionGuard>
  );
}
