"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Receipt,
  UploadCloud,
  Building2,
  FileSpreadsheet,
  CheckCircle2,
  Bot,
  BarChart3,
  Settings,
  LogOut,
  Sparkles,
  Users,
  History,
  UserCircle,
  X,
  FilePlus2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useSidebar } from "@/components/layout/SidebarContext";
import { getRoleDisplayName } from "@/lib/utils";
import { UserRole } from "@/types";

interface NavItem {
  name: string;
  href: string;
  icon: any;
  highlight?: boolean;
  badge?: string;
  ai?: boolean;
  roles?: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, roles: ["accountant", "finance", "admin"] },
  { name: "Approvals", href: "/approvals", icon: CheckCircle2, badge: "Pending", roles: ["finance", "admin"] },
  { name: "Invoices", href: "/invoices", icon: Receipt, roles: ["accountant", "finance", "admin"] },
  { name: "Upload Invoice", href: "/invoices/upload", icon: UploadCloud, roles: ["accountant", "admin"] },
  { name: "Create Invoice", href: "/invoices/create", icon: FilePlus2, roles: ["accountant", "admin"] },
  { name: "Purchase Orders", href: "/purchase-orders", icon: FileSpreadsheet, roles: ["accountant", "finance", "admin"] },
  { name: "Vendors", href: "/vendors", icon: Building2, roles: ["accountant", "finance", "admin"] },
  { name: "Reports", href: "/reports", icon: BarChart3, roles: ["finance", "admin"] },
  { name: "AI Assistant", href: "/assistant", icon: Bot, ai: true, roles: ["accountant", "finance", "admin"] },
  { name: "History", href: "/history", icon: History, roles: ["accountant", "finance", "admin"] },
  { name: "My Profile", href: "/profile", icon: UserCircle, roles: ["accountant", "finance"] },
  { name: "Users", href: "/users", icon: Users, roles: ["admin"] },
  { name: "Settings", href: "/settings", icon: Settings, roles: ["admin"] },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, role, logout } = useAuth();
  const { isOpen, close } = useSidebar();
  const [navigatingHref, setNavigatingHref] = useState<string | null>(null);

  useEffect(() => {
    setNavigatingHref(null);
    close();
  }, [pathname]);

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (!item.roles) return true;
    return item.roles.includes(role);
  });

  // Preload all workspace pages in background on initial render for instant zero-delay switching
  useEffect(() => {
    visibleNavItems.forEach((item) => {
      try {
        router.prefetch(item.href);
      } catch {}
    });
  }, [visibleNavItems, router]);

  return (
    <>
      {/* Instant Top Navigation Progress Bar */}
      {navigatingHref && (
        <div className="fixed top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-500 z-50 animate-pulse pointer-events-none" />
      )}
      {/* Mobile / Tablet Backdrop */}
      {isOpen && (
        <div
          onClick={close}
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={`w-64 bg-navy-900 border-r border-slate-800 flex flex-col h-screen select-none fixed left-0 top-0 z-50 transform transition-transform duration-200 ease-in-out ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-6 border-b border-slate-800/80 gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 via-indigo-500 to-blue-500 flex items-center justify-center shadow-lg shadow-emerald-500/20 flex-shrink-0">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-extrabold tracking-tight leading-none">
                <span className="text-white">Fin</span>
                <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-indigo-400 bg-clip-text text-transparent">
                  Pilot
                </span>
              </span>
              <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md bg-gradient-to-r from-emerald-500/20 to-indigo-500/20 text-emerald-300 border border-emerald-400/30 shadow-xs">
                AI
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
          <div className="px-3 mb-2 flex items-center justify-between">
            <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              Workspace
            </p>
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              {getRoleDisplayName(role)}
            </span>
          </div>

          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isCurrent =
              pathname === item.href ||
              (item.href !== "/dashboard" &&
                pathname.startsWith(`${item.href}/`) &&
                !visibleNavItems.some(
                  (other) =>
                    other.href !== item.href &&
                    other.href.startsWith(`${item.href}/`) &&
                    (pathname === other.href || pathname.startsWith(`${other.href}/`))
                ));
            const isActive = navigatingHref === item.href || (navigatingHref === null && isCurrent);

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={() => {
                  if (pathname !== item.href) {
                    setNavigatingHref(item.href);
                  }
                  close();
                }}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all duration-150 group ${
                  isActive
                    ? "bg-slate-800 text-white font-semibold shadow-inner"
                    : item.highlight
                    ? "text-emerald-400 hover:bg-emerald-950/40 hover:text-emerald-300 hover:translate-x-0.5"
                    : "text-slate-300 hover:bg-slate-800/60 hover:text-white hover:translate-x-0.5"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive
                        ? "text-emerald-400"
                        : item.highlight
                        ? "text-emerald-400 group-hover:text-emerald-300"
                        : "text-slate-400 group-hover:text-slate-200"
                    }`}
                  />
                  <span>{item.name}</span>
                </div>

                {item.highlight && !isActive && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    NEW
                  </span>
                )}

                {item.ai && !isActive && (
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    COPILOT
                  </span>
                )}
              </Link>
            );
          })}
        </div>

      {/* User & Logout Footer */}
      <div className="p-3 border-t border-slate-800 bg-navy-950/50">
        <div className="flex items-center justify-between px-2 py-2 rounded-lg hover:bg-slate-800/40 transition-colors">
          <div className="flex items-center gap-2.5 min-w-0">
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-700"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center text-xs font-semibold">
                {user?.name?.[0] || "U"}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user?.name || "User"}</p>
              <p className="text-[10px] text-slate-400 truncate">{getRoleDisplayName(role)}</p>
            </div>
          </div>

          <button
            onClick={() => logout()}
            title="Log Out"
            className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
    </>
  );
}
