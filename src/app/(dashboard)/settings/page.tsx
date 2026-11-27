"use client";

import React, { useState, useEffect } from "react";
import { Topbar } from "@/components/layout/Topbar";
import {
  Settings,
  Database,
  Sparkles,
  Shield,
  CheckCircle2,
  Building2,
  Lock,
  FileCheck,
  ShieldCheck,
  Sliders,
  Globe,
  Clock,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { getRoleDisplayName, getRoleBadgeColor } from "@/lib/utils";
import { PermissionGuard } from "@/components/auth/PermissionGuard";

export default function SettingsPage() {
  const { user, role } = useAuth();
  const [rules, setRules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/approvals/rules")
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setRules(data.rules);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  return (
    <PermissionGuard
      allowedRoles={["admin"]}
      fallbackTitle="System Settings Restricted"
      fallbackMessage="System configurations and approval rules are restricted to System Administrators. Switch to Admin to access."
    >
      <div>
        <Topbar
          title="Settings"
          subtitle="System configuration, workspace preferences, and approval rules."
        />

        <div className="p-8 max-w-7xl mx-auto space-y-6">
          {/* System Status Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-indigo-600" />
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Database Service
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Connected
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900">Synchronized & Available</p>
              <p className="text-xs text-slate-500 mt-1">
                Real-time ledger updates with automatic data persistence.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    AI OCR & Vision
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Operational
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900">Active Document Pipeline</p>
              <p className="text-xs text-slate-500 mt-1">
                Automated invoice line-item extraction and 2-way PO matching.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-purple-600" />
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Active Session
                  </span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 uppercase">
                  {getRoleDisplayName(role)}
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900">{user?.name || "System Admin"}</p>
              <p className="text-xs text-slate-500 mt-1 font-mono">{user?.email || "admin@finpilot.ai"}</p>
            </div>
          </div>

          {/* Organization & Workspace Preferences */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-slate-700" />
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Organization & Workspace Preferences
                </h4>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">Corporate AP Policy</span>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Organization Name
                </label>
                <p className="text-xs font-bold text-slate-900">FinPilot Technologies Inc.</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Primary Accounting Entity</p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Operating Currency
                </label>
                <p className="text-xs font-bold text-slate-900">USD — United States Dollar ($)</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Default invoice ledger currency</p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  PO Matching Rule
                </label>
                <p className="text-xs font-bold text-slate-900">2-Way Strict Match</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Line-item quantity & amount verification</p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Discrepancy Escalation
                </label>
                <p className="text-xs font-bold text-slate-900">Senior Approver / Finance</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Required for any amount over PO</p>
              </div>
            </div>
          </div>

          {/* Approval Rules Matrix */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-slate-700" />
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Approval Routing Rules
                </h4>
              </div>
              <span className="text-xs text-slate-500 font-medium">{rules.length} Configured Rules</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Rule Name</th>
                    <th className="py-3 px-4">Amount Threshold</th>
                    <th className="py-3 px-4">Authorized Role</th>
                    <th className="py-3 px-4">Discrepancy Escalation</th>
                    <th className="py-3 px-4">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rules.map((rule) => (
                    <tr key={rule._id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-slate-900">{rule.name}</td>
                      <td className="py-3.5 px-4 font-semibold text-slate-700">
                        {rule.maxAmount > 10000000
                          ? `Above $${rule.minAmount.toLocaleString()}`
                          : `$${rule.minAmount.toLocaleString()} – $${rule.maxAmount.toLocaleString()}`}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border capitalize ${getRoleBadgeColor(
                            rule.requiredRole
                          )}`}
                        >
                          {rule.requiredRole.replace("_", " ")}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {rule.requiresDiscrepancyReview ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-300">
                            Mandatory Review
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">Standard</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 max-w-xs leading-relaxed">
                        {rule.description}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Security & Audit Policies */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Security, Compliance & Audit Trail
              </h4>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              All transactions, approvals, rejections, user modifications, and ledger modifications are immutably logged with user identity, timestamp, and IP address.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100 text-xs">
              <div className="flex items-center gap-2 text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                <span>256-bit Encryption at rest & TLS 1.3 in transit</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                <span>Role-Based Access Control (RBAC) enforced</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                <span>Comprehensive Audit Log for every action</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PermissionGuard>
  );
}
