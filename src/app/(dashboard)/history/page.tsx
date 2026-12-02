"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Topbar } from "@/components/layout/Topbar";
import {
  History,
  Search,
  RefreshCw,
  FileText,
  Clock,
  ExternalLink,
  Bot,
  Users,
  Building2,
  ShoppingBag,
  Download,
  Calendar,
} from "lucide-react";
import { IAuditLog, IChatMessage } from "@/types";
import { getRoleBadgeColor, getRoleDisplayName } from "@/lib/utils";
import { useAuth } from "@/components/auth/AuthProvider";
import { TableRowsSkeleton } from "@/components/ui/Skeleton";

type DatePreset = "all" | "today" | "last_7" | "custom";

const ENTITY_TABS = [
  { id: "all", label: "All Activity" },
  { id: "Invoice", label: "Invoices" },
  { id: "PurchaseOrder", label: "Purchase Orders" },
  { id: "Vendor", label: "Vendors" },
  { id: "User", label: "Users" },
];

const PAGE_SIZE = 15;

function getActionBadgeClasses(action: string): string {
  if (action.includes("APPROVED") || action.includes("CREATE") || action.includes("PAID")) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (action.includes("REJECTED") || action.includes("DELETE") || action.includes("VOIDED")) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  if (action.includes("DEACTIVATE")) {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  if (action.includes("UPDATE") || action.includes("MATCH") || action.includes("SUBMITTED")) {
    return "bg-blue-50 text-blue-700 border-blue-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function formatActionLabel(action: string): string {
  return action
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}

function formatDetails(details: Record<string, any> | undefined): string {
  if (!details || Object.keys(details).length === 0) return "—";
  if (typeof details.summary === "string" && details.summary.trim()) {
    return details.summary.trim();
  }
  const parts: string[] = [];
  if (details.invoiceNumber) parts.push(`Invoice #${details.invoiceNumber}`);
  if (details.vendorName) parts.push(details.vendorName);
  if (details.vendorCode) parts.push(`(${details.vendorCode})`);
  if (details.poNumber) parts.push(`PO #${details.poNumber}`);
  if (details.createdUserName) parts.push(details.createdUserName);
  if (details.name) parts.push(details.name);
  if (details.email) parts.push(details.email);
  if (details.previousStatus && details.status && details.previousStatus !== details.status) {
    parts.push(`Status: ${details.previousStatus} → ${details.status}`);
  } else if (details.status) {
    parts.push(`Status: ${details.status}`);
  }
  if (details.reason) parts.push(`Reason: ${details.reason}`);
  if (details.comments) parts.push(`"${details.comments}"`);
  if (parts.length > 0) return parts.join(" • ");

  return Object.entries(details)
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`)
    .join(" • ");
}

function formatDateTime(dateVal: string): string {
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return "N/A";
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

function getCategoryIcon(entityType: string) {
  switch (entityType) {
    case "User":
      return Users;
    case "PurchaseOrder":
      return ShoppingBag;
    case "Vendor":
      return Building2;
    case "System":
      return Bot;
    default:
      return FileText;
  }
}

function getEntityHref(log: IAuditLog): string | null {
  if (log.entityType === "Invoice" && log.entityId) return `/invoices/${log.entityId}`;
  if (log.entityType === "Vendor") return "/vendors";
  if (log.entityType === "PurchaseOrder") return "/purchase-orders";
  return null;
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? "").replace(/"/g, '""');
  return `"${str}"`;
}

export default function HistoryPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [logs, setLogs] = useState<IAuditLog[]>([]);
  const [aiLogs, setAiLogs] = useState<IChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [entityFilter, setEntityFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const buildDateParams = useCallback(() => {
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];
    if (datePreset === "today") {
      return { from: todayStr, to: todayStr };
    }
    if (datePreset === "last_7") {
      const past = new Date(now.getTime() - 7 * 86400000).toISOString().split("T")[0];
      return { from: past, to: todayStr };
    }
    if (datePreset === "custom") {
      return { from: customFrom, to: customTo };
    }
    return { from: "", to: "" };
  }, [datePreset, customFrom, customTo]);

  const fetchHistory = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      if (entityFilter === "ai_chat" && isAdmin) {
        const params = new URLSearchParams({ scope: "all" });
        if (searchQuery.trim()) params.append("search", searchQuery.trim());
        const res = await fetch(`/api/assistant/history?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (res.ok && data?.success) {
          setAiLogs((data.messages || []).slice().reverse());
        } else {
          setAiLogs([]);
        }
        return;
      }

      const params = new URLSearchParams();
      if (entityFilter !== "all") params.append("entityType", entityFilter);
      if (searchQuery.trim()) params.append("search", searchQuery.trim());
      const { from, to } = buildDateParams();
      if (from) params.append("from", from);
      if (to) params.append("to", to);

      const url = `/api/history${params.toString() ? `?${params.toString()}` : ""}`;
      const res = await fetch(url, { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data?.success) {
        setLogs(data.logs || []);
      } else {
        setLogs([]);
      }
    } catch (err) {
      console.error("Failed to load history:", err);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [entityFilter, searchQuery, isAdmin, user?.id, buildDateParams]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    fetchHistory();
  }, [fetchHistory]);

  const visibleTabs = ENTITY_TABS.filter((tab) => {
    if (tab.id === "Vendor") return user?.role === "admin" || user?.role === "finance";
    return true;
  }).map((tab) =>
    tab.id === "User" && !isAdmin ? { ...tab, label: "My Activity" } : tab
  );

  const getDisplayCategory = (entityType: string) =>
    !isAdmin && entityType === "User" ? "My Activity" : entityType;

  const subtitleText =
    user?.role === "admin"
      ? "Organization-wide activity log of invoices, approvals, vendors, users, and AI queries."
      : user?.role === "finance"
      ? "Financial operations audit trail for invoices, approvals, purchase orders, and vendors."
      : "Your personal activity history for uploaded invoices, purchase orders, and logins.";

  const handleExportCsv = () => {
    const today = new Date().toISOString().split("T")[0];
    let csvContent = "";
    let filename = `audit-history-${today}.csv`;

    if (entityFilter === "ai_chat" && isAdmin) {
      filename = `ai-audit-log-${today}.csv`;
      const headers = ["User", "Role", "Question", "Answer", "Sources", "Snapshot Time"];
      const rows = aiLogs.map((m) =>
        [
          m.userName,
          getRoleDisplayName(m.userRole),
          m.question,
          m.answer,
          (m.sources || []).join("; "),
          formatDateTime(m.snapshotAt),
        ]
          .map(escapeCsvCell)
          .join(",")
      );
      csvContent = "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
    } else {
      const headers = ["Action", "Category", "Performed By", "Role", "Details", "Date & Time"];
      const rows = logs.map((l) =>
        [
          formatActionLabel(l.action),
          getDisplayCategory(l.entityType),
          l.userName,
          getRoleDisplayName(l.userRole),
          formatDetails(l.details),
          formatDateTime(l.createdAt),
        ]
          .map(escapeCsvCell)
          .join(",")
      );
      csvContent = "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
    }

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const displayedLogs = logs.slice(0, visibleCount);
  const displayedAiLogs = aiLogs.slice(0, visibleCount);
  const totalCurrent = entityFilter === "ai_chat" ? aiLogs.length : logs.length;

  return (
    <div>
      <Topbar title="History" subtitle={subtitleText} />

      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5">
        {/* Filter Bar */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEntityFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  entityFilter === tab.id
                    ? "bg-slate-800 text-white shadow-xs"
                    : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setEntityFilter("ai_chat")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  entityFilter === "ai_chat"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-white text-indigo-700 hover:bg-indigo-50 border border-indigo-200"
                }`}
              >
                <Bot className="w-3.5 h-3.5" />
                <span>AI Audit Log</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 w-full">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search user, action, ID..."
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-800"
              />
            </div>

            {entityFilter !== "ai_chat" && (
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                <select
                  value={datePreset}
                  onChange={(e) => setDatePreset(e.target.value as DatePreset)}
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-slate-800"
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="last_7">Last 7 Days</option>
                  <option value="custom">Custom Range</option>
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={totalCurrent === 0}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={fetchHistory}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Custom Date Range Inputs */}
        {datePreset === "custom" && entityFilter !== "ai_chat" && (
          <div className="flex flex-wrap items-center gap-3 bg-white p-3 rounded-xl border border-slate-200 text-xs">
            <span className="font-semibold text-slate-600">Date Range:</span>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="px-2.5 py-1 border border-slate-200 rounded-lg text-slate-800"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="px-2.5 py-1 border border-slate-200 rounded-lg text-slate-800"
            />
          </div>
        )}

        {/* History Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {entityFilter === "ai_chat" ? (
                <Bot className="w-4 h-4 text-indigo-600" />
              ) : (
                <History className="w-4 h-4 text-slate-700" />
              )}
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                {entityFilter === "ai_chat"
                  ? "AI Assistant Audit Log (All Users)"
                  : "Activity History"}
              </h4>
            </div>
            <span className="text-xs font-medium text-slate-500">
              {totalCurrent} record{totalCurrent === 1 ? "" : "s"}
            </span>
          </div>

          <div className="overflow-x-auto">
            {entityFilter === "ai_chat" && isAdmin ? (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Question</th>
                    <th className="py-3 px-4">Answer Summary</th>
                    <th className="py-3 px-4">Sources</th>
                    <th className="py-3 px-4">Snapshot Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <TableRowsSkeleton rows={5} cols={5} />
                  ) : displayedAiLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-500">
                        No AI chat queries recorded yet.
                      </td>
                    </tr>
                  ) : (
                    displayedAiLogs.map((msg) => (
                      <tr key={msg._id} className="hover:bg-slate-50/60 transition-colors align-top">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{msg.userName}</span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border capitalize ${getRoleBadgeColor(
                                msg.userRole
                              )}`}
                            >
                              {getRoleDisplayName(msg.userRole)}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-900 font-medium max-w-xs">
                          {msg.question}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 max-w-md line-clamp-3">
                          {msg.answer}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1 max-w-[180px]">
                            {(msg.sources || []).slice(0, 4).map((s) => (
                              <span
                                key={s}
                                className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-slate-500 font-medium">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {formatDateTime(msg.snapshotAt)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Performed By</th>
                    <th className="py-3 px-4">Details</th>
                    <th className="py-3 px-4">Date &amp; Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <TableRowsSkeleton rows={5} cols={5} />
                  ) : displayedLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-500">
                        No history records found for this filter.
                      </td>
                    </tr>
                  ) : (
                    displayedLogs.map((log) => {
                      const CategoryIcon = getCategoryIcon(log.entityType);
                      const href = getEntityHref(log);
                      const displayUserRole =
                        log.userRole === ("manager" as any)
                          ? "finance"
                          : log.userRole === ("senior_approver" as any)
                          ? "admin"
                          : log.userRole;

                      return (
                        <tr key={log._id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${getActionBadgeClasses(
                                log.action
                              )}`}
                            >
                              {formatActionLabel(log.action)}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-slate-700 font-semibold">
                              <CategoryIcon className="w-3.5 h-3.5 text-slate-400" />
                              <span>{getDisplayCategory(log.entityType)}</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900">{log.userName}</span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border capitalize ${getRoleBadgeColor(
                                  displayUserRole
                                )}`}
                              >
                                {getRoleDisplayName(displayUserRole)}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-slate-600 max-w-md">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate">{formatDetails(log.details)}</span>
                              {href && (
                                <Link
                                  href={href}
                                  className="text-indigo-600 hover:text-indigo-800 inline-flex items-center flex-shrink-0"
                                  title="Open record"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap text-slate-500 font-medium">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {formatDateTime(log.createdAt)}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>

          {!loading && visibleCount < totalCurrent && (
            <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="px-4 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors shadow-xs"
              >
                Load More ({totalCurrent - visibleCount} remaining)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
