"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Topbar } from "@/components/layout/Topbar";
import {
  Receipt,
  Building2,
  Calendar,
  FileCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Shield,
  ArrowLeft,
  FileText,
  UserCheck,
  History,
  Send,
  Lock,
  Edit3,
  Trash2,
  Save,
  X,
  AlertCircle,
  RotateCcw,
  Download,
} from "lucide-react";
import { downloadInvoicePdf } from "@/lib/pdf/invoicePdf";
import {
  formatCurrency,
  formatDate,
  getStatusBadgeClasses,
  getRoleBadgeColor,
  getRoleDisplayName,
  isInvoiceOverdue,
  getDaysOverdue,
} from "@/lib/utils";
import { IInvoice } from "@/types";
import { useAuth } from "@/components/auth/AuthProvider";
import { canUserApproveInvoice } from "@/lib/auth/rbac";
import { useToast } from "@/components/ui/Toast";
import { InvoiceDetailSkeleton } from "@/components/ui/Skeleton";
import Link from "next/link";

export default function InvoiceDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, role, switchRole } = useAuth();
  const { toast } = useToast();
  const [invoice, setInvoice] = useState<IInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [comment, setComment] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editVendorName, setEditVendorName] = useState("");
  const [editInvoiceNumber, setEditInvoiceNumber] = useState("");
  const [editTotalAmount, setEditTotalAmount] = useState<number | string>(0);
  const [editDueDate, setEditDueDate] = useState("");
  const [editPaymentTerms, setEditPaymentTerms] = useState("Net 30");
  const [editStatus, setEditStatus] = useState("pending_approval");
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  // Delete Modal State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Void / Reverse Modal State
  const [isVoidModalOpen, setIsVoidModalOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState("");
  const [voiding, setVoiding] = useState(false);

  const invoiceId = params.id as string;

  const fetchInvoice = async () => {
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`);
      if (res.ok) {
        const data = await res.json();
        setInvoice(data.invoice);
      }
    } catch (err) {
      console.error("Failed to load invoice:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoice();
  }, [invoiceId]);

  const handleApproval = async (action: "approved" | "rejected") => {
    setActionLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, comments: comment }),
      });

      const data = await res.json();
      if (res.ok) {
        if (action === "approved") {
          toast.success(
            "Invoice Approved Successfully!",
            `Invoice #${invoice?.invoiceNumber || invoiceId} has been authorized for payment.`
          );
        } else {
          toast.warning(
            "Invoice Rejected",
            `Invoice #${invoice?.invoiceNumber || invoiceId} has been marked as rejected.`
          );
        }
        setFeedback({
          type: "success",
          message: data.message || `Invoice successfully ${action}!`,
        });
        setComment("");
        fetchInvoice();
      } else {
        toast.error("Approval Failed", data.error || "Failed to process approval action.");
        setFeedback({
          type: "error",
          message: data.error || "Failed to process approval action.",
        });
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to process approval.");
      setFeedback({ type: "error", message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenEdit = () => {
    if (!invoice) return;
    setEditVendorName(invoice.vendorName);
    setEditInvoiceNumber(invoice.invoiceNumber);
    setEditTotalAmount(invoice.totalAmount);
    setEditDueDate(invoice.dueDate ? invoice.dueDate.split("T")[0] : "");
    setEditPaymentTerms(invoice.paymentTerms || "Net 30");
    setEditStatus(invoice.status);
    setIsEditModalOpen(true);
  };

  const validateEditForm = () => {
    const errors: Record<string, string> = {};
    if (!editVendorName.trim() || editVendorName.trim().length < 2) {
      errors.vendorName = "Vendor Name is required (min 2 characters).";
    }
    if (!editInvoiceNumber.trim() || editInvoiceNumber.trim().length < 2) {
      errors.invoiceNumber = "Invoice Number is required.";
    }
    const numAmount = Number(editTotalAmount);
    if (isNaN(numAmount) || numAmount <= 0) {
      errors.totalAmount = "Total amount must be greater than $0.";
    }
    if (!editDueDate) {
      errors.dueDate = "Due date is required.";
    }
    setEditErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateEditForm()) {
      toast.error("Validation Error", "Please correct the highlighted fields.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorName: editVendorName.trim(),
          invoiceNumber: editInvoiceNumber.trim(),
          totalAmount: Number(editTotalAmount),
          dueDate: editDueDate,
          paymentTerms: editPaymentTerms,
          status: editStatus,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        toast.success(
          "Invoice Updated Successfully!",
          `Changes saved for Invoice #${editInvoiceNumber}.`
        );
        setIsEditModalOpen(false);
        setEditErrors({});
        fetchInvoice();
      } else {
        toast.error("Update Failed", data.error || "Could not update invoice.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to save changes.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInvoice = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}`, {
        method: "DELETE",
      });

      if (res.ok) {
        toast.success(
          "Invoice Deleted Successfully!",
          `Invoice #${invoice?.invoiceNumber} was removed from the database.`
        );
        setIsDeleteModalOpen(false);
        router.push("/invoices");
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

  const handleVoidInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidReason.trim()) {
      setVoidError("Reason is required to void/reverse this invoice.");
      toast.error("Reason Required", "Please provide a reason for voiding/reversing this invoice.");
      return;
    }
    setVoidError("");
    setVoiding(true);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "voided", comments: voidReason.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.warning(
          "Approval Voided / Reversed",
          `Invoice #${invoice?.invoiceNumber} has been voided and recorded in the audit trail.`
        );
        setIsVoidModalOpen(false);
        setVoidReason("");
        setVoidError("");
        fetchInvoice();
      } else {
        setVoidError(data.error || "Could not void invoice.");
        toast.error("Void Failed", data.error || "Could not void invoice.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to void invoice.");
    } finally {
      setVoiding(false);
    }
  };

  if (loading) {
    return (
      <div>
        <Topbar title="Invoice Details" subtitle="Loading invoice record..." />
        <InvoiceDetailSkeleton />
      </div>
    );
  }

  if (!invoice) {
    return (
      <div>
        <Topbar title="Invoice Not Found" />
        <div className="p-8 text-center">
          <p className="text-sm text-slate-600 mb-4">The requested invoice could not be located.</p>
          <Link
            href="/invoices"
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold transition-colors"
          >
            Back to Invoices
          </Link>
        </div>
      </div>
    );
  }

  const badge = getStatusBadgeClasses(invoice.status);
  const hasPoMatch = Boolean(invoice.poMatchResult?.isMatched);
  const poAmount = Number(invoice.poMatchResult?.poAmount || 0);
  const poVariance = hasPoMatch
    ? Number((Number(invoice.totalAmount || 0) - poAmount).toFixed(2))
    : Number(Number(invoice.poMatchResult?.difference || 0).toFixed(2));
  const isOverPO = invoice.poMatchResult?.status === "over_po" || (hasPoMatch && poVariance > 0.01);
  const hasDiscrepancy = isOverPO || poVariance > 0.01;
  const isOverdue = isInvoiceOverdue(invoice);
  const overdueDays = getDaysOverdue(invoice);

  const itemsSum = Number(
    (invoice.items || [])
      .reduce((sum, it) => sum + (Number(it.amount) || Number(it.quantity || 0) * Number(it.unitPrice || 0)), 0)
      .toFixed(2)
  );
  const subtotalMatchesItems =
    (invoice.items || []).length === 0 || Math.abs(itemsSum - Number(invoice.subtotal || 0)) <= 0.1;
  const totalMatchesFormula =
    Math.abs(Number(invoice.subtotal || 0) + Number(invoice.taxAmount || 0) - Number(invoice.totalAmount || 0)) <= 0.1;
  const mathValid =
    !invoice.validationResult?.checks?.mathMismatch && subtotalMatchesItems && totalMatchesFormula;
  const fieldsComplete =
    !invoice.validationResult?.checks?.missingFields &&
    Boolean(invoice.invoiceNumber) &&
    Boolean(invoice.vendorName) &&
    (invoice.items || []).length > 0;

  const uploadedByName =
    typeof invoice.uploadedBy === "object" && invoice.uploadedBy !== null
      ? invoice.uploadedBy.name || invoice.uploadedBy.email || "System"
      : invoice.uploadedBy || "System";

  const canEdit = invoice.status !== "approved" && invoice.status !== "paid";
  const canDelete = role === "admin" && (invoice.status === "draft" || invoice.status === "rejected");
  const canVoid =
    invoice.status === "approved" &&
    (role === "finance" || role === "admin");

  const lastApproval = [...(invoice.approvalHistory || [])]
    .reverse()
    .find((h) => h.action === "approved");

  const formatDateTime = (val?: string) => {
    if (!val) return "N/A";
    const d = new Date(val);
    if (isNaN(d.getTime())) return "N/A";
    return d.toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  // Build complete lifecycle audit events (Upload + PO Match + Routed + Approvals/Void)
  const normalizeRoleMentions = (text: string) =>
    text
      .replace(/\(finance\)/gi, `(${getRoleDisplayName("finance")})`)
      .replace(/\(accountant\)/gi, `(${getRoleDisplayName("accountant")})`)
      .replace(/\(admin\)/gi, `(${getRoleDisplayName("admin")})`)
      .replace(/\(manager\)/gi, `(${getRoleDisplayName("manager")})`)
      .replace(/\(senior_approver\)/gi, `(${getRoleDisplayName("senior_approver")})`);

  const rawTimelineEvents = [
    {
      seq: 1,
      title: "Invoice Uploaded",
      subtitle: `Uploaded by ${uploadedByName}`,
      timestamp: invoice.createdAt,
      details: `Recorded ${invoice.fileName || `Invoice #${invoice.invoiceNumber}`} (${formatCurrency(
        invoice.totalAmount,
        invoice.currency
      )}).`,
      dotColor: "bg-slate-700",
    },
    ...(invoice.poMatchResult
      ? [
          {
            seq: 2,
            title: "PO Matching Engine",
            subtitle: `System • ${invoice.poNumber ? `PO: ${invoice.poNumber}` : "2-Way Check"}`,
            timestamp: invoice.createdAt,
            details:
              hasPoMatch && Math.abs(poVariance) < 0.01
                ? "2-Way PO Match verified ($0.00 variance)."
                : hasDiscrepancy
                ? `PO variance detected (+${formatCurrency(poVariance, invoice.currency)} over PO).`
                : invoice.poMatchResult.status === "under_po"
                ? `Invoice is under PO by ${formatCurrency(Math.abs(poVariance), invoice.currency)}.`
                : "PO matching completed (no matching Purchase Order).",
            dotColor: hasDiscrepancy ? "bg-amber-500" : "bg-blue-600",
          },
        ]
      : []),
    {
      seq: 3,
      title: "Routed for Approval",
      subtitle: `System • Assigned to ${getRoleDisplayName(invoice.requiredApprovalRole || "finance")}`,
      timestamp: invoice.createdAt,
      details: `Sent for approval to ${getRoleDisplayName(
        invoice.requiredApprovalRole || "finance"
      )} based on approval routing rules.`,
      dotColor: "bg-indigo-600",
    },
    ...(invoice.approvalHistory || []).map((item, idx) => ({
      seq: 4 + idx,
      title: item.approverName,
      subtitle: `Role: ${getRoleDisplayName(item.approverRole)} • ${item.action
        .replace("_", " ")
        .toUpperCase()}`,
      timestamp: item.timestamp,
      details: normalizeRoleMentions(
        item.comments ||
          `Invoice ${item.action} by ${item.approverName} (${getRoleDisplayName(
            item.approverRole
          )}).`
      ),
      dotColor:
        item.action === "approved"
          ? "bg-emerald-600"
          : item.action === "voided" || item.action === "rejected"
          ? "bg-rose-600"
          : "bg-slate-900",
    })),
  ];

  const timelineEvents = [...rawTimelineEvents].sort((a, b) => {
    const ta = new Date(a.timestamp || 0).getTime();
    const tb = new Date(b.timestamp || 0).getTime();
    if (!isNaN(ta) && !isNaN(tb) && ta !== tb) {
      return ta - tb;
    }
    return a.seq - b.seq;
  });

  // Check current role authorization
  const authCheck = canUserApproveInvoice(role, invoice.totalAmount, Boolean(hasDiscrepancy));

  return (
    <div className="min-w-0 overflow-x-hidden">
      <Topbar
        title={`Invoice #${invoice.invoiceNumber}`}
        subtitle={`${invoice.vendorName} • Issued ${formatDate(invoice.invoiceDate)}`}
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Navigation Breadcrumb & Status Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <Link
            href="/invoices"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Invoices</span>
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border uppercase tracking-wider ${badge.bg} ${badge.text} ${badge.border}`}
            >
              {invoice.status.replace("_", " ")}
            </span>

            {isOverdue && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200 uppercase tracking-wider">
                <AlertTriangle className="w-3 h-3" />
                Overdue by {overdueDays} {overdueDays === 1 ? "day" : "days"}
              </span>
            )}

            <span className="text-xl font-extrabold text-slate-900">
              {formatCurrency(invoice.totalAmount, invoice.currency)}
            </span>

            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <button
                type="button"
                onClick={() => downloadInvoicePdf(invoice)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition-colors"
                title="Download invoice as PDF"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Download PDF</span>
              </button>

              {canEdit && (
                <button
                  type="button"
                  onClick={handleOpenEdit}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition-colors"
                  title="Edit invoice details"
                >
                  <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Edit</span>
                </button>
              )}

              {canDelete && (
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold shadow-xs transition-colors"
                  title="Delete invoice"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Error Alert (success shown via Toast + Approval Decision card) */}
        {feedback && feedback.type === "error" && (
          <div className="p-4 rounded-xl border text-xs font-medium flex items-center gap-2 bg-rose-50 border-rose-200 text-rose-800">
            <AlertTriangle className="w-4 h-4" />
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Purchase Order 2-Way Match Card (Prominently displaying the $500 discrepancy if present!) */}
        <div
          className={`p-4 sm:p-6 rounded-2xl border transition-all ${
            hasDiscrepancy
              ? "bg-amber-50/90 border-amber-300 text-amber-950 shadow-sm"
              : invoice.poMatchResult?.status === "exact"
              ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
              : "bg-white border-slate-200 text-slate-900 shadow-xs"
          }`}
        >
          <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className={`p-2.5 rounded-xl flex-shrink-0 ${
                  hasDiscrepancy
                    ? "bg-amber-100 text-amber-800"
                    : invoice.poMatchResult?.status === "exact"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {hasDiscrepancy ? (
                  <AlertTriangle className="w-6 h-6" />
                ) : invoice.poMatchResult?.status === "exact" ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : (
                  <FileText className="w-6 h-6" />
                )}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold tracking-tight">
                    {hasDiscrepancy
                      ? "Purchase Order Discrepancy Detected (2-Way Matching)"
                      : invoice.poMatchResult?.status === "exact"
                      ? "Purchase Order Verified (Exact 2-Way Match)"
                      : "Unmatched Purchase Order"}
                  </h3>
                  {invoice.poMatchResult?.poNumber && (
                    <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-white border font-bold">
                      {invoice.poMatchResult.poNumber}
                    </span>
                  )}
                </div>

                <p className="text-xs font-medium mt-1 leading-relaxed max-w-3xl break-words">
                  {hasDiscrepancy && hasPoMatch
                    ? `Invoice exceeds Purchase Order ${invoice.poMatchResult?.poNumber || invoice.poNumber} by ${formatCurrency(
                        poVariance,
                        invoice.currency
                      )}. Requires ${getRoleDisplayName(
                        invoice.requiredApprovalRole || "admin"
                      )} sign-off.`
                    : (invoice.poMatchResult?.discrepancyReason
                        ? invoice.poMatchResult.discrepancyReason.replace(/Senior Approver/gi, "System Admin")
                        : "") ||
                      (invoice.poMatchResult?.status === "exact"
                        ? `Invoice total perfectly matches Purchase Order ${invoice.poNumber} at ${formatCurrency(
                            poAmount,
                            invoice.currency
                          )}.`
                        : "No matching Purchase Order found.")}
                </p>

                {invoice.poMatchResult?.isMatched && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 sm:gap-4 text-xs font-semibold">
                    <div className="bg-white/80 px-3 py-1.5 rounded-lg border">
                      <span className="text-slate-500">PO Amount: </span>
                      <span className="text-slate-900">
                        {formatCurrency(poAmount, invoice.currency)}
                      </span>
                    </div>

                    <div className="bg-white/80 px-3 py-1.5 rounded-lg border">
                      <span className="text-slate-500">Invoice Billed: </span>
                      <span className="text-slate-900">
                        {formatCurrency(invoice.totalAmount, invoice.currency)}
                      </span>
                    </div>

                    <div
                      className={`px-3 py-1.5 rounded-lg border font-bold ${
                        poVariance > 0
                          ? "bg-amber-200/80 text-amber-900 border-amber-300"
                          : "bg-emerald-100 text-emerald-800 border-emerald-200"
                      }`}
                    >
                      <span>Variance: </span>
                      <span>
                        {poVariance > 0 ? "+" : ""}
                        {formatCurrency(poVariance, invoice.currency)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="text-left sm:text-right sm:flex-shrink-0 max-w-full">
              {invoice.status === "approved" || invoice.status === "paid" ? (
                <>
                  <span className="text-[10px] font-bold uppercase tracking-wider block text-slate-500">
                    Approved By
                  </span>
                  <span className="text-xs font-bold px-3 py-1 rounded-md border shadow-2xs mt-1 inline-block bg-emerald-50 text-emerald-800 border-emerald-200 break-words">
                    {lastApproval
                      ? `${lastApproval.approverName} (${getRoleDisplayName(lastApproval.approverRole)})`
                      : getRoleDisplayName(invoice.requiredApprovalRole || "finance")}
                  </span>
                  {lastApproval?.timestamp && (
                    <span className="block text-[11px] text-slate-600 font-medium mt-1">
                      {formatDateTime(lastApproval.timestamp)}
                    </span>
                  )}
                </>
              ) : invoice.status === "rejected" ? (
                <>
                  <span className="text-[10px] font-bold uppercase tracking-wider block text-slate-500">
                    Decision Status
                  </span>
                  <span className="text-xs font-bold px-3 py-1 rounded-md border shadow-2xs mt-1 inline-block bg-rose-50 text-rose-800 border-rose-200 uppercase">
                    Rejected / Voided
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[10px] font-bold uppercase tracking-wider block text-slate-500">
                    Escalation Required
                  </span>
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-md border shadow-2xs mt-1 inline-block ${getRoleBadgeColor(
                      invoice.requiredApprovalRole || "finance"
                    )}`}
                  >
                    {getRoleDisplayName(invoice.requiredApprovalRole || "finance").toUpperCase()}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Two-Column Grid: Details & Approval Control */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Metadata & Line Items */}
          <div className="lg:col-span-8 space-y-6 min-w-0">
            {/* Meta Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-4">
                Invoice Overview
              </h4>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                <div className="min-w-0">
                  <span className="text-slate-400 block mb-0.5">Vendor</span>
                  <span className="font-semibold text-slate-900 break-words">{invoice.vendorName}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block mb-0.5">Vendor Tax ID</span>
                  <span className="font-mono text-slate-700 break-words">{invoice.vendorTaxId || "N/A"}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block mb-0.5">Issue Date</span>
                  <span className="font-semibold text-slate-900">{formatDate(invoice.invoiceDate)}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block mb-0.5">Due Date</span>
                  <span className="font-semibold text-slate-900">{formatDate(invoice.dueDate)}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block mb-0.5">Payment Terms</span>
                  <span className="font-semibold text-slate-900">{invoice.paymentTerms}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block mb-0.5">Currency</span>
                  <span className="font-semibold text-slate-900">{invoice.currency}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block mb-0.5">PO Reference</span>
                  <span className="font-mono font-semibold text-indigo-600 break-words">
                    {invoice.poNumber || "None"}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block mb-0.5">Uploaded By</span>
                  <span className="font-semibold text-slate-900 break-words">
                    {invoice.uploadedBy?.name || "Rachel Green"}
                  </span>
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Extracted Line Items
                </h4>
                <span className="text-xs text-slate-500">
                  {invoice.items?.length || 0} {(invoice.items?.length || 0) === 1 ? "item" : "items"}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 font-semibold bg-slate-50/50">
                    <tr>
                      <th className="py-2.5 px-4">Description</th>
                      <th className="py-2.5 px-4 text-right">Qty</th>
                      <th className="py-2.5 px-4 text-right">Unit Price</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoice.items?.map((it, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-3 px-4 font-medium text-slate-900">{it.description}</td>
                        <td className="py-3 px-4 text-right text-slate-600">{it.quantity}</td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {formatCurrency(it.unitPrice, invoice.currency)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {formatCurrency(it.amount, invoice.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col items-end space-y-1 text-xs">
                <div className="w-full sm:w-64 flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(invoice.subtotal, invoice.currency)}
                  </span>
                </div>
                <div className="w-full sm:w-64 flex justify-between text-slate-600">
                  <span>Tax:</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(invoice.taxAmount, invoice.currency)}
                  </span>
                </div>
                <div className="w-full sm:w-64 flex justify-between font-bold text-sm text-slate-900 border-t border-slate-200 pt-1.5">
                  <span>Total Amount Due:</span>
                  <span className="text-emerald-700">{formatCurrency(invoice.totalAmount, invoice.currency)}</span>
                </div>
              </div>
            </div>

            {/* Validation Checks */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">
                Validation & Discrepancy Diagnostics
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <div
                  className={`p-3 rounded-xl border flex items-center gap-2 text-xs ${
                    fieldsComplete
                      ? "bg-slate-50 border-slate-100 text-slate-700"
                      : "bg-amber-50 border-amber-200 text-amber-900"
                  }`}
                >
                  {fieldsComplete ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  )}
                  <span className="font-medium">
                    {fieldsComplete ? "Field Completeness" : "Missing Required Fields"}
                  </span>
                </div>

                <div
                  className={`p-3 rounded-xl border flex items-center gap-2 text-xs ${
                    mathValid
                      ? "bg-slate-50 border-slate-100 text-slate-700"
                      : "bg-rose-50 border-rose-200 text-rose-900"
                  }`}
                >
                  {mathValid ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  )}
                  <span className="font-medium">
                    {mathValid ? "Math & Tax Recalculation" : "Math / Tax Mismatch"}
                  </span>
                </div>

                <div
                  className={`p-3 rounded-xl border flex items-center gap-2 text-xs ${
                    hasDiscrepancy
                      ? "bg-amber-50 border-amber-200 text-amber-900"
                      : "bg-slate-50 border-slate-100 text-slate-700"
                  }`}
                >
                  {hasDiscrepancy ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  )}
                  <span className="font-medium">
                    {hasDiscrepancy
                      ? `PO Variance: +${formatCurrency(poVariance, invoice.currency)}`
                      : hasPoMatch
                      ? "PO Line Items Matched"
                      : "No PO Linked"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Approval Action Center & Audit History */}
          <div className="lg:col-span-4 space-y-6 min-w-0">
            {/* Approval Decision Box */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Approval Decision
                </h4>
                {invoice.status === "approved" || invoice.status === "paid" ? (
                  lastApproval && (
                    <span className="text-[11px] text-slate-500 font-medium">
                      Approver: <span className="font-bold text-slate-800">{lastApproval.approverName}</span>
                    </span>
                  )
                ) : invoice.status !== "rejected" ? (
                  <span className="text-[11px] text-slate-500 font-medium">
                    Active: <span className="font-bold text-slate-800">{user?.name}</span>
                  </span>
                ) : null}
              </div>

              {/* Status or permission state */}
              {invoice.status === "approved" ? (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
                    <p className="font-bold">This invoice has been approved.</p>
                    {lastApproval && (
                      <p className="text-[11px] text-emerald-800 font-medium mt-1">
                        Approved by <span className="font-bold">{lastApproval.approverName}</span> (
                        {getRoleDisplayName(lastApproval.approverRole)}) on{" "}
                        {formatDateTime(lastApproval.timestamp)}.
                      </p>
                    )}
                    <p className="text-[11px] text-emerald-700 mt-1">
                      Ready for accounts payable disbursement run.
                    </p>
                  </div>
                  {canVoid && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setIsVoidModalOpen(true)}
                        className="w-full py-2 px-3 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Void / Reverse Approval</span>
                      </button>
                      <p className="text-[11px] text-slate-500 text-center">
                        Reversal requires a reason and is recorded in the audit trail.
                      </p>
                    </div>
                  )}
                </div>
              ) : invoice.status === "rejected" ? (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs">
                  <p className="font-bold">This invoice has been rejected.</p>
                  <p className="text-[11px] text-rose-700 mt-1">
                    Returned to vendor or requesting department for dispute resolution.
                  </p>
                </div>
              ) : authCheck.canApprove ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium">
                    <p className="font-bold flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Role Authorized to Approve</span>
                    </p>
                    <p className="text-[11px] text-emerald-700 mt-0.5">
                      Your role ({role}) has sign-off authority for this invoice.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Decision Comments / Notes
                    </label>
                    <textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Add justification, contract reference or notes..."
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-slate-900 focus:bg-white resize-none h-20"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleApproval("approved")}
                      className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve</span>
                    </button>

                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleApproval("rejected")}
                      className="py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-start gap-2 text-xs text-amber-800">
                    <Lock className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-slate-900">Sign-Off Permission Required</p>
                      <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                        {authCheck.reason}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Audit History Timeline */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2 border-b pb-3">
                <History className="w-4 h-4 text-slate-600" />
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Audit History & Trail
                </h4>
              </div>

              <div className="space-y-4">
                {timelineEvents.length > 0 ? (
                  timelineEvents.map((ev, idx) => (
                    <div key={idx} className="relative pl-6 pb-2 border-l-2 border-slate-200 last:border-l-0">
                      <span
                        className={`absolute -left-1.5 top-0 w-3 h-3 rounded-full ${ev.dotColor} ring-4 ring-white`}
                      />
                      <div className="text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-x-2">
                          <span className="font-bold text-slate-900">{ev.title}</span>
                          <span className="text-[10px] text-slate-500">
                            {formatDateTime(ev.timestamp)}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500">{ev.subtitle}</span>
                        <p className="mt-1 text-slate-700 bg-slate-50 p-2 rounded-lg border border-slate-100 text-[11px] leading-relaxed break-words">
                          {ev.details}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 text-center py-4">No audit events logged yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Custom Edit Invoice Modal */}
        {isEditModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-5 animate-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Edit3 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Edit Invoice Record</h3>
                    <p className="text-[11px] text-slate-500">Update extracted vendor details and payment parameters</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Vendor Name *
                    </label>
                    <input
                      type="text"
                      value={editVendorName}
                      onChange={(e) => {
                        setEditVendorName(e.target.value);
                        if (editErrors.vendorName) setEditErrors({ ...editErrors, vendorName: "" });
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-xs transition-colors ${
                        editErrors.vendorName
                          ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                          : "bg-slate-50 border-slate-200 focus:bg-white focus:ring-2 focus:ring-slate-900"
                      } focus:outline-none`}
                    />
                    {editErrors.vendorName && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{editErrors.vendorName}</span>
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Invoice Number *
                    </label>
                    <input
                      type="text"
                      value={editInvoiceNumber}
                      onChange={(e) => {
                        setEditInvoiceNumber(e.target.value);
                        if (editErrors.invoiceNumber) setEditErrors({ ...editErrors, invoiceNumber: "" });
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-xs font-mono transition-colors ${
                        editErrors.invoiceNumber
                          ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                          : "bg-slate-50 border-slate-200 focus:bg-white focus:ring-2 focus:ring-slate-900"
                      } focus:outline-none`}
                    />
                    {editErrors.invoiceNumber && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{editErrors.invoiceNumber}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Total Amount ($) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editTotalAmount}
                      onChange={(e) => {
                        setEditTotalAmount(e.target.value);
                        if (editErrors.totalAmount) setEditErrors({ ...editErrors, totalAmount: "" });
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-xs font-semibold transition-colors ${
                        editErrors.totalAmount
                          ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                          : "bg-slate-50 border-slate-200 focus:bg-white focus:ring-2 focus:ring-slate-900"
                      } focus:outline-none`}
                    />
                    {editErrors.totalAmount && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{editErrors.totalAmount}</span>
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Due Date *
                    </label>
                    <input
                      type="date"
                      value={editDueDate}
                      onChange={(e) => {
                        setEditDueDate(e.target.value);
                        if (editErrors.dueDate) setEditErrors({ ...editErrors, dueDate: "" });
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-xs transition-colors ${
                        editErrors.dueDate
                          ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                          : "bg-slate-50 border-slate-200 focus:bg-white focus:ring-2 focus:ring-slate-900"
                      } focus:outline-none`}
                    />
                    {editErrors.dueDate && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{editErrors.dueDate}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Payment Terms
                    </label>
                    <select
                      value={editPaymentTerms}
                      onChange={(e) => setEditPaymentTerms(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none"
                    >
                      <option value="Due on Receipt">Due on Receipt</option>
                      <option value="Net 15">Net 15</option>
                      <option value="Net 30">Net 30</option>
                      <option value="Net 60">Net 60</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Workflow Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none capitalize"
                    >
                      <option value="draft">Draft</option>
                      <option value="pending_approval">Pending Approval</option>
                      <option value="approved">Approved</option>
                      <option value="paid">Paid</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? "Saving Changes..." : "Save Updates"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Void / Reverse Modal */}
        {isVoidModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 flex-shrink-0">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Void / Reverse Invoice #{invoice.invoiceNumber}?
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    This will reverse the approval for <span className="font-semibold text-slate-800">{invoice.vendorName}</span> and record this reversal permanently in the audit trail.
                  </p>
                </div>
              </div>

              <form onSubmit={handleVoidInvoice} className="space-y-4" noValidate>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Reason for Voiding / Reversing <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={voidReason}
                    onChange={(e) => {
                      setVoidReason(e.target.value);
                      if (voidError) setVoidError("");
                    }}
                    placeholder="e.g. Duplicate billing discovered or incorrect vendor amount..."
                    className={`w-full px-3 py-2 border rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-600 ${
                      voidError ? "border-rose-400 bg-rose-50/30" : "border-slate-200"
                    }`}
                  />
                  {voidError && (
                    <p className="text-[11px] text-rose-600 mt-1 font-medium">{voidError}</p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t">
                  <button
                    type="button"
                    disabled={voiding}
                    onClick={() => {
                      setIsVoidModalOpen(false);
                      setVoidReason("");
                      setVoidError("");
                    }}
                    className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={voiding}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{voiding ? "Voiding..." : "Confirm Void / Reverse"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Custom Delete Confirmation Modal (NO javascript alert/confirm) */}
        {isDeleteModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200 flex-shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Delete Invoice #{invoice.invoiceNumber}?</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Are you sure you want to delete this invoice for <span className="font-semibold text-slate-800">{invoice.vendorName}</span>? This record and its audit history will be permanently removed.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setIsDeleteModalOpen(false)}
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