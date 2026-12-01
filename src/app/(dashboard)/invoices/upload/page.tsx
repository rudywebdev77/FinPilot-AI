"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Topbar } from "@/components/layout/Topbar";
import {
  UploadCloud,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Plus,
  Trash2,
  HelpCircle,
  Eye,
  FileCheck,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { ILineItem } from "@/types";
import { useToast } from "@/components/ui/Toast";

export default function UploadInvoicePage() {
  const router = useRouter();
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [extractedData, setExtractedData] = useState<any>(null);
  const [validationResult, setValidationResult] = useState<any>(null);
  const [poMatchResult, setPoMatchResult] = useState<any>(null);
  const [requiredRole, setRequiredRole] = useState<string>("manager");
  const [rawText, setRawText] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"preview" | "raw">("preview");

  // Form state
  const [vendorName, setVendorName] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [poNumber, setPoNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("Net 30");
  const [items, setItems] = useState<ILineItem[]>([]);
  const [taxAmount, setTaxAmount] = useState<number>(0);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Recalculate totals
  const subtotal = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const totalAmount = subtotal + Number(taxAmount || 0);

  const handleRunExtraction = async (templateType?: string, chosenFile?: File) => {
    setExtracting(true);
    try {
      const formData = new FormData();
      if (chosenFile) {
        formData.append("file", chosenFile);
      } else if (file) {
        formData.append("file", file);
      }
      if (templateType) {
        formData.append("templateType", templateType);
      }

      const res = await fetch("/api/invoices/extract", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (data.success) {
        const ext = data.extractedData;
        setExtractedData(ext);
        setValidationResult(data.validationResult);
        setPoMatchResult(data.poMatchResult);
        setRequiredRole(data.requiredRole);
        setRawText(data.extractedText || "");

        // Populate editable form fields
        setVendorName(ext.vendorName || "");
        setInvoiceNumber(ext.invoiceNumber || "");
        setPoNumber(ext.poNumber || "");
        setInvoiceDate(ext.invoiceDate ? ext.invoiceDate.split("T")[0] : "");
        setDueDate(ext.dueDate ? ext.dueDate.split("T")[0] : "");
        setPaymentTerms(ext.paymentTerms || "Net 30");
        setItems(ext.items || []);
        setTaxAmount(ext.taxAmount || 0);

        toast.info(
          "AI Extraction Complete",
          `Extracted details for ${ext.vendorName || "vendor"}. Please review the editable form.`
        );
      } else {
        toast.error("Extraction Failed", data.error || "Unable to extract invoice fields.");
      }
    } catch (err: any) {
      console.error("Extraction error:", err);
      toast.error("Extraction Error", err.message || "Failed to process document.");
    } finally {
      setExtracting(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      setFile(selected);
      handleRunExtraction(undefined, selected);
    }
  };

  const updateLineItem = (index: number, field: keyof ILineItem, value: any) => {
    const updated = [...items];
    const item = { ...updated[index], [field]: value };
    if (field === "quantity" || field === "unitPrice") {
      const qty = field === "quantity" ? Number(value) : item.quantity;
      const price = field === "unitPrice" ? Number(value) : item.unitPrice;
      item.amount = Number((qty * price).toFixed(2));
    }
    updated[index] = item;
    setItems(updated);
  };

  const addLineItem = () => {
    setItems([
      ...items,
      { description: "New Item / Service", quantity: 1, unitPrice: 100, amount: 100 },
    ]);
  };

  const removeLineItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const validateInvoiceForm = () => {
    const errors: Record<string, string> = {};
    if (!vendorName.trim() || vendorName.trim().length < 2) {
      errors.vendorName = "Vendor Name is required (min 2 characters).";
    }
    if (!invoiceNumber.trim() || invoiceNumber.trim().length < 2) {
      errors.invoiceNumber = "Invoice Number is required.";
    }
    if (!invoiceDate) {
      errors.invoiceDate = "Invoice issuance date is required.";
    }
    if (!dueDate) {
      errors.dueDate = "Payment due date is required.";
    } else if (invoiceDate && new Date(dueDate) < new Date(invoiceDate)) {
      errors.dueDate = "Due date cannot be earlier than invoice date.";
    }
    if (!items || items.length === 0) {
      errors.items = "At least one line item is required.";
    } else {
      const hasInvalidItem = items.some(
        (it) => !it.description?.trim() || it.quantity <= 0 || it.unitPrice <= 0
      );
      if (hasInvalidItem) {
        errors.items = "All line items must have a description, quantity > 0, and price > 0.";
      }
    }
    if (totalAmount <= 0) {
      errors.totalAmount = "Invoice total amount must be greater than $0.";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmitInvoice = async () => {
    if (!validateInvoiceForm()) {
      toast.error("Validation Error", "Please review and fix the highlighted invoice fields.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        vendorName: vendorName.trim(),
        invoiceNumber: invoiceNumber.trim(),
        poNumber: poNumber.trim(),
        invoiceDate,
        dueDate,
        paymentTerms,
        items,
        subtotal,
        taxAmount,
        totalAmount,
        fileName: file?.name || "Uploaded_Invoice.pdf",
        extractedText: rawText,
      };

      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await res.json();
      if (result.success) {
        toast.success(
          "Invoice Added Successfully!",
          `Invoice #${result.invoice?.invoiceNumber || invoiceNumber} has been saved and routed.`
        );
        router.push(`/invoices/${result.invoice._id}`);
      } else {
        toast.error("Submission Failed", result.error || "Failed to add invoice.");
      }
    } catch (err: any) {
      console.error("Submission failed:", err);
      toast.error("Submission Error", err.message || "Network error while saving invoice.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <Topbar
        title="Upload Invoice"
        subtitle="Upload an invoice to automatically extract and verify details."
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Drag and Drop Zone if no extraction yet */}
        {!extractedData && (
          <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center hover:border-slate-400 transition-colors cursor-pointer group relative">
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={handleFileChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div className="w-14 h-14 rounded-2xl bg-slate-100 group-hover:bg-emerald-50 text-slate-600 group-hover:text-emerald-600 flex items-center justify-center mx-auto mb-4 transition-colors">
              <UploadCloud className="w-7 h-7" />
            </div>
            <h4 className="text-base font-bold text-slate-900">
              Drag and drop your invoice here, or browse files
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Supports PDF, PNG, JPG files up to 25MB.
            </p>
            <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-400">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
              <span>Automated OCR & PO 2-Way Matching Engine</span>
            </div>
          </div>
        )}

        {/* Loading Spinner */}
        {extracting && (
          <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm animate-pulse">
            <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto mb-3" />
            <h4 className="text-sm font-bold text-slate-900">
              FinPilot AI is analyzing and structuring invoice data...
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Parsing line items, verifying mathematical consistency, and querying open Purchase Orders.
            </p>
          </div>
        )}

        {/* Split Screen Review Interface */}
        {extractedData && !extracting && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Document Inspection & Raw OCR */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-700" />
                  <span className="text-xs font-bold text-slate-900 truncate">
                    {file?.name || "TechLogix_INV-8821_Discrepancy.pdf"}
                  </span>
                </div>
                <div className="flex items-center gap-1 bg-slate-200 p-0.5 rounded-lg text-[11px]">
                  <button
                    onClick={() => setActiveTab("preview")}
                    className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                      activeTab === "preview" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    Doc View
                  </button>
                  <button
                    onClick={() => setActiveTab("raw")}
                    className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                      activeTab === "raw" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    Raw OCR
                  </button>
                </div>
              </div>

              <div className="p-6 bg-slate-100/50 min-h-[560px] flex flex-col">
                {activeTab === "preview" ? (
                  <div className="bg-white rounded-xl border border-slate-200 shadow-md p-6 font-mono text-xs text-slate-800 space-y-4 flex-1">
                    <div className="flex items-center justify-between border-b pb-3">
                      <div>
                        <p className="font-bold text-sm tracking-tight">{vendorName || "VENDOR INC."}</p>
                        <p className="text-[10px] text-slate-500">Tax ID: {extractedData.vendorTaxId || "N/A"}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-sm text-indigo-700">INVOICE</p>
                        <p className="text-[11px] font-semibold">#{invoiceNumber || "INV-0000"}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-3 rounded-lg border border-slate-100">
                      <div>
                        <span className="text-slate-500">Invoice Date:</span> {invoiceDate}
                      </div>
                      <div>
                        <span className="text-slate-500">Due Date:</span> {dueDate}
                      </div>
                      <div>
                        <span className="text-slate-500">PO Reference:</span>{" "}
                        <span className="font-bold text-indigo-600">{poNumber || "None"}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Terms:</span> {paymentTerms}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2">
                      <div className="flex justify-between text-[11px] font-bold border-b pb-1 text-slate-500">
                        <span>Description</span>
                        <span>Amount</span>
                      </div>
                      {items.map((it, idx) => (
                        <div key={idx} className="flex justify-between text-[11px] py-1 border-b border-slate-50">
                          <div>
                            <span className="font-semibold text-slate-900">{it.description}</span>
                            <span className="text-slate-500 block text-[10px]">
                              {it.quantity} × ${it.unitPrice.toFixed(2)}
                            </span>
                          </div>
                          <span className="font-bold">${it.amount.toFixed(2)}</span>
                        </div>
                      ))}
                    </div>

                    <div className="border-t pt-3 space-y-1 text-right text-[11px]">
                      <p className="text-slate-600">Subtotal: ${subtotal.toFixed(2)}</p>
                      <p className="text-slate-600">Tax: ${taxAmount.toFixed(2)}</p>
                      <p className="font-bold text-sm text-slate-900">
                        Total Due: ${totalAmount.toFixed(2)}
                      </p>
                    </div>

                    <div className="mt-6 pt-4 border-t text-[10px] text-slate-400 text-center">
                      Verified by FinPilot AI Vision Engine
                    </div>
                  </div>
                ) : (
                  <textarea
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    className="w-full h-full flex-1 p-3 bg-slate-900 text-emerald-400 font-mono text-xs rounded-xl focus:outline-none"
                    placeholder="Raw OCR text..."
                  />
                )}
              </div>
            </div>

            {/* Right Column: Editable Fields & PO Match Banner */}
            <div className="lg:col-span-7 space-y-6">
              {/* Purchase Order Matching Status Card */}
              {poMatchResult && (
                <div
                  className={`p-5 rounded-2xl border transition-all ${
                    poMatchResult.status === "exact"
                      ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
                      : poMatchResult.status === "over_po"
                      ? "bg-amber-50/90 border-amber-300 text-amber-950 shadow-sm"
                      : "bg-slate-50 border-slate-200 text-slate-900"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className={`p-2 rounded-xl mt-0.5 ${
                          poMatchResult.status === "exact"
                            ? "bg-emerald-100 text-emerald-700"
                            : poMatchResult.status === "over_po"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {poMatchResult.status === "exact" ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          <AlertTriangle className="w-5 h-5" />
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold tracking-tight">
                            {poMatchResult.status === "exact"
                              ? "Exact Purchase Order Match (2-Way Verified)"
                              : poMatchResult.status === "over_po"
                              ? "Purchase Order Discrepancy Flagged"
                              : "No Linked Purchase Order"}
                          </h4>
                          {poMatchResult.poNumber && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/80 border font-semibold">
                              {poMatchResult.poNumber}
                            </span>
                          )}
                        </div>

                        {poMatchResult.discrepancyReason ? (
                          <p className="text-xs font-medium mt-1 leading-relaxed">
                            {poMatchResult.discrepancyReason}
                          </p>
                        ) : (
                          <p className="text-xs text-emerald-800 mt-1">
                            Invoice total matches Purchase Order amount of {formatCurrency(poMatchResult.poAmount)}.
                          </p>
                        )}

                        <div className="mt-3 flex items-center gap-4 text-xs font-semibold">
                          <span>PO Amount: {formatCurrency(poMatchResult.poAmount)}</span>
                          <span>Invoice Amount: {formatCurrency(totalAmount)}</span>
                          <span
                            className={`px-2 py-0.5 rounded ${
                              poMatchResult.difference > 0
                                ? "bg-amber-200 text-amber-900"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            Variance: {poMatchResult.difference > 0 ? "+" : ""}
                            {formatCurrency(poMatchResult.difference)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] font-bold uppercase tracking-wider block text-slate-500">
                        Routing Required
                      </span>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-800 shadow-2xs mt-1 inline-block">
                        {requiredRole === "senior_approver"
                          ? "Senior Approver"
                          : requiredRole === "finance"
                          ? "Finance Director"
                          : "Department Manager"}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Editable Fields Form */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
                <div className="flex items-center justify-between border-b pb-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Extracted Fields (Editable)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Verify or adjust any values extracted from the document.
                    </p>
                  </div>
                  <button
                    onClick={() => handleRunExtraction()}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Re-run Extraction</span>
                  </button>
                </div>

                {/* Primary Meta Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Vendor Name *
                    </label>
                    <input
                      type="text"
                      value={vendorName}
                      onChange={(e) => {
                        setVendorName(e.target.value);
                        if (formErrors.vendorName) setFormErrors({ ...formErrors, vendorName: "" });
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-xs font-medium transition-colors ${
                        formErrors.vendorName
                          ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                          : "bg-slate-50 border-slate-200 focus:bg-white focus:ring-2 focus:ring-slate-900"
                      } focus:outline-none`}
                    />
                    {formErrors.vendorName && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{formErrors.vendorName}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Invoice Number *
                    </label>
                    <input
                      type="text"
                      value={invoiceNumber}
                      onChange={(e) => {
                        setInvoiceNumber(e.target.value);
                        if (formErrors.invoiceNumber) setFormErrors({ ...formErrors, invoiceNumber: "" });
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-xs font-medium transition-colors ${
                        formErrors.invoiceNumber
                          ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                          : "bg-slate-50 border-slate-200 focus:bg-white focus:ring-2 focus:ring-slate-900"
                      } focus:outline-none`}
                    />
                    {formErrors.invoiceNumber && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{formErrors.invoiceNumber}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Purchase Order Ref #
                    </label>
                    <input
                      type="text"
                      value={poNumber}
                      onChange={(e) => setPoNumber(e.target.value)}
                      placeholder="e.g. PO-2024-001"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Payment Terms
                    </label>
                    <select
                      value={paymentTerms}
                      onChange={(e) => setPaymentTerms(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:bg-white"
                    >
                      <option value="Due on Receipt">Due on Receipt</option>
                      <option value="Net 15">Net 15</option>
                      <option value="Net 30">Net 30</option>
                      <option value="Net 60">Net 60</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Invoice Date *
                    </label>
                    <input
                      type="date"
                      value={invoiceDate}
                      onChange={(e) => {
                        setInvoiceDate(e.target.value);
                        if (formErrors.invoiceDate) setFormErrors({ ...formErrors, invoiceDate: "" });
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-xs font-medium transition-colors ${
                        formErrors.invoiceDate
                          ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                          : "bg-slate-50 border-slate-200 focus:bg-white focus:ring-2 focus:ring-slate-900"
                      } focus:outline-none`}
                    />
                    {formErrors.invoiceDate && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{formErrors.invoiceDate}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Due Date *
                    </label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => {
                        setDueDate(e.target.value);
                        if (formErrors.dueDate) setFormErrors({ ...formErrors, dueDate: "" });
                      }}
                      className={`w-full px-3 py-2 border rounded-lg text-xs font-medium transition-colors ${
                        formErrors.dueDate
                          ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                          : "bg-slate-50 border-slate-200 focus:bg-white focus:ring-2 focus:ring-slate-900"
                      } focus:outline-none`}
                    />
                    {formErrors.dueDate && (
                      <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{formErrors.dueDate}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Line Items Section */}
                <div className="pt-2">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Line Items Breakdown *
                    </span>
                    <button
                      type="button"
                      onClick={addLineItem}
                      className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Item</span>
                    </button>
                  </div>

                  {formErrors.items && (
                    <div className="p-2.5 mb-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-1.5 font-medium">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      <span>{formErrors.items}</span>
                    </div>
                  )}

                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                        <tr>
                          <th className="py-2.5 px-3">Description</th>
                          <th className="py-2.5 px-3 w-20">Qty</th>
                          <th className="py-2.5 px-3 w-28">Unit Price</th>
                          <th className="py-2.5 px-3 w-28">Amount</th>
                          <th className="py-2.5 px-2 w-10"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {items.map((item, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/50">
                            <td className="p-2">
                              <input
                                type="text"
                                value={item.description}
                                onChange={(e) => updateLineItem(idx, "description", e.target.value)}
                                className="w-full px-2 py-1 bg-transparent border border-slate-200 rounded text-xs focus:ring-1 focus:ring-slate-900 focus:bg-white"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min="1"
                                value={item.quantity}
                                onChange={(e) =>
                                  updateLineItem(idx, "quantity", parseFloat(e.target.value) || 0)
                                }
                                className="w-full px-2 py-1 bg-transparent border border-slate-200 rounded text-xs focus:ring-1 focus:ring-slate-900 focus:bg-white text-right"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                step="0.01"
                                value={item.unitPrice}
                                onChange={(e) =>
                                  updateLineItem(idx, "unitPrice", parseFloat(e.target.value) || 0)
                                }
                                className="w-full px-2 py-1 bg-transparent border border-slate-200 rounded text-xs focus:ring-1 focus:ring-slate-900 focus:bg-white text-right"
                              />
                            </td>
                            <td className="p-2 font-semibold text-slate-900 text-right pr-3">
                              ${item.amount.toFixed(2)}
                            </td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                onClick={() => removeLineItem(idx)}
                                className="text-slate-400 hover:text-rose-600 p-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Totals Summary */}
                <div className="border-t pt-4 flex flex-col items-end space-y-2">
                  <div className="w-64 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Calculated Subtotal:</span>
                      <span className="font-semibold text-slate-900">${subtotal.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Tax Amount ($):</span>
                      <input
                        type="number"
                        step="0.01"
                        value={taxAmount}
                        onChange={(e) => setTaxAmount(parseFloat(e.target.value) || 0)}
                        className="w-24 px-2 py-0.5 border border-slate-200 rounded text-right text-xs focus:ring-1 focus:ring-slate-900"
                      />
                    </div>
                    <div className="flex justify-between font-bold text-sm text-slate-900 border-t pt-2">
                      <span>Total Invoice Amount:</span>
                      <span className="text-emerald-700">${totalAmount.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* Submit Actions */}
                <div className="border-t pt-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setExtractedData(null);
                      setFile(null);
                    }}
                    className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    Cancel & Upload Another
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmitInvoice}
                    className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold shadow-md flex items-center gap-2 transition-all disabled:opacity-50"
                  >
                    <span>{submitting ? "Submitting..." : "Submit to Approval Queue"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
