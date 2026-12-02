import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, currency: string = "USD"): string {
  if (isNaN(amount) || amount === null || amount === undefined) {
    return "$0.00";
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(dateString: string | Date | undefined): string {
  if (!dateString) return "N/A";
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return "Invalid Date";
    return d.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "N/A";
  }
}

export function getRoleBadgeColor(role: string): string {
  switch (role) {
    case "admin":
      return "bg-purple-100 text-purple-800 border-purple-200";
    case "accountant":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "manager":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "finance":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "senior_approver":
      return "bg-rose-100 text-rose-800 border-rose-200";
    default:
      return "bg-slate-100 text-slate-800 border-slate-200";
  }
}

export function getRoleDisplayName(role: string): string {
  switch (role) {
    case "admin":
      return "System Admin";
    case "accountant":
      return "Staff Accountant";
    case "manager":
      return "Department Manager";
    case "finance":
      return "Finance Manager";
    case "senior_approver":
      return "Senior VP of Finance";
    default:
      return role;
  }
}

export function getStatusBadgeClasses(status: string): { bg: string; text: string; border: string } {
  switch (status) {
    case "approved":
    case "matched":
    case "paid":
    case "active":
      return { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200" };
    case "pending_approval":
    case "partially_matched":
      return { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" };
    case "rejected":
    case "over_po":
    case "inactive":
      return { bg: "bg-rose-50", text: "text-rose-700", border: "border-rose-200" };
    case "draft":
    case "extracted":
      return { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" };
    case "validated":
      return { bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-200" };
    case "overdue":
      return { bg: "bg-red-50", text: "text-red-700", border: "border-red-200" };
    default:
      return { bg: "bg-slate-50", text: "text-slate-700", border: "border-slate-200" };
  }
}

export function isInvoiceOverdue(invoice: { dueDate?: string | Date; status?: string }): boolean {
  if (!invoice?.dueDate) return false;
  if (invoice.status === "paid" || invoice.status === "rejected") return false;
  const d = new Date(invoice.dueDate);
  return !isNaN(d.getTime()) && d < new Date();
}

export function getDaysOverdue(invoice: { dueDate?: string | Date; status?: string }): number {
  if (!isInvoiceOverdue(invoice) || !invoice.dueDate) return 0;
  const d = new Date(invoice.dueDate);
  return Math.max(1, Math.floor((Date.now() - d.getTime()) / 86400000));
}
