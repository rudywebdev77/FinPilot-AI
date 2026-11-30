"use client";

import React, { useState, useEffect } from "react";
import { Topbar } from "@/components/layout/Topbar";
import { Sliders } from "lucide-react";
import { getRoleBadgeColor } from "@/lib/utils";
import { PermissionGuard } from "@/components/auth/PermissionGuard";

export default function SettingsPage() {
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
          subtitle="Approval routing rules and system configuration."
        />

        <div className="p-8 max-w-7xl mx-auto space-y-6">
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
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-slate-400">
                        Loading...
                      </td>
                    </tr>
                  ) : rules.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-slate-400">
                        No rules configured.
                      </td>
                    </tr>
                  ) : (
                    rules.map((rule) => (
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
                    ))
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
