"use client";

import React, { useState, useEffect } from "react";
import { Topbar } from "@/components/layout/Topbar";
import {
  Users,
  UserPlus,
  Trash2,
  Mail,
  Lock,
  Briefcase,
  Search,
  Filter,
  CheckCircle2,
  Shield,
  FileSpreadsheet,
  BarChart3,
  X,
  UserCheck,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { getRoleDisplayName, getRoleBadgeColor } from "@/lib/utils";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { useToast } from "@/components/ui/Toast";
import { IUser } from "@/types";
import { fetchWithClientCache, invalidateClientCache } from "@/lib/clientCache";

export default function UsersPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [users, setUsers] = useState<IUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals state
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<IUser | null>(null);
  const [addingUser, setAddingUser] = useState(false);
  const [deletingUser, setDeletingUser] = useState(false);

  // Form State
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"accountant" | "finance" | "admin">("accountant");
  const [department, setDepartment] = useState("Accounts Payable");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchUsers = async () => {
    try {
      const data = await fetchWithClientCache("/api/users");
      if (data && data.success) {
        setUsers(data.users);
      }
    } catch (err) {
      console.error("Failed to load users:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const validateUserForm = () => {
    const errors: Record<string, string> = {};
    if (!name.trim() || name.trim().length < 2) {
      errors.name = "Full name is required (min 2 characters).";
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim() || !emailRegex.test(email.trim())) {
      errors.email = "Please enter a valid work email address.";
    }
    if (!password || password.length < 6) {
      errors.password = "Password must be at least 6 characters.";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateUserForm()) {
      toast.error("Validation Error", "Please correct the highlighted fields.");
      return;
    }

    setAddingUser(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
          department: department.trim() || "Accounts Payable",
        }),
      });

      const data = await res.json();
      if (res.ok) {
        toast.success(
          "User Created Successfully!",
          `${name} has been registered as ${getRoleDisplayName(role)}.`
        );
        setIsAddUserModalOpen(false);
        setName("");
        setEmail("");
        setPassword("");
        setRole("accountant");
        setDepartment("Accounts Payable");
        setFormErrors({});
        invalidateClientCache("/api/users");
        fetchUsers();
      } else {
        toast.error("Failed to Create User", data.error || "Please verify credentials.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to create user account.");
    } finally {
      setAddingUser(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    setDeletingUser(true);
    try {
      const res = await fetch(`/api/users/${userToDelete._id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(
          "User Deleted Successfully!",
          `Account for ${userToDelete.name} has been removed.`
        );
        setUserToDelete(null);
        invalidateClientCache("/api/users");
        fetchUsers();
      } else {
        toast.error("Delete Failed", data.error || "Could not delete user account.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to delete user account.");
    } finally {
      setDeletingUser(false);
    }
  };

  // Filtered users
  const filteredUsers = users.filter((u) => {
    const matchesRole = roleFilter === "all" || u.role === roleFilter;
    const matchesSearch =
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.department && u.department.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesRole && matchesSearch;
  });

  const accountantCount = users.filter((u) => u.role === "accountant").length;
  const financeCount = users.filter((u) => u.role === "finance").length;
  const adminCount = users.filter((u) => u.role === "admin").length;

  return (
    <PermissionGuard
      allowedRoles={["admin"]}
      fallbackTitle="Access Denied"
      fallbackMessage="User Management is restricted to Administrators. Switch to an Admin account to manage team roles."
    >
      <div>
        <Topbar
          title="Users"
          subtitle="Add and manage team members and their roles."
        />

        <div className="p-8 max-w-7xl mx-auto space-y-6">
          {/* User Metrics KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Total Users
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{users.length}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Active team members</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Accountants
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{accountantCount}</p>
                <p className="text-[11px] text-blue-600 font-medium mt-0.5">Invoice uploads & POs</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Finance Managers
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{financeCount}</p>
                <p className="text-[11px] text-amber-600 font-medium mt-0.5">Approvals & Reports</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <BarChart3 className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Administrators
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{adminCount}</p>
                <p className="text-[11px] text-purple-600 font-medium mt-0.5">Full platform access</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Shield className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Action & Filter Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              {[
                { id: "all", label: "All Users" },
                { id: "accountant", label: "Accountants" },
                { id: "finance", label: "Finance Managers" },
                { id: "admin", label: "Admins" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setRoleFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    roleFilter === tab.id
                      ? "bg-slate-800 text-white shadow-xs"
                      : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search user name, email, department..."
                  className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-800"
                />
              </div>

              <button
                type="button"
                onClick={() => setIsAddUserModalOpen(true)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors flex-shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add New User</span>
              </button>
            </div>
          </div>

          {/* Users Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Assigned Role</th>
                    <th className="py-3 px-4">Workspace Scope</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        Loading team accounts...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        No users found matching criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isCurrentUser = user?.id === u._id;

                      return (
                        <tr key={u._id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              {u.avatar ? (
                                <img
                                  src={u.avatar}
                                  alt={u.name}
                                  className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-200"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs">
                                  {u.name?.[0] || "U"}
                                </div>
                              )}
                              <div>
                                <span className="font-bold text-slate-900 block">{u.name}</span>
                                {isCurrentUser && (
                                  <span className="text-[10px] text-emerald-600 font-semibold">
                                    (Active Session)
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 font-mono text-slate-600">{u.email}</td>

                          <td className="py-3.5 px-4 text-slate-700 font-medium">
                            {u.department || "Accounting"}
                          </td>

                          <td className="py-3.5 px-4">
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded border capitalize ${getRoleBadgeColor(
                                u.role
                              )}`}
                            >
                              {getRoleDisplayName(u.role)}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                            {u.role === "accountant"
                              ? "Invoice Upload & PO Matching"
                              : u.role === "finance"
                              ? "Invoice Approvals & Reports"
                              : "Full System Governance"}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            {!isCurrentUser && (
                              <button
                                type="button"
                                onClick={() => setUserToDelete(u)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                title="Delete user"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Custom Add User Modal */}
        {isAddUserModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-5 animate-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Add New Team Member</h3>
                    <p className="text-[11px] text-slate-500">
                      Create credentials and assign workspace permissions
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddUserModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateUser} className="space-y-4" noValidate>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. John Doe"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (formErrors.name) setFormErrors({ ...formErrors, name: "" });
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-xs transition-colors ${
                        formErrors.name
                          ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                          : "bg-slate-50 border-slate-200 focus:bg-white focus:ring-2 focus:ring-slate-900"
                      } focus:outline-none`}
                    />
                    {formErrors.name && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{formErrors.name}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Work Email *
                    </label>
                    <input
                      type="email"
                      placeholder="e.g. john@finpilot.ai"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (formErrors.email) setFormErrors({ ...formErrors, email: "" });
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-xs font-mono transition-colors ${
                        formErrors.email
                          ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                          : "bg-slate-50 border-slate-200 focus:bg-white focus:ring-2 focus:ring-slate-900"
                      } focus:outline-none`}
                    />
                    {formErrors.email && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{formErrors.email}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Initial Password *
                    </label>
                    <input
                      type="text"
                      placeholder="Enter password (min 6 characters)"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (formErrors.password) setFormErrors({ ...formErrors, password: "" });
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-xs font-mono transition-colors ${
                        formErrors.password
                          ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                          : "bg-slate-50 border-slate-200 focus:bg-white focus:ring-2 focus:ring-slate-900"
                      } focus:outline-none`}
                    />
                    {formErrors.password && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{formErrors.password}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Department
                    </label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Role Chooser: Accountant vs Finance vs Admin */}
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1.5">
                    Select Workspace Role
                  </label>
                  <p className="text-[11px] text-slate-500 mb-2.5">
                    User login karne par sirf apne role se mutalliq pages dekh sake ga:
                  </p>

                  <div className="space-y-2">
                    {/* Option 1: Accountant */}
                    <label
                      onClick={() => {
                        setRole("accountant");
                        if (!department || department === "Financial Management") {
                          setDepartment("Accounts Payable");
                        }
                      }}
                      className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                        role === "accountant"
                          ? "bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/20"
                          : "bg-white border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="userRole"
                        value="accountant"
                        checked={role === "accountant"}
                        onChange={() => setRole("accountant")}
                        className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            Staff Accountant
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-blue-50 text-blue-700 border-blue-200">
                            Accountant
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                          Invoices upload & extract karna, PO matching verify karna, aur data errors check karna.
                        </p>
                      </div>
                    </label>

                    {/* Option 2: Finance Manager */}
                    <label
                      onClick={() => {
                        setRole("finance");
                        if (!department || department === "Accounts Payable") {
                          setDepartment("Financial Management");
                        }
                      }}
                      className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                        role === "finance"
                          ? "bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/20"
                          : "bg-white border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="userRole"
                        value="finance"
                        checked={role === "finance"}
                        onChange={() => setRole("finance")}
                        className="mt-0.5 text-amber-600 focus:ring-amber-500"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            Finance Manager
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-amber-50 text-amber-700 border-amber-200">
                            Finance
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                          Pending invoices review karna, payments approve ya reject karna, aur financial reports dekhna.
                        </p>
                      </div>
                    </label>

                    {/* Option 3: Admin */}
                    <label
                      onClick={() => {
                        setRole("admin");
                        setDepartment("Administration");
                      }}
                      className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                        role === "admin"
                          ? "bg-purple-50/70 border-purple-500 ring-2 ring-purple-500/20"
                          : "bg-white border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="userRole"
                        value="admin"
                        checked={role === "admin"}
                        onChange={() => setRole("admin")}
                        className="mt-0.5 text-purple-600 focus:ring-purple-500"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            System Administrator
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-purple-50 text-purple-700 border-purple-200">
                            Admin
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                          Full system control, approval rules configure karna, aur team users manage karna.
                        </p>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setIsAddUserModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addingUser}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{addingUser ? "Creating User..." : "Create User Account"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Custom Delete User Confirmation Modal */}
        {userToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200 flex-shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Delete User {userToDelete.name}?
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Are you sure you want to delete <span className="font-semibold text-slate-800">{userToDelete.email}</span> ({getRoleDisplayName(userToDelete.role)})? They will no longer be able to log in.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  disabled={deletingUser}
                  onClick={() => setUserToDelete(null)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingUser}
                  onClick={handleDeleteUser}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deletingUser ? "Deleting..." : "Yes, Delete User"}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PermissionGuard>
  );
}
