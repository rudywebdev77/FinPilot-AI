"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Topbar } from "@/components/layout/Topbar";
import {
  FilePlus2,
  Plus,
  Trash2,
  ArrowLeft,
  Building2,
  Receipt,
  CheckCircle2,
  AlertCircle,
  Send,
  ShieldCheck,
} from "lucide-react";
import { ILineItem, IVendor, IPurchaseOrder } from "@/types";
import { formatCurrency } from "@/lib/utils";
import { useToast } from "@/components/ui/Toast";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { fetchWithClientCache, invalidateClientCache } from "@/lib/clientCache";

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(baseIso || new Date().toISOString().split("T")[0]);
  if (isNaN(d.getTime())) return new Date().toISOString().split("T")[0];
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

function termsToDays(terms: string): number {
  if (terms === "Due on Receipt") return 0;
  if (terms === "Net 15") return 15;
  if (terms === "Net 45") return 45;
  if (terms === "Net 60") return 60;
  return 30;
}

export default function CreateInvoicePage() {
  const router = useRouter();
  const { toast } = useToast();

  const todayIso = new Date().toISOString().split("T")[0];
  const [vendors, setVendors] = useState<IVendor[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<IPurchaseOrder[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [selectedVendorId, setSelectedVendorId] = useState<string>("custom");
  const [vendorName, setVendorName] = useState("");
  const [vendorTaxId, setVendorTaxId] = useState("");
  const [vendorEmail, setVendorEmail] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState(
    () => `INV-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [poNumber, setPoNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(todayIso);
  const [paymentTerms, setPaymentTerms] = useState("Net 30");
  const [dueDate, setDueDate] = useState(() => addDaysIso(todayIso, 30));
  const [currency, setCurrency] = useState("USD");
  const [items, setItems] = useState<ILineItem[]>([
    { description: "", quantity: 1, unitPrice: 0, amount: 0 },
  ]);
  const [taxAmount, setTaxAmount] = useState<number>(0);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    Promise.all([
      fetchWithClientCache<{ success: boolean; vendors: IVendor[] }>("/api/vendors"),
      fetchWithClientCache<{ success: boolean; purchaseOrders: IPurchaseOrder[] }>(
        "/api/purchase-orders"
      ),
    ])
      .then(([vData, poData]) => {
        if (vData?.success && Array.isArray(vData.vendors)) {
          setVendors(vData.vendors.filter((v) => (v.status || "active") === "active"));
        }
        if (poData?.success && Array.isArray(poData.purchaseOrders)) {
          setPurchaseOrders(poData.purchaseOrders);
        }
      })
      .catch(() => {});
  }, []);

  const handleVendorSelect = (vendorId: string) => {
    setSelectedVendorId(vendorId);
    if (vendorId === "custom") {
      return;
    }
    const found = vendors.find((v) => v._id === vendorId);
    if (found) {
      setVendorName(found.name);
      setVendorTaxId(found.taxId || "");
      setVendorEmail(found.email || "");
      const terms = found.paymentTerms || "Net 30";
      setPaymentTerms(terms);
      setDueDate(addDaysIso(invoiceDate, termsToDays(terms)));
      if (formErrors.vendorName) {
        setFormErrors((prev) => ({ ...prev, vendorName: "" }));
      }
    }
  };

  const handleTermsChange = (newTerms: string) => {
    setPaymentTerms(newTerms);
    setDueDate(addDaysIso(invoiceDate, termsToDays(newTerms)));
  };

  const handleInvoiceDateChange = (newDate: string) => {
    setInvoiceDate(newDate);
    if (newDate) {
      setDueDate(addDaysIso(newDate, termsToDays(paymentTerms)));
    }
  };

  const updateLineItem = (index: number, field: keyof ILineItem, value: string | number) => {
    setItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const updated = { ...item, [field]: value };
        if (field === "quantity" || field === "unitPrice") {
          const qty = field === "quantity" ? Number(value) : Number(item.quantity);
          const price = field === "unitPrice" ? Number(value) : Number(item.unitPrice);
          updated.amount = Number((qty * price).toFixed(2));
        }
        return updated;
      })
    );
  };

  const addLineItem = () => {
    setItems((prev) => [...prev, { description: "", quantity: 1, unitPrice: 0, amount: 0 }]);
  };

  const removeLineItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const subtotal = Number(
    items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0).toFixed(2)
  );
  const totalAmount = Number((subtotal + Number(taxAmount || 0)).toFixed(2));
  const requiredRoleLabel = totalAmount > 5000 ? "System Admin" : "Finance Manager";

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!vendorName.trim()) errors.vendorName = "Vendor name is required.";
    if (!invoiceNumber.trim()) errors.invoiceNumber = "Invoice number is required.";
    if (!invoiceDate) errors.invoiceDate = "Issue date is required.";
    if (!dueDate) errors.dueDate = "Due date is required.";
    if (invoiceDate && dueDate && new Date(dueDate) < new Date(invoiceDate)) {
      errors.dueDate = "Due date cannot be earlier than issue date.";
    }
    if (
      items.length === 0 ||
      items.some((it) => !it.description.trim() || Number(it.quantity) <= 0 || Number(it.unitPrice) < 0)
    ) {
      errors.items = "Each line item needs a description, quantity > 0, and valid unit price.";
    }
    if (totalAmount <= 0) {
      errors.totalAmount = "Total amount must be greater than $0.00.";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error("Validation Error", "Please fix the highlighted fields before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceNumber: invoiceNumber.trim(),
          vendorName: vendorName.trim(),
          vendorTaxId: vendorTaxId.trim() || undefined,
          vendorEmail: vendorEmail.trim() || undefined,
          poNumber: poNumber.trim() || undefined,
          invoiceDate,
          dueDate,
          currency,
          paymentTerms,
          items,
          subtotal,
          taxAmount: Number(taxAmount || 0),
          totalAmount,
          fileName: `${invoiceNumber.trim()}.pdf`,
          fileType: "manual_entry",
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        invalidateClientCache("/api/invoices");
        invalidateClientCache("/api/vendors");
        toast.success(
          "Invoice Created",
          `Invoice #${data.invoice.invoiceNumber} submitted for ${requiredRoleLabel} approval.`
        );
        router.push(`/invoices/${data.invoice._id}`);
      } else {
        toast.error("Creation Failed", data.error || "Could not create invoice.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to create invoice.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PermissionGuard
      allowedRoles={["accountant", "admin"]}
      fallbackTitle="Create Invoice Restricted"
      fallbackMessage="Creating invoices is restricted to Staff Accountants and System Admins."
    >
      <div>
        <Topbar
          title="Create Invoice"
          subtitle="Create a vendor invoice manually with line items, tax, and PO matching."
        />

        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <Link
              href="/invoices"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Invoices</span>
            </Link>
            <Link
              href="/invoices/upload"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              Or upload a PDF / Image instead →
            </Link>
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Invoice Form */}
            <div className="lg:col-span-8 space-y-6">
              {/* Vendor & Metadata Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <Building2 className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Vendor &amp; Invoice Details
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Select Active Vendor
                    </label>
                    <select
                      value={selectedVendorId}
                      onChange={(e) => handleVendorSelect(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    >
                      <option value="custom">-- Enter Vendor Manually --</option>
                      {vendors.map((v) => (
                        <option key={v._id} value={v._id}>
                          {v.name} ({v.vendorCode})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Vendor Name *
                    </label>
                    <input
                      type="text"
                      value={vendorName}
                      onChange={(e) => {
                        setVendorName(e.target.value);
                        if (formErrors.vendorName) setFormErrors({ ...formErrors, vendorName: "" });
                      }}
                      placeholder="e.g. TechLogix Infrastructure"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 ${
                        formErrors.vendorName ? "border-rose-400 bg-rose-50/40" : "border-slate-200"
                      }`}
                    />
                    {formErrors.vendorName && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        <span>{formErrors.vendorName}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Invoice Number *
                    </label>
                    <input
                      type="text"
                      value={invoiceNumber}
                      onChange={(e) => {
                        setInvoiceNumber(e.target.value);
                        if (formErrors.invoiceNumber)
                          setFormErrors({ ...formErrors, invoiceNumber: "" });
                      }}
                      placeholder="e.g. INV-9042"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 ${
                        formErrors.invoiceNumber ? "border-rose-400 bg-rose-50/40" : "border-slate-200"
                      }`}
                    />
                    {formErrors.invoiceNumber && (
                      <p className="text-[11px] text-rose-600 mt-1">{formErrors.invoiceNumber}</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      PO Reference (Optional)
                    </label>
                    <select
                      value={poNumber}
                      onChange={(e) => setPoNumber(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    >
                      <option value="">None (No Purchase Order)</option>
                      {purchaseOrders.map((po) => (
                        <option key={po._id} value={po.poNumber}>
                          {po.poNumber} — {po.vendorName} ({formatCurrency(po.totalAmount)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Vendor Tax ID / EIN
                    </label>
                    <input
                      type="text"
                      value={vendorTaxId}
                      onChange={(e) => setVendorTaxId(e.target.value)}
                      placeholder="e.g. 94-2849102"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Vendor Billing Email
                    </label>
                    <input
                      type="email"
                      value={vendorEmail}
                      onChange={(e) => setVendorEmail(e.target.value)}
                      placeholder="billing@vendor.com"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Issue Date *</label>
                    <input
                      type="date"
                      value={invoiceDate}
                      onChange={(e) => handleInvoiceDateChange(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Due Date *</label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 ${
                        formErrors.dueDate ? "border-rose-400 bg-rose-50/40" : "border-slate-200"
                      }`}
                    />
                    {formErrors.dueDate && (
                      <p className="text-[11px] text-rose-600 mt-1">{formErrors.dueDate}</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Payment Terms
                    </label>
                    <select
                      value={paymentTerms}
                      onChange={(e) => handleTermsChange(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    >
                      <option value="Due on Receipt">Due on Receipt</option>
                      <option value="Net 15">Net 15</option>
                      <option value="Net 30">Net 30</option>
                      <option value="Net 45">Net 45</option>
                      <option value="Net 60">Net 60</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Currency</label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                      <option value="PKR">PKR</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Line Items Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Line Items
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={addLineItem}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                {formErrors.items && (
                  <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {formErrors.items}
                  </p>
                )}

                <div className="space-y-3">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-end p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                    >
                      <div className="col-span-12 sm:col-span-5">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Description
                        </label>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) => updateLineItem(idx, "description", e.target.value)}
                          placeholder="Service or product description"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Qty
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={item.quantity}
                          onChange={(e) =>
                            updateLineItem(idx, "quantity", parseFloat(e.target.value) || 0)
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Unit Price
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unitPrice}
                          onChange={(e) =>
                            updateLineItem(idx, "unitPrice", parseFloat(e.target.value) || 0)
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
                        />
                      </div>
                      <div className="col-span-3 sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Amount
                        </label>
                          <div className="px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-lg font-bold text-slate-900 text-right">
                            {formatCurrency(item.amount || 0, currency)}
                          </div>
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeLineItem(idx)}
                          disabled={items.length <= 1}
                          className="p-1.5 text-slate-400 hover:text-rose-600 disabled:opacity-30"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="w-full sm:w-48 text-xs">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tax Amount ({currency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={taxAmount}
                      onChange={(e) => setTaxAmount(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900"
                    />
                  </div>
                  <div className="text-right space-y-1 text-xs">
                    <p className="text-slate-500">
                      Subtotal:{" "}
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(subtotal, currency)}
                      </span>
                    </p>
                    <p className="text-slate-500">
                      Tax:{" "}
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(taxAmount || 0, currency)}
                      </span>
                    </p>
                    <p className="text-base font-extrabold text-slate-900">
                      Total: {formatCurrency(totalAmount, currency)}
                    </p>
                  </div>
                </div>
                {formErrors.totalAmount && (
                  <p className="text-xs text-rose-600">{formErrors.totalAmount}</p>
                )}
              </div>
            </div>

            {/* Right Column: Live Summary & Submit */}
            <div className="lg:col-span-4 space-y-5">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <FilePlus2 className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Submission Summary
                  </h4>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Invoice #</span>
                    <span className="font-mono font-bold text-slate-900">
                      {invoiceNumber || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Vendor</span>
                    <span className="font-semibold text-slate-900 truncate max-w-[180px]">
                      {vendorName || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">PO Reference</span>
                    <span className="font-semibold text-indigo-600">{poNumber || "None"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Amount</span>
                    <span className="font-extrabold text-emerald-700">
                      {formatCurrency(totalAmount, currency)}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 flex-shrink-0 mt-0.5" />
                  <span>
                    Invoices over <strong>$5,000</strong> route to <strong>System Admin</strong>;
                    invoices up to <strong>$5,000</strong> route to{" "}
                    <strong>Finance Manager</strong>. Current approver:{" "}
                    <strong>{requiredRoleLabel}</strong>.
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50"
                >
                  {submitting ? (
                    <span>Creating Invoice...</span>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Create &amp; Submit Invoice</span>
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Automatic math &amp; 2-way PO validation enabled</span>
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>
    </PermissionGuard>
  );
}
