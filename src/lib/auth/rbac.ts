import { NextRequest } from "next/server";
import { verifyToken, JWTPayload } from "./jwt";
import { UserRole } from "@/types";

export interface AuthContext {
  user: JWTPayload | null;
  isAuthenticated: boolean;
}

export function getAuthUser(req: NextRequest): JWTPayload | null {
  // Check authorization header
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7);
    const decoded = verifyToken(token);
    if (decoded) return decoded;
  }

  // Check cookies
  const tokenCookie = req.cookies.get("finpilot_token");
  if (tokenCookie && tokenCookie.value) {
    const decoded = verifyToken(tokenCookie.value);
    if (decoded) return decoded;
  }

  return null;
}

// Role hierarchy / capability mapping
export const ROLE_PERMISSIONS: Record<UserRole, {
  canUploadInvoices: boolean;
  canEditInvoices: boolean;
  canCreateVendors: boolean;
  canCreatePOs: boolean;
  canApproveUnder1k: boolean;
  canApprove1kTo5k: boolean;
  canApproveAbove5k: boolean;
  canApproveDiscrepancies: boolean;
  canManageApprovalRules: boolean;
  canManageUsers: boolean;
  canViewReports: boolean;
}> = {
  admin: {
    canUploadInvoices: true,
    canEditInvoices: true,
    canCreateVendors: true,
    canCreatePOs: true,
    canApproveUnder1k: true,
    canApprove1kTo5k: true,
    canApproveAbove5k: true,
    canApproveDiscrepancies: true,
    canManageApprovalRules: true,
    canManageUsers: true,
    canViewReports: true,
  },
  accountant: {
    canUploadInvoices: true,
    canEditInvoices: true,
    canCreateVendors: false,
    canCreatePOs: true,
    canApproveUnder1k: false,
    canApprove1kTo5k: false,
    canApproveAbove5k: false,
    canApproveDiscrepancies: false,
    canManageApprovalRules: false,
    canManageUsers: false,
    canViewReports: true,
  },
  finance: {
    canUploadInvoices: true,
    canEditInvoices: true,
    canCreateVendors: true,
    canCreatePOs: true,
    canApproveUnder1k: true,
    canApprove1kTo5k: true,
    canApproveAbove5k: true,
    canApproveDiscrepancies: true,
    canManageApprovalRules: true,
    canManageUsers: false,
    canViewReports: true,
  },
};

export function canUserApproveInvoice(
  role: UserRole,
  amount: number,
  hasDiscrepancy: boolean
): { canApprove: boolean; reason?: string } {
  if (role === "admin" || role === "finance") {
    return { canApprove: true };
  }

  return {
    canApprove: false,
    reason: "Accountants can only upload and extract invoices. Finance Manager or System Admin authorization is required.",
  };
}
