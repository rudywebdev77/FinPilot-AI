"use client";

import React, { useState, useEffect, useRef } from "react";
import { Topbar } from "@/components/layout/Topbar";
import {
  Sliders,
  Settings2,
  Bell,
  ShieldCheck,
  User,
  Save,
  BellRing,
  BellOff,
  Lock,
  KeyRound,
  Smartphone,
  LogOut,
  CheckCircle2,
  Camera,
  Trash2,
  Eye,
  EyeOff,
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
  const { user, role, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("general");

  // Approval rules state
  const [rules, setRules] = useState<any[]>([]);
  const [loadingRules, setLoadingRules] = useState(false);

  // General settings state
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [avatar, setAvatar] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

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
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [twoFA, setTwoFA] = useState(false);

  useEffect(() => {
    if (user?.name) setDisplayName(user.name);
    if (user?.email) setEmail(user.email);
    if (user?.department) setDepartment(user.department);
    setAvatar(user?.avatar || "");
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

  function handleAvatarSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSaveError("Please select an image file (PNG, JPG, WEBP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSaveError("Image size must be under 5MB.");
      return;
    }
    setSaveError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        setAvatar(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  async function handleSaveGeneral() {
    setSaveError(null);
    setSaved(false);
    setSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: displayName, email, department, avatar }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data.error || "Profile update failed.");
        return;
      }
      await refreshUser();
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      setSaveError("Failed to save changes.");
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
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
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwMsg({ type: "error", text: data.error || "Password change nahi ho saka." });
        return;
      }
      setPwMsg({ type: "success", text: "Password successfully change ho gaya." });
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
      setTimeout(() => setPwMsg(null), 3000);
    } catch {
      setPwMsg({ type: "error", text: "Network error. Dobara try karein." });
    }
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

        <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
          {/* Tabs */}
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl mb-6 w-full sm:w-fit">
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
                <div className="p-6 space-y-6">
                  {/* Profile Photo */}
                  <div className="flex items-center gap-4 pb-6 border-b border-slate-100">
                    {avatar ? (
                      <img
                        src={avatar}
                        alt={displayName || "Profile"}
                        className="w-16 h-16 rounded-full object-cover ring-2 ring-slate-200 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-full bg-slate-800 text-white flex items-center justify-center text-xl font-bold ring-2 ring-slate-200 flex-shrink-0">
                        {displayName?.[0]?.toUpperCase() || "U"}
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-700">Profile Photo</p>
                      <div className="flex items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarSelect}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          Upload Photo
                        </button>
                        {avatar && (
                          <button
                            type="button"
                            onClick={() => setAvatar("")}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">PNG, JPG or WEBP (max 5MB)</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      placeholder="your@email.com"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Department / Title</label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      placeholder="e.g. Executive & Systems"
                    />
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
              </div>

              {/* Save button */}
              <div className="flex items-center gap-3">
                <button
                  onClick={handleSaveGeneral}
                  disabled={saving}
                  className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors"
                >
                  <Save className="w-4 h-4" />
                  {saving ? "Saving..." : "Save Changes"}
                </button>
                {saved && (
                  <span className="flex items-center gap-1.5 text-sm text-emerald-600 font-semibold">
                    <CheckCircle2 className="w-4 h-4" /> Saved!
                  </span>
                )}
                {saveError && (
                  <span className="text-sm text-red-600 font-semibold">
                    {saveError}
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
                    <div className="relative">
                      <input
                        type={showCurrentPassword ? "text" : "password"}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg pl-3 pr-10 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                        placeholder="••••••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword((p) => !p)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                      >
                        {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">New Password</label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg pl-3 pr-10 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                        placeholder="••••••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((p) => !p)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Confirm New Password</label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg pl-3 pr-10 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                        placeholder="••••••••"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((p) => !p)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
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
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${getRoleBadgeColor(rule.requiredRole)}`}>
                              {getRoleDisplayName(rule.requiredRole)}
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