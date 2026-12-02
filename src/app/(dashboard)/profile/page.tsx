"use client";

import React, { useState, useEffect } from "react";
import { Topbar } from "@/components/layout/Topbar";
import {
  UserCircle,
  Lock,
  ShieldCheck,
  Bell,
  Globe,
  Camera,
  Save,
  KeyRound,
  Smartphone,
  Eye,
  EyeOff,
  CheckCircle2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useToast } from "@/components/ui/Toast";
import { getRoleBadgeColor, getRoleDisplayName } from "@/lib/utils";
import { Skeleton } from "@/components/ui/Skeleton";

const TWO_FA_DEVICES = [
  "Authenticator App (Primary)",
  "Hardware Security Key (YubiKey)",
  "SMS Authenticator Backup",
];

const LANGUAGES = [
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "ur-PK", label: "Urdu (Pakistan)" },
];

const TIMEZONES = [
  { value: "Asia/Karachi", label: "Pakistan Standard Time (PKT, UTC+5)" },
  { value: "UTC", label: "Coordinated Universal Time (UTC)" },
  { value: "Asia/Dubai", label: "Gulf Standard Time (GST, UTC+4)" },
  { value: "Europe/London", label: "London (GMT / BST)" },
  { value: "America/New_York", label: "US Eastern (EST / EDT)" },
];

export default function MyProfilePage() {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Identity
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("accountant");
  const [department, setDepartment] = useState("Accounting");
  const [avatar, setAvatar] = useState("");

  // 2FA & Device
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [twoFactorDevice, setTwoFactorDevice] = useState("Authenticator App (Primary)");

  // Notifications
  const [notifPrefs, setNotifPrefs] = useState({
    invoiceAlerts: true,
    approvalAlerts: true,
    overdueReminders: true,
    securityAlerts: true,
  });

  // Language & Timezone
  const [language, setLanguage] = useState("en-US");
  const [timezone, setTimezone] = useState("Asia/Karachi");

  // Password Change
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  useEffect(() => {
    const loadProfile = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/profile", { cache: "no-store" });
        const data = await res.json();
        if (res.ok && data?.success && data.profile) {
          const p = data.profile;
          setName(p.name || "");
          setEmail(p.email || "");
          setRole(p.role || "accountant");
          setDepartment(p.department || "Accounting");
          setAvatar(p.avatar || "");
          setTwoFactorEnabled(p.role === "finance" ? true : Boolean(p.twoFactorEnabled));
          setTwoFactorDevice(p.twoFactorDevice || "Authenticator App (Primary)");
          setNotifPrefs({
            invoiceAlerts: p.notificationPreferences?.invoiceAlerts ?? true,
            approvalAlerts: p.notificationPreferences?.approvalAlerts ?? true,
            overdueReminders: p.notificationPreferences?.overdueReminders ?? true,
            securityAlerts: p.notificationPreferences?.securityAlerts ?? true,
          });
          setLanguage(p.language || "en-US");
          setTimezone(p.timezone || "Asia/Karachi");
        }
      } catch (err) {
        console.error("Failed to load profile:", err);
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, [user?.id]);

  const isFinance = role === "finance";
  const roleLimitLabel =
    role === "admin"
      ? "Full System Access & Overrides"
      : role === "finance"
      ? "Approvals up to $5,000 & Reports"
      : "Invoice Upload & PO Matching (View Only Vendors)";

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500 * 1024) {
      toast.error("File Too Large", "Please choose an image smaller than 500KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatar(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || name.trim().length < 2) {
      toast.error("Validation Error", "Name must be at least 2 characters.");
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          avatar,
          twoFactorEnabled: isFinance ? true : twoFactorEnabled,
          twoFactorDevice,
          notificationPreferences: notifPrefs,
          language,
          timezone,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success("Profile Saved", "Your profile preferences and security settings were updated.");
        await refreshUser();
      } else {
        toast.error("Update Failed", data.error || "Could not update profile.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to save profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast.error("Validation Error", "Please enter your current password.");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("Validation Error", "New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Validation Error", "New passwords do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success("Password Updated", "Your account password has been changed.");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        toast.error("Password Change Failed", data.error || "Could not update password.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to update password.");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div>
      <Topbar
        title="My Profile"
        subtitle="Manage your personal details, password, 2FA device, and notification preferences."
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-36 w-full rounded-2xl" />
          </div>
        ) : (
          <>
            {/* Profile Details, 2FA, Notifications, Language/Timezone */}
            <form onSubmit={handleSaveProfile} className="space-y-6">
              {/* Identity & Photo */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <UserCircle className="w-4 h-4 text-slate-700" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Personal Information &amp; Role Scope
                  </h3>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                  <div className="relative flex-shrink-0">
                    {avatar ? (
                      <img
                        src={avatar}
                        alt={name}
                        className="w-16 h-16 rounded-2xl object-cover ring-2 ring-slate-200"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-slate-900 text-white flex items-center justify-center text-xl font-bold">
                        {name?.[0] || "U"}
                      </div>
                    )}
                    <label
                      htmlFor="avatar-upload"
                      className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center cursor-pointer hover:bg-slate-700 shadow-sm border-2 border-white"
                      title="Upload photo"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <input
                        id="avatar-upload"
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:bg-white"
                        required
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Profile Photo URL
                      </label>
                      <input
                        type="text"
                        value={avatar.startsWith("data:") ? "" : avatar}
                        onChange={(e) => setAvatar(e.target.value)}
                        placeholder="Paste image URL or upload via camera icon"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:bg-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Locked Email & Role */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-xs">
                  <div>
                    <label className="flex items-center gap-1 font-semibold text-slate-700 mb-1">
                      <span>Work Email</span>
                      <Lock className="w-3 h-3 text-slate-400" />
                    </label>
                    <input
                      type="email"
                      value={email}
                      disabled
                      className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-500 font-mono cursor-not-allowed"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      Locked — only System Admin can change your email address.
                    </p>
                  </div>

                  <div>
                    <label className="flex items-center gap-1 font-semibold text-slate-700 mb-1">
                      <span>Assigned Role &amp; Limits</span>
                      <Lock className="w-3 h-3 text-slate-400" />
                    </label>
                    <div className="px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${getRoleBadgeColor(
                          role
                        )}`}
                      >
                        {getRoleDisplayName(role)}
                      </span>
                      <span className="text-[11px] text-slate-500 truncate">{department}</span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">{roleLimitLabel}</p>
                  </div>
                </div>
              </div>

              {/* Two-Factor Authentication (2FA) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Two-Factor Authentication (2FA) &amp; Device
                    </h3>
                  </div>
                  {isFinance && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      Mandatory for Finance Manager
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center text-xs">
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                    <div>
                      <p className="font-semibold text-slate-900">2FA Protection</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {isFinance
                          ? "Required for invoice approvals and disbursements."
                          : "Add an extra layer of security at sign-in."}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isFinance}
                      onClick={() => !isFinance && setTwoFactorEnabled((prev) => !prev)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        twoFactorEnabled ? "bg-emerald-600" : "bg-slate-300"
                      } ${isFinance ? "opacity-80 cursor-not-allowed" : "cursor-pointer"}`}
                      aria-label="Toggle 2FA"
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          twoFactorEnabled ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                      <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                      <span>Active 2FA Device</span>
                    </label>
                    <select
                      value={twoFactorDevice}
                      onChange={(e) => setTwoFactorDevice(e.target.value)}
                      disabled={!twoFactorEnabled}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 disabled:opacity-50"
                    >
                      {TWO_FA_DEVICES.map((dev) => (
                        <option key={dev} value={dev}>
                          {dev}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Notification Preferences & Language / Timezone */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Bell className="w-4 h-4 text-slate-700" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Email Notification Preferences
                    </h3>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {[
                      { key: "invoiceAlerts", label: "New invoice uploads & extractions" },
                      { key: "approvalAlerts", label: "Pending approval & decision alerts" },
                      { key: "overdueReminders", label: "Overdue invoice reminders" },
                      { key: "securityAlerts", label: "Password & security notifications" },
                    ].map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center justify-between p-2.5 rounded-lg hover:bg-slate-50 cursor-pointer border border-transparent hover:border-slate-200/80"
                      >
                        <span className="text-slate-700 font-medium">{item.label}</span>
                        <input
                          type="checkbox"
                          checked={(notifPrefs as any)[item.key]}
                          onChange={(e) =>
                            setNotifPrefs({ ...notifPrefs, [item.key]: e.target.checked })
                          }
                          className="rounded border-slate-300 text-slate-900 focus:ring-slate-900 w-4 h-4"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Globe className="w-4 h-4 text-slate-700" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Language &amp; Time Zone
                    </h3>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Display Language
                      </label>
                      <select
                        value={language}
                        onChange={(e) => setLanguage(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                      >
                        {LANGUAGES.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Time Zone</label>
                      <select
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                      >
                        {TIMEZONES.map((tz) => (
                          <option key={tz.value} value={tz.value}>
                            {tz.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-sm disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingProfile ? "Saving Profile..." : "Save Profile Settings"}</span>
                </button>
              </div>
            </form>

            {/* Change Password Section */}
            <form
              onSubmit={handleChangePassword}
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-slate-700" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Change Password
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPasswords((p) => !p)}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1"
                >
                  {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPasswords ? "Hide" : "Show"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Current Password *
                  </label>
                  <input
                    type={showPasswords ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter old password"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">New Password *</label>
                  <input
                    type={showPasswords ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Confirm New Password *
                  </label>
                  <input
                    type={showPasswords ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <p className="text-[11px] text-slate-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Requires current password verification.</span>
                </p>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  {savingPassword ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
