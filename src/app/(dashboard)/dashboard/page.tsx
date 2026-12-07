"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Topbar } from "@/components/layout/Topbar";
import {
  DollarSign,
  Clock,
  AlertTriangle,
  FileCheck,
  Receipt,
  CheckCircle2,
  XCircle,
  Copy,
  ChevronRight,
  UploadCloud,
  Sparkles,
  Building2,
  BarChart3,
  Users,
} from "lucide-react";
import {
  formatCurrency,
  formatDate,
  getStatusBadgeClasses,
  getRoleBadgeColor,
  getRoleDisplayName,
  isInvoiceOverdue,
} from "@/lib/utils";
import { IInvoice, IAuditLog } from "@/types";
import { useAuth } from "@/components/auth/AuthProvider";
import { fetchWithClientCache, getCachedData } from "@/lib/clientCache";
import { DashboardSkeleton } from "@/components/ui/Skeleton";
import { computeSpendingTrend, SpendingTimeframe } from "@/lib/analytics/spendingTrend";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

export default function DashboardPage() {
  const { role } = useAuth();
  const cachedInvoices = getCachedData<{ success: boolean; invoices: IInvoice[] }>("/api/invoices");
  const cachedUsers =
    role === "admin"
      ? getCachedData<{ success: boolean; users: any[] }>("/api/users")
      : null;

  const [invoices, setInvoices] = useState<IInvoice[]>(
    cachedInvoices?.success ? cachedInvoices.invoices : []
  );
  const [activeUsersCount, setActiveUsersCount] = useState<number>(
    cachedUsers?.success && Array.isArray(cachedUsers.users) ? cachedUsers.users.length : 0
  );
  const [auditLogs, setAuditLogs] = useState<IAuditLog[]>([]);
  const [loading, setLoading] = useState(!cachedInvoices?.success);
  const [timeframe, setTimeframe] = useState<SpendingTimeframe>("monthly");

  const fetchDashboardData = async () => {
    if (!getCachedData("/api/invoices")) {
      setLoading(true);
    }
    try {
      const [invData, usrData] = await Promise.all([
        fetchWithClientCache<{ success: boolean; invoices: IInvoice[] }>("/api/invoices"),
        role === "admin"
          ? fetchWithClientCache<{ success: boolean; users: any[] }>("/api/users")
          : Promise.resolve(null),
      ]);
      if (invData?.success) {
        setInvoices(invData.invoices);
      }
      if (usrData?.success && Array.isArray(usrData.users)) {
        setActiveUsersCount(usrData.users.length);
      }
    } catch (err) {
      console.error("Dashboard data load error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [role]);

  // Compute live KPIs
  const now = new Date();
  const activeSpendInvoices = invoices.filter((i) =>
    ["pending_approval", "approved", "paid"].includes(i.status)
  );
  const totalPayable = activeSpendInvoices.reduce(
    (sum, i) => sum + (Number(i.totalAmount) || 0),
    0
  );
  const unpaidPayable = invoices
    .filter((i) => ["pending_approval", "approved"].includes(i.status))
    .reduce((sum, i) => sum + (Number(i.totalAmount) || 0), 0);
  const paidSpend = invoices
    .filter((i) => i.status === "paid")
    .reduce((sum, i) => sum + (Number(i.totalAmount) || 0), 0);

  const pendingApprovals = invoices.filter((i) => i.status === "pending_approval");
  const overdueInvoices = invoices.filter((i) => isInvoiceOverdue(i));

  const discrepancyInvoices = invoices.filter(
    (i) =>
      i.poMatchResult?.status === "over_po" ||
      (i.poMatchResult?.difference && i.poMatchResult.difference > 0)
  );

  const duplicateInvoices = invoices.filter(
    (i) =>
      i.validationResult?.checks?.duplicateInvoiceNumber ||
      i.validationResult?.errors?.some((e) => e.toLowerCase().includes("duplicate"))
  );

  const myUploadsToday = invoices.filter((i) => {
    const d = new Date(i.createdAt);
    return (
      !isNaN(d.getTime()) &&
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  });

  const approvedThisMonth = invoices.filter((i) => {
    if (i.status !== "approved" && i.status !== "paid") return false;
    const d = new Date(i.updatedAt || i.createdAt);
    return (
      !isNaN(d.getTime()) &&
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth()
    );
  });

  const recentInvoices = invoices.slice(0, 5);

  const chartData = computeSpendingTrend(activeSpendInvoices, timeframe);

  const timeframeMeta: Record<string, { title: string; subtitle: string }> = {
    today: {
      title: "Today's Spending Trend",
      subtitle: "Summary of today's payment volume.",
    },
    weekly: {
      title: "Weekly Spending Trend",
      subtitle: "Summary of your weekly payment volume.",
    },
    monthly: {
      title: "Monthly Spending Trend",
      subtitle: "Summary of your monthly payment volume.",
    },
    yearly: {
      title: "Yearly Spending Trend",
      subtitle: "Summary of your annual payment volume.",
    },
  };

  return (
    <div>
      <Topbar
        title="Dashboard"
        subtitle="Overview of your invoices, payments, and spending."
      />

      {loading ? (
        <DashboardSkeleton />
      ) : (
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Key Metrics KPI Cards */}
        <div
          className={`grid grid-cols-2 md:grid-cols-3 ${role === "admin" ? "" : "xl:grid-cols-5"
            } gap-4 sm:gap-5`}
        >
          {/* Card 1: Total Payables (All roles) */}
          <Link
            href="/invoices"
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300 transition-all duration-200 flex flex-col justify-between cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2 text-slate-600 mb-2">
              <span className="text-xs font-semibold truncate min-w-0">Total Spend &amp; Payables</span>
              <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100 flex-shrink-0">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {formatCurrency(totalPayable)}
              </p>
              <p className="text-[11px] text-slate-600 font-medium mt-1 min-h-[1rem] leading-4 truncate">
                Unpaid: {formatCurrency(unpaidPayable)} • Paid: {formatCurrency(paidSpend)}
              </p>
            </div>
          </Link>

          {/* Card 2: Pending Approvals (Finance & Admin only) */}
          {(role === "finance" || role === "admin") && (
            <Link
              href="/approvals"
              className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300 transition-all duration-200 flex flex-col justify-between cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2 text-slate-600 mb-2">
                <span className="text-xs font-semibold truncate min-w-0">Pending Approvals</span>
                <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600 group-hover:bg-amber-100 flex-shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {pendingApprovals.length}
                </p>
                <p className="text-[11px] text-slate-600 font-medium mt-1 min-h-[1rem] leading-4 truncate">
                  In approval routing
                </p>
              </div>
            </Link>
          )}

          {/* Card 3: PO Discrepancies (All roles) */}
          <Link
            href="/invoices?filter=discrepancy"
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300 transition-all duration-200 flex flex-col justify-between cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2 text-slate-600 mb-2">
              <span className="text-xs font-semibold truncate min-w-0">PO Discrepancies</span>
              <div className="p-1.5 rounded-lg bg-amber-50 text-amber-700 group-hover:bg-amber-100 flex-shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {discrepancyInvoices.length}
              </p>
              <p className="text-[11px] text-amber-800 font-medium mt-1 min-h-[1rem] leading-4 truncate">
                +$500 over
              </p>
            </div>
          </Link>

          {/* Card 4: Overdue Invoices (All roles) */}
          <Link
            href="/invoices?filter=overdue"
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300 transition-all duration-200 flex flex-col justify-between cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2 text-slate-600 mb-2">
              <span className="text-xs font-semibold truncate min-w-0">Overdue Invoices</span>
              <div className="p-1.5 rounded-lg bg-rose-50 text-rose-600 group-hover:bg-rose-100 flex-shrink-0">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {overdueInvoices.length}
              </p>
              <p className="text-[11px] text-rose-700 font-medium mt-1 min-h-[1rem] leading-4 truncate">
                Past payment terms
              </p>
            </div>
          </Link>

          {/* Card 5: Duplicates (Accountant & Admin only) */}
          {(role === "accountant" || role === "admin") && (
            <Link
              href="/invoices?filter=duplicates"
              className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300 transition-all duration-200 flex flex-col justify-between cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2 text-slate-600 mb-2">
                <span className="text-xs font-semibold truncate min-w-0">Duplicates</span>
                <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-100 flex-shrink-0">
                  <Copy className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {duplicateInvoices.length}
                </p>
                <p className="text-[11px] text-slate-600 font-medium mt-1 min-h-[1rem] leading-4 truncate">
                  Blocked automatically
                </p>
              </div>
            </Link>
          )}

          {/* Role-Specific Card: Accountant -> My Uploads Today */}
          {role === "accountant" && (
            <Link
              href="/invoices/upload"
              className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300 transition-all duration-200 flex flex-col justify-between cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2 text-slate-600 mb-2">
                <span className="text-xs font-semibold truncate min-w-0">My Uploads Today</span>
                <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100 flex-shrink-0">
                  <UploadCloud className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {myUploadsToday.length}
                </p>
                <p className="text-[11px] text-emerald-700 font-medium mt-1 min-h-[1rem] leading-4 truncate">
                  Uploaded today
                </p>
              </div>
            </Link>
          )}

          {/* Role-Specific Card: Finance -> Approved This Month */}
          {role === "finance" && (
            <Link
              href="/reports"
              className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300 transition-all duration-200 flex flex-col justify-between cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2 text-slate-600 mb-2">
                <span className="text-xs font-semibold truncate min-w-0">Approved This Month</span>
                <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100 flex-shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {approvedThisMonth.length}
                </p>
                <p className="text-[11px] text-emerald-700 font-medium mt-1 min-h-[1rem] leading-4 truncate">
                  Processed this month
                </p>
              </div>
            </Link>
          )}

          {/* Role-Specific Card: Admin -> Active Users */}
          {role === "admin" && (
            <Link
              href="/users"
              className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300 transition-all duration-200 flex flex-col justify-between cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2 text-slate-600 mb-2">
                <span className="text-xs font-semibold truncate min-w-0">Active Users</span>
                <div className="p-1.5 rounded-lg bg-purple-50 text-purple-600 group-hover:bg-purple-100 flex-shrink-0">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {activeUsersCount}
                </p>
                <p className="text-[11px] text-slate-600 font-medium mt-1 min-h-[1rem] leading-4 truncate">
                  Team accounts active
                </p>
              </div>
            </Link>
          )}
        </div>

        {/* Charts & Visual Analytics Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Main Chart: Spending Trend */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition-shadow duration-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {timeframeMeta[timeframe].title}
                </h3>
                <p className="text-xs text-slate-500">
                  {timeframeMeta[timeframe].subtitle}
                </p>
              </div>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                {(["today", "weekly", "monthly", "yearly"] as SpendingTimeframe[]).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeframe(tf)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-all duration-150 ${timeframe === tf
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-700"
                      }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-72 w-full pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "#64748b", fontSize: 12 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "#64748b", fontSize: 12 }}
                    tickFormatter={(val) =>
                      val >= 1000
                        ? `$${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k`
                        : `$${val}`
                    }
                  />
                  <Tooltip
                    formatter={(value: any, _name: any, item: any) => [
                      `${formatCurrency(Number(value))} (${item?.payload?.invoices ?? 0} invoice${item?.payload?.invoices === 1 ? "" : "s"
                      })`,
                      "Spend",
                    ]}
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      color: "#fff",
                      borderRadius: "0.75rem",
                      border: "none",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="spend"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#spendGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Side Card: Quick Actions */}
          <div className="lg:col-span-4 bg-navy-900 rounded-2xl border border-slate-800 p-6 text-white shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="p-1 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <Sparkles className="w-4 h-4" />
                </span>
                <h4 className="text-sm font-bold">Quick Actions</h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed mb-6">
                Upload new invoices, review approvals, or ask the AI assistant.
              </p>

              <div className="space-y-3">
                {(role === "accountant" || role === "admin") && (
                  <Link
                    href="/invoices/upload"
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-xs flex items-center justify-between transition-colors shadow-md"
                  >
                    <div className="flex items-center gap-2">
                      <UploadCloud className="w-4 h-4" />
                      <span>Upload Invoice</span>
                    </div>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                )}

                {(role === "finance" || role === "admin") && (
                  <Link
                    href="/approvals"
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700/80 text-slate-200 font-semibold text-xs flex items-center justify-between transition-colors border border-slate-700"
                  >
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-400" />
                      <span>Pending Approvals ({pendingApprovals.length})</span>
                    </div>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                )}

                {role === "finance" && (
                  <Link
                    href="/reports"
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700/80 text-slate-200 font-semibold text-xs flex items-center justify-between transition-colors border border-slate-700"
                  >
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-emerald-400" />
                      <span>Reports</span>
                    </div>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                )}

                {role === "admin" && (
                  <Link
                    href="/users"
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700/80 text-slate-200 font-semibold text-xs flex items-center justify-between transition-colors border border-slate-700"
                  >
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-sky-400" />
                      <span>Users</span>
                    </div>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                )}

                <Link
                  href="/assistant"
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700/80 text-slate-200 font-semibold text-xs flex items-center justify-between transition-colors border border-slate-700"
                >
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-400" />
                    <span>Ask AI Assistant</span>
                  </div>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
              <span>System Status</span>
              <span className="text-emerald-400 font-medium">All Systems Active</span>
            </div>
          </div>
        </div>

        {/* Recent Invoices Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Recent Invoices</h3>
              <p className="text-xs text-slate-500">Latest extracted documents and current approval states.</p>
            </div>
            <Link
              href="/invoices"
              className="text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center gap-1"
            >
              <span>View All Invoices</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">PO Verification</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Required Approver</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentInvoices.map((inv) => {
                  const badge = getStatusBadgeClasses(inv.status);
                  const isOverPO = inv.poMatchResult?.status === "over_po";

                  return (
                    <tr key={inv._id} className="hover:bg-slate-50 transition-colors duration-150">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 truncate max-w-[180px]">
                        {inv.vendorName}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{formatDate(inv.dueDate)}</td>
                      <td className="py-3.5 px-4">
                        {isOverPO ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                            <span>+${inv.poMatchResult.difference.toFixed(2)} Over PO</span>
                          </span>
                        ) : inv.poMatchResult?.status === "exact" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Matched</span>
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[10px]">No PO</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900 text-sm">
                        {formatCurrency(inv.totalAmount)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border capitalize ${getRoleBadgeColor(
                            inv.requiredApprovalRole || "finance"
                          )}`}
                        >
                          {getRoleDisplayName(inv.requiredApprovalRole || "finance")}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          {inv.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Link
                          href={`/invoices/${inv._id}`}
                          className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold"
                        >
                          Inspect
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
