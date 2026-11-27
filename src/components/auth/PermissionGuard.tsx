"use client";

import React from "react";
import { useAuth } from "./AuthProvider";
import { UserRole } from "@/types";
import { ShieldAlert, ArrowLeft, LogOut } from "lucide-react";
import Link from "next/link";
import { getRoleDisplayName } from "@/lib/utils";

interface PermissionGuardProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
  fallbackTitle?: string;
  fallbackMessage?: string;
}

export function PermissionGuard({
  allowedRoles,
  children,
  fallbackTitle = "Access Denied (403)",
  fallbackMessage = "Your current account does not have permission to access this module.",
}: PermissionGuardProps) {
  const { role, logout } = useAuth();

  if (allowedRoles.includes(role)) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6 text-center animate-in fade-in zoom-in-95 duration-150">
      <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-lg max-w-md w-full">
        <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">{fallbackTitle}</h2>
        <p className="text-xs text-slate-500 mt-2 mb-6 leading-relaxed">
          {fallbackMessage}
        </p>

        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 mb-6 flex items-center justify-between">
          <span className="font-medium">Signed-In Role:</span>
          <span className="font-semibold text-slate-900 capitalize px-2 py-0.5 bg-white rounded border border-slate-200">
            {getRoleDisplayName(role)}
          </span>
        </div>

        <div className="space-y-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to My Dashboard</span>
          </Link>
          <button
            onClick={() => logout()}
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Log In as Different User</span>
          </button>
        </div>
      </div>
    </div>
  );
}
