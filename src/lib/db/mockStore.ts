import {
  IUser,
  IVendor,
  IPurchaseOrder,
  IInvoice,
  IApprovalRule,
  IApproval,
  IAuditLog,
  IChatMessage,
} from "@/types";
import {
  DEMO_USERS,
  DEMO_VENDORS,
  DEMO_PURCHASE_ORDERS,
  DEMO_INVOICES,
  DEMO_APPROVAL_RULES,
  DEMO_AUDIT_LOGS,
} from "@/lib/seed/demoData";

// Global in-memory storage holding full database state
class MockDatabase {
  users: IUser[] = [];
  vendors: IVendor[] = [];
  purchaseOrders: IPurchaseOrder[] = [];
  invoices: IInvoice[] = [];
  approvalRules: IApprovalRule[] = [];
  chatMessages: IChatMessage[] = [];
  approvals: IApproval[] = [];
  auditLogs: IAuditLog[] = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.users = JSON.parse(JSON.stringify(DEMO_USERS));
    this.vendors = JSON.parse(JSON.stringify(DEMO_VENDORS));
    this.purchaseOrders = JSON.parse(JSON.stringify(DEMO_PURCHASE_ORDERS));
    this.invoices = JSON.parse(JSON.stringify(DEMO_INVOICES));
    this.approvalRules = JSON.parse(JSON.stringify(DEMO_APPROVAL_RULES));
    this.approvals = [];
    this.auditLogs = JSON.parse(JSON.stringify(DEMO_AUDIT_LOGS));
  }

  // User methods
  getUsers(): IUser[] {
    return [...this.users];
  }

  findUserByEmail(email: string): IUser | undefined {
    return this.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  }

  findUserById(id: string): IUser | undefined {
    return this.users.find((u) => u._id === id);
  }

  createUser(userData: Partial<IUser>): IUser {
    const newUser: IUser = {
      _id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: userData.name || "New User",
      email: userData.email?.toLowerCase().trim() || "user@finpilot.ai",
      passwordHash: userData.passwordHash || "$2a$10$w8.9iHek4448/7gH/D62G.f4P9B2a7e78gS7Q692w8JvD2WvQ2y6a",
      role: userData.role || "accountant",
      department: userData.department || (userData.role === "finance" ? "Finance" : "Accounts Payable"),
      avatar: userData.avatar || (userData.role === "finance"
        ? "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=128&auto=format&fit=crop&q=80"
        : userData.role === "admin"
        ? "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=128&auto=format&fit=crop&q=80"
        : "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=128&auto=format&fit=crop&q=80"),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.users.push(newUser);
    return newUser;
  }

  deleteUser(id: string): boolean {
    const initialLen = this.users.length;
    this.users = this.users.filter((u) => u._id !== id);
    return this.users.length < initialLen;
  }

  updateUser(
    id: string,
    updates: Partial<Pick<IUser, "name" | "email" | "department" | "avatar" | "role">>
  ): IUser | undefined {
    const target = this.users.find((u) => u._id === id);
    if (!target) return undefined;
    if (updates.name !== undefined) target.name = updates.name.trim();
    if (updates.email !== undefined) target.email = updates.email.toLowerCase().trim();
    if (updates.department !== undefined) target.department = updates.department.trim();
    if (updates.avatar !== undefined) target.avatar = updates.avatar;
    if (updates.role !== undefined) target.role = updates.role;
    target.updatedAt = new Date().toISOString();
    return target;
  }

  // Invoice methods
  getInvoices(filter?: { status?: string; vendorName?: string }): IInvoice[] {
    let result = [...this.invoices];
    if (filter?.status) {
      result = result.filter((inv) => inv.status === filter.status);
    }
    if (filter?.vendorName) {
      result = result.filter((inv) =>
        inv.vendorName.toLowerCase().includes(filter.vendorName!.toLowerCase())
      );
    }
    return result.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  getInvoiceById(id: string): IInvoice | undefined {
    return this.invoices.find((i) => i._id === id);
  }

  createInvoice(invoiceData: Partial<IInvoice>): IInvoice {
    const newInvoice: IInvoice = {
      _id: `inv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      invoiceNumber: invoiceData.invoiceNumber || `INV-${Date.now().toString().slice(-4)}`,
      vendorName: invoiceData.vendorName || "Unknown Vendor",
      vendorId: invoiceData.vendorId,
      vendorTaxId: invoiceData.vendorTaxId,
      vendorEmail: invoiceData.vendorEmail,
      poNumber: invoiceData.poNumber,
      invoiceDate: invoiceData.invoiceDate || new Date().toISOString(),
      dueDate: invoiceData.dueDate || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
      currency: invoiceData.currency || "USD",
      paymentTerms: invoiceData.paymentTerms || "Net 30",
      items: invoiceData.items || [],
      subtotal: invoiceData.subtotal || 0,
      taxAmount: invoiceData.taxAmount || 0,
      totalAmount: invoiceData.totalAmount || 0,
      fileName: invoiceData.fileName,
      fileType: invoiceData.fileType,
      fileUrl: invoiceData.fileUrl,
      extractedText: invoiceData.extractedText,
      status: invoiceData.status || "draft",
      validationResult: invoiceData.validationResult || {
        isValid: true,
        errors: [],
        warnings: [],
        checks: {
          missingFields: false,
          invalidDates: false,
          mathMismatch: false,
          taxMismatch: false,
          duplicateInvoiceNumber: false,
          vendorMismatch: false,
        },
      },
      poMatchResult: invoiceData.poMatchResult || {
        isMatched: false,
        poAmount: 0,
        invoiceAmount: invoiceData.totalAmount || 0,
        difference: invoiceData.totalAmount || 0,
        status: "unmatched",
      },
      requiredApprovalRole: invoiceData.requiredApprovalRole || "manager",
      approvalHistory: invoiceData.approvalHistory || [],
      uploadedBy: invoiceData.uploadedBy,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.invoices.unshift(newInvoice);
    return newInvoice;
  }

  updateInvoice(id: string, updates: Partial<IInvoice>): IInvoice | null {
    const idx = this.invoices.findIndex((i) => i._id === id);
    if (idx === -1) return null;
    this.invoices[idx] = {
      ...this.invoices[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    return this.invoices[idx];
  }

  deleteInvoice(id: string): boolean {
    const initialLen = this.invoices.length;
    this.invoices = this.invoices.filter((i) => i._id !== id);
    return this.invoices.length < initialLen;
  }

  // Vendors
  getVendors(): IVendor[] {
    return [...this.vendors].sort((a, b) => b.totalSpend - a.totalSpend);
  }

  getVendorById(id: string): IVendor | undefined {
    return this.vendors.find((v) => v._id === id);
  }

  createVendor(data: Partial<IVendor>): IVendor {
    const newVendor: IVendor = {
      _id: `ven_${Date.now()}`,
      name: data.name || "New Vendor",
      vendorCode: data.vendorCode || `VEN-${Math.floor(100 + Math.random() * 900)}`,
      taxId: data.taxId || "00-0000000",
      email: data.email || "",
      phone: data.phone || "",
      address: data.address || {
        street: "",
        city: "",
        state: "",
        zipCode: "",
        country: "USA",
      },
      paymentTerms: data.paymentTerms || "Net 30",
      totalSpend: 0,
      invoiceCount: 0,
      status: data.status || "active",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.vendors.push(newVendor);
    return newVendor;
  }

  updateVendor(id: string, updates: Partial<IVendor>): IVendor | undefined {
    const index = this.vendors.findIndex((v) => v._id === id);
    if (index === -1) return undefined;
    this.vendors[index] = {
      ...this.vendors[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    return this.vendors[index];
  }

  deleteVendor(id: string): boolean {
    const index = this.vendors.findIndex((v) => v._id === id);
    if (index === -1) return false;
    this.vendors.splice(index, 1);
    return true;
  }

  // Purchase Orders
  getPurchaseOrders(): IPurchaseOrder[] {
    return [...this.purchaseOrders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  getPurchaseOrderById(id: string): IPurchaseOrder | undefined {
    return this.purchaseOrders.find((p) => p._id === id);
  }

  getPurchaseOrderByNumber(poNumber: string): IPurchaseOrder | undefined {
    return this.purchaseOrders.find(
      (p) => p.poNumber.toLowerCase() === poNumber.toLowerCase().trim()
    );
  }

  createPurchaseOrder(data: Partial<IPurchaseOrder>): IPurchaseOrder {
    const newPO: IPurchaseOrder = {
      _id: `po_${Date.now()}`,
      poNumber: data.poNumber || `PO-2024-${Math.floor(100 + Math.random() * 900)}`,
      vendorId: data.vendorId || "",
      vendorName: data.vendorName || "Vendor",
      orderDate: data.orderDate || new Date().toISOString(),
      expectedDeliveryDate: data.expectedDeliveryDate || new Date().toISOString(),
      items: data.items || [],
      subtotal: data.subtotal || 0,
      taxAmount: data.taxAmount || 0,
      totalAmount: data.totalAmount || 0,
      status: data.status || "open",
      notes: data.notes,
      matchedInvoiceIds: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.purchaseOrders.unshift(newPO);
    return newPO;
  }

  // Approval rules
  getApprovalRules(): IApprovalRule[] {
    return [...this.approvalRules].sort((a, b) => a.priorityOrder - b.priorityOrder);
  }

  // Audit Logs
  getAuditLogs(limit: number = 50): IAuditLog[] {
    return [...this.auditLogs]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  }

  addAuditLog(log: Omit<IAuditLog, "_id" | "createdAt">): IAuditLog {
    const newLog: IAuditLog = {
      _id: `aud_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      ...log,
      createdAt: new Date().toISOString(),
    };
    this.auditLogs.unshift(newLog);
    return newLog;
  }

  // AI Chat Messages
  getChatMessages(filter?: { userId?: string; sessionId?: string; includeHidden?: boolean }): IChatMessage[] {
    return this.chatMessages
      .filter((m) => {
        if (!filter?.includeHidden && m.hiddenFromUser) return false;
        if (filter?.userId && m.userId !== filter.userId) return false;
        if (filter?.sessionId && m.sessionId !== filter.sessionId) return false;
        return true;
      })
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  addChatMessage(msg: Omit<IChatMessage, "_id" | "createdAt">): IChatMessage {
    const newMsg: IChatMessage = {
      _id: `chatmsg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      ...msg,
      createdAt: new Date().toISOString(),
    };
    this.chatMessages.push(newMsg);
    return newMsg;
  }
}

// Global singleton instance
declare global {
  // eslint-disable-next-line no-var
  var mockDb: MockDatabase | undefined;
}

export const mockStore = global.mockDb || new MockDatabase();
if (!global.mockDb) {
  global.mockDb = mockStore;
}
