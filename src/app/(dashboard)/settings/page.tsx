"use client";

import React, { useState, useEffect } from "react";
import { Topbar } from "@/components/layout/Topbar";
import {
  Sliders,
  Settings2,
  Bell,
  ShieldCheck,
  User,
  Mail,
  Globe,
  Clock,
  Save,
  BellRing,
  BellOff,
  Lock,
  KeyRound,
  Smartphone,
  LogOut,
  CheckCircle2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { getRoleDisplayName, getRoleBadgeColor } from "@/lib/utils";
import { PermissionGuard } from "@/components/auth/PermissionGuard";

type Tab = "general" | "notifications" | "security" | "approval-rules";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "general", label: "General Settings", icon: <Settings2 className="w-4 h-4" /> },
  { id: "notifications", label: "Notifications", icon: <Bell className="w-4 h-4" /> },
  { id: "security", label: "Security", icon: <ShieldCheck className="w-4 h-4" /> },
  { id: "approval-rules", label: "Approval Rules", icon: <Sliders className="w-4 h-4" /> },
];

function Toggle({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!enabled)}
      className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${enabled ? "bg-indigo-600" : "bg-slate-200"
        }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${enabled ? "translate-x-4" : "translate-x-0"
          }`}
      />
    </button>
  );
}

export default function SettingsPage() {
  const { user, role } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("general");

  // Approval rules state
  const [rules, setRules] = useState<any[]>([]);
  const [loadingRules, setLoadingRules] = useState(false);

  // General settings state
  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Karachi");
  const [language, setLanguage] = useState("en");
  const [saved, setSaved] = useState(false);

  // Notification toggles
  const [notifs, setNotifs] = useState({
    invoiceUploaded: true,
    invoiceApproved: true,
    invoiceRejected: true,
    approvalRequired: true,
    discrepancyAlert: true,
    weeklyReport: false,
    systemUpdates: false,
  });

  // Security state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwMsg, setPwMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [twoFA, setTwoFA] = useState(false);

  useEffect(() => {
    if (user?.name) setDisplayName(user.name);
  }, [user]);

  useEffect(() => {
    if (activeTab === "approval-rules" && rules.length === 0) {
      setLoadingRules(true);
      fetch("/api/approvals/rules")
        .then((res) => res.json())
        .then((data) => { if (data.success) setRules(data.rules); })
        .catch((err) => console.error(err))
        .finally(() => setLoadingRules(false));
    }
  }, [activeTab]);

  function handleSaveGeneral() {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwMsg({ type: "error", text: "Sab fields fill karein." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ type: "error", text: "New password aur Confirm password match nahi karte." });
      return;
    }
    if (newPassword.length < 8) {
      setPwMsg({ type: "error", text: "Password kam se kam 8 characters ka hona chahiye." });
      return;
    }
    setPwMsg({ type: "success", text: "Password successfully change ho gaya." });
    setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    setTimeout(() => setPwMsg(null), 3000);
  }

  return (
    <PermissionGuard
      allowedRoles={["admin"]}
      fallbackTitle="System Settings Restricted"
      fallbackMessage="System configurations and approval rules are restricted to System Administrators. Switch to Admin to access."
    >
      <div>
        <Topbar
          title="Settings"
          subtitle="Manage your account, notifications, and system configuration."
        />

        <div className="p-8 max-w-5xl mx-auto">
          {/* Tabs */}
          <div className="flex gap-1 bg-slate-100 p-1 rounded-xl mb-7 w-fit">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-150 ${activeTab === tab.id
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                  }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>

          {/* ── GENERAL SETTINGS ── */}
          {activeTab === "general" && (
            <div className="space-y-6">
              {/* Profile */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                  <User className="w-4 h-4 text-slate-700" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Profile Information</h4>
                </div>
                <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Display Name</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      placeholder="Your name"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Email Address</label>
                    <input
                      type="email"
                      value={user?.email || ""}
                      disabled
                      className="w-full border border-slate-100 rounded-lg px-3 py-2 text-sm text-slate-400 bg-slate-50 cursor-not-allowed"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">Email change nahi ki ja sakti.</p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Role</label>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-[11px] font-semibold px-2.5 py-1 rounded border ${getRoleBadgeColor(role || "")}`}>
                        {getRoleDisplayName(role)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Preferences */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-slate-700" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Regional Preferences</h4>
                </div>
                <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Language</label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="en">English</option>
                      <option value="ur">Urdu</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Timezone</label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="Asia/Karachi">Asia/Karachi (PKT, UTC+5)</option>
                      <option value="America/New_York">America/New York (EST, UTC-5)</option>
                      <option value="Europe/London">Europe/London (GMT, UTC+0)</option>
                      <option value="Asia/Dubai">Asia/Dubai (GST, UTC+4)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Save button */}
              <div className="flex items-center gap-3">
                <button
                  onClick={handleSaveGeneral}
                  className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors"
                >
                  <Save className="w-4 h-4" />
                  Save Changes
                </button>
                {saved && (
                  <span className="flex items-center gap-1.5 text-sm text-emerald-600 font-semibold">
                    <CheckCircle2 className="w-4 h-4" /> Saved!
                  </span>
                )}
              </div>
            </div>
          )}

          {/* ── NOTIFICATIONS ── */}
          {activeTab === "notifications" && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-slate-700" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Invoice & Approval Alerts</h4>
                </div>
                <div className="divide-y divide-slate-100">
                  {[
                    { key: "invoiceUploaded", label: "Invoice Uploaded", desc: "Jab bhi koi invoice upload ho." },
                    { key: "invoiceApproved", label: "Invoice Approved", desc: "Invoice approve hone par notify karein." },
                    { key: "invoiceRejected", label: "Invoice Rejected", desc: "Invoice reject hone par notify karein." },
                    { key: "approvalRequired", label: "Approval Required", desc: "Jab koi invoice aapki approval ka wait kar raha ho." },
                    { key: "discrepancyAlert", label: "PO Discrepancy Alert", desc: "Invoice aur PO mismatch hone par alert karein." },
                  ].map(({ key, label, desc }) => (
                    <div key={key} className="flex items-center justify-between px-6 py-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{label}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                      </div>
                      <Toggle
                        enabled={notifs[key as keyof typeof notifs]}
                        onChange={(v) => setNotifs((n) => ({ ...n, [key]: v }))}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                  <BellOff className="w-4 h-4 text-slate-700" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">System & Reports</h4>
                </div>
                <div className="divide-y divide-slate-100">
                  {[
                    { key: "weeklyReport", label: "Weekly Summary Report", desc: "Har hafta financial summary email karein." },
                    { key: "systemUpdates", label: "System Updates", desc: "New features aur system updates ke barey mein batayein." },
                  ].map(({ key, label, desc }) => (
                    <div key={key} className="flex items-center justify-between px-6 py-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{label}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                      </div>
                      <Toggle
                        enabled={notifs[key as keyof typeof notifs]}
                        onChange={(v) => setNotifs((n) => ({ ...n, [key]: v }))}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── SECURITY ── */}
          {activeTab === "security" && (
            <div className="space-y-6">
              {/* Active Session */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-slate-700" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Active Session</h4>
                </div>
                <div className="p-6 flex items-center justify-between flex-wrap gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center">
                      <User className="w-5 h-5 text-indigo-600" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">{user?.name || "Admin"}</p>
                      <p className="text-xs text-slate-500 font-mono">{user?.email || "admin@finpilot.ai"}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-[11px] text-emerald-600 font-semibold">Currently Active</span>
                      </div>
                    </div>
                  </div>
                  <span className={`text-[11px] font-bold px-2.5 py-1 rounded border ${getRoleBadgeColor(role || "")}`}>
                    {getRoleDisplayName(role)}
                  </span>
                </div>
              </div>

              {/* Change Password */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-slate-700" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Change Password</h4>
                </div>
                <form onSubmit={handleChangePassword} className="p-6 space-y-4 max-w-md">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Current Password</label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      placeholder="••••••••"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">New Password</label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      placeholder="••••••••"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Confirm New Password</label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      placeholder="••••••••"
                    />
                  </div>
                  {pwMsg && (
                    <p className={`text-xs font-semibold ${pwMsg.type === "success" ? "text-emerald-600" : "text-red-600"}`}>
                      {pwMsg.text}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors"
                  >
                    <Lock className="w-4 h-4" />
                    Update Password
                  </button>
                </form>
              </div>

              {/* Two-Factor Auth */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-slate-700" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Two-Factor Authentication</h4>
                </div>
                <div className="p-6 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Enable 2FA</p>
                    <p className="text-xs text-slate-500 mt-0.5">Login ke waqt extra security layer add karein.</p>
                  </div>
                  <Toggle enabled={twoFA} onChange={setTwoFA} />
                </div>
              </div>
            </div>
          )}

          {/* ── APPROVAL RULES ── */}
          {activeTab === "approval-rules" && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-slate-700" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Approval Routing Rules</h4>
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
                    {loadingRules ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-4 text-center text-slate-400">Loading...</td>
                      </tr>
                    ) : rules.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-4 text-center text-slate-400">No rules configured.</td>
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
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border capitalize ${getRoleBadgeColor(rule.requiredRole)}`}>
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
                          <td className="py-3.5 px-4 text-slate-500 max-w-xs leading-relaxed">{rule.description}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </PermissionGuard>
  );
}
