export type UserRole = 'admin' | 'accountant' | 'manager' | 'finance' | 'senior_approver';

export interface IUser {
  _id: string;
  name: string;
  email: string;
  passwordHash?: string;
  role: UserRole;
  department: string;
  avatar?: string;
  twoFactorEnabled?: boolean;
  twoFactorDevice?: string;
  notificationPreferences?: {
    invoiceAlerts: boolean;
    approvalAlerts: boolean;
    overdueReminders: boolean;
    securityAlerts: boolean;
  };
  language?: string;
  timezone?: string;
  createdAt: string;
  updatedAt: string;
}

export type VendorStatus = 'active' | 'inactive' | 'pending_verification';

export interface IVendor {
  _id: string;
  name: string;
  vendorCode: string;
  taxId: string;
  email: string;
  phone: string;
  address: {
    street: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
  };
  paymentTerms: string; // e.g. Net 15, Net 30, Net 60, Due on Receipt
  bankDetails?: {
    bankName: string;
    accountNumber: string;
    routingNumber: string;
  };
  totalSpend: number;
  invoiceCount: number;
  openInvoiceCount?: number;
  outstandingBalance?: number;
  overdueBalance?: number;
  hasRecords?: boolean;
  status: VendorStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ILineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  matchedPoItemId?: string;
}

export type POStatus = 'open' | 'partially_matched' | 'matched' | 'closed';

export interface IPurchaseOrder {
  _id: string;
  poNumber: string;
  vendorId: string;
  vendorName: string;
  orderDate: string;
  expectedDeliveryDate: string;
  items: ILineItem[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  status: POStatus;
  notes?: string;
  matchedInvoiceIds: string[];
  createdAt: string;
  updatedAt: string;
}

export type InvoiceStatus =
  | 'draft'
  | 'extracted'
  | 'validated'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'paid';

export type POMatchStatus = 'exact' | 'under_po' | 'over_po' | 'unmatched';

export interface IPOMatchResult {
  isMatched: boolean;
  poId?: string;
  poNumber?: string;
  poAmount: number;
  invoiceAmount: number;
  difference: number;
  status: POMatchStatus;
  discrepancyReason?: string;
  lineItemMatches?: {
    invoiceItem: string;
    poItem?: string;
    quantityDiff: number;
    priceDiff: number;
    status: 'match' | 'variance' | 'unmatched';
  }[];
}

export interface IValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  checks: {
    missingFields: boolean;
    invalidDates: boolean;
    mathMismatch: boolean;
    taxMismatch: boolean;
    duplicateInvoiceNumber: boolean;
    vendorMismatch: boolean;
  };
}

export interface IApprovalHistory {
  step: number;
  approverRole: UserRole;
  approverId: string;
  approverName: string;
  action: 'approved' | 'rejected' | 'requested_review' | 'voided' | 'paid';
  comments?: string;
  timestamp: string;
}

export interface IInvoice {
  _id: string;
  invoiceNumber: string;
  vendorId?: string;
  vendorName: string;
  vendorTaxId?: string;
  vendorEmail?: string;
  poNumber?: string;
  invoiceDate: string;
  dueDate: string;
  currency: string;
  paymentTerms: string;
  items: ILineItem[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  extractedText?: string;
  status: InvoiceStatus;
  validationResult: IValidationResult;
  poMatchResult: IPOMatchResult;
  requiredApprovalRole?: UserRole;
  approvalHistory: IApprovalHistory[];
  uploadedBy?: {
    id: string;
    name: string;
    email: string;
  };
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IApprovalRule {
  _id: string;
  name: string;
  minAmount: number;
  maxAmount: number; // null or Infinity for unbounded
  requiredRole: UserRole;
  requiresDiscrepancyReview: boolean;
  isActive: boolean;
  priorityOrder: number;
  description?: string;
}

export interface IApproval {
  _id: string;
  invoiceId: string;
  ruleId?: string;
  approverId: string;
  approverName: string;
  approverRole: UserRole;
  status: 'pending' | 'approved' | 'rejected';
  comments?: string;
  decidedAt?: string;
  createdAt: string;
}

export type AuditAction =
  | 'USER_LOGIN'
  | 'USER_CREATE'
  | 'USER_UPDATE'
  | 'USER_DELETE'
  | 'VENDOR_CREATE'
  | 'VENDOR_UPDATE'
  | 'VENDOR_DEACTIVATE'
  | 'VENDOR_DELETE'
  | 'INVOICE_UPLOAD'
  | 'INVOICE_EXTRACT'
  | 'INVOICE_UPDATE'
  | 'INVOICE_DELETE'
  | 'INVOICE_VOIDED'
  | 'INVOICE_VALIDATED'
  | 'PO_MATCH'
  | 'APPROVAL_SUBMITTED'
  | 'APPROVAL_APPROVED'
  | 'APPROVAL_REJECTED'
  | 'RULE_CREATED'
  | 'RULE_UPDATED'
  | 'INVOICE_PAID'
  | 'AI_ASSISTANT_QUERY';

export interface IAuditLog {
  _id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  action: AuditAction;
  entityType: 'Invoice' | 'PurchaseOrder' | 'Vendor' | 'ApprovalRule' | 'User' | 'System';
  entityId?: string;
  details: Record<string, any>;
  ipAddress?: string;
  createdAt: string;
}

export interface IChatMessage {
  _id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  sessionId: string;
  sessionTitle: string;
  question: string;
  answer: string;
  sources: string[];
  snapshotAt: string;
  snapshotSummary?: {
    totalInvoicesCount: number;
    totalPayableAmount: number;
    pendingApprovalCount: number;
    overdueCount: number;
    discrepancyCount: number;
    duplicateCount: number;
  };
  hiddenFromUser?: boolean;
  createdAt: string;
}

export interface IChatSessionSummary {
  sessionId: string;
  title: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  lastMessageAt: string;
  snapshotAt: string;
  messageCount: number;
}

export interface IDashboardStats {
  totalInvoices: number;
  pendingApprovals: number;
  overdueInvoices: number;
  duplicateInvoices: number;
  discrepancyCount: number;
  totalPayableAmount: number;
  paidThisMonth: number;
  averageApprovalTimeHours: number;
  monthlySpending: {
    month: string;
    spending: number;
    invoiceCount: number;
  }[];
  recentInvoices: IInvoice[];
  recentActivities: IAuditLog[];
}
