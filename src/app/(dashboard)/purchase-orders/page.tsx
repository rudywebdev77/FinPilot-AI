"use client";

import React, { useState, useEffect } from "react";
import { Topbar } from "@/components/layout/Topbar";
import {
  FileSpreadsheet,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  AlertCircle,
  Eye,
  X,
  Copy,
  Check,
  Calendar,
  Receipt,
  FileCheck2,
  ChevronRight,
  Download,
} from "lucide-react";
import { downloadPurchaseOrderPdf } from "@/lib/pdf/invoicePdf";
import { formatCurrency, formatDate } from "@/lib/utils";
import { IPurchaseOrder } from "@/types";
import { useToast } from "@/components/ui/Toast";
import Link from "next/link";
import { fetchWithClientCache, invalidateClientCache } from "@/lib/clientCache";
import { TableRowsSkeleton } from "@/components/ui/Skeleton";

export default function PurchaseOrdersPage() {
  const { toast } = useToast();
  const [purchaseOrders, setPurchaseOrders] = useState<IPurchaseOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Review PO Detail Modal state
  const [selectedPO, setSelectedPO] = useState<IPurchaseOrder | null>(null);
  const [copiedPO, setCopiedPO] = useState(false);

  // New PO form state
  const [newPoNumber, setNewPoNumber] = useState("");
  const [vendorName, setVendorName] = useState("");
  const [itemDesc, setItemDesc] = useState("");
  const [itemQty, setItemQty] = useState(1);
  const [itemPrice, setItemPrice] = useState(500);
  const [notes, setNotes] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchPOs = async () => {
    try {
      const data = await fetchWithClientCache<{ success: boolean; purchaseOrders: IPurchaseOrder[] }>("/api/purchase-orders");
      if (data?.success) {
        setPurchaseOrders(data.purchaseOrders);
      }
    } catch (err) {
      console.error("Failed to load POs:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPOs();
  }, []);

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!newPoNumber.trim() || newPoNumber.trim().length < 2) {
      errors.poNumber = "PO Number is required (e.g. PO-2024-005).";
    }
    if (!vendorName.trim() || vendorName.trim().length < 2) {
      errors.vendorName = "Vendor Name is required.";
    }
    if (!itemDesc.trim()) {
      errors.itemDesc = "Item description cannot be empty.";
    }
    if (isNaN(itemQty) || itemQty < 1) {
      errors.itemQty = "Quantity must be at least 1.";
    }
    if (isNaN(itemPrice) || itemPrice <= 0) {
      errors.itemPrice = "Unit price must be greater than $0.";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error("Validation Error", "Please correct the highlighted fields.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/purchase-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          poNumber: newPoNumber.trim(),
          vendorName: vendorName.trim(),
          notes: notes.trim(),
          items: [
            {
              description: itemDesc.trim(),
              quantity: itemQty,
              unitPrice: itemPrice,
              amount: itemQty * itemPrice,
            },
          ],
        }),
      });

      const data = await res.json();
      if (res.ok) {
        toast.success(
          "Purchase Order Created!",
          `PO #${newPoNumber} for ${vendorName} created successfully.`
        );
        setShowModal(false);
        setNewPoNumber("");
        setVendorName("");
        setItemDesc("");
        setItemQty(1);
        setItemPrice(500);
        setNotes("");
        setFormErrors({});
        invalidateClientCache("/api/purchase-orders");
        fetchPOs();
      } else {
        toast.error("Failed to Create PO", data.error || "Please verify PO details.");
      }
    } catch (err: any) {
      console.error("Failed to create PO:", err);
      toast.error("Error", err.message || "Failed to communicate with server.");
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPONumber = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedPO(true);
    toast.info("Copied!", `PO #${text} copied to clipboard.`);
    setTimeout(() => setCopiedPO(false), 2000);
  };

  // Counts for filter tabs
  const openCount = purchaseOrders.filter((po) => po.status === "open").length;
  const matchedCount = purchaseOrders.filter((po) => po.status === "matched").length;
  const partialCount = purchaseOrders.filter((po) => po.status === "partially_matched").length;

  const filtered = purchaseOrders.filter((po) => {
    const matchesFilter =
      statusFilter === "all" ||
      (statusFilter === "open" && po.status === "open") ||
      (statusFilter === "matched" && po.status === "matched") ||
      (statusFilter === "partially_matched" && po.status === "partially_matched");

    const q = search.toLowerCase();
    const matchesSearch =
      po.poNumber.toLowerCase().includes(q) ||
      po.vendorName.toLowerCase().includes(q) ||
      (po.notes && po.notes.toLowerCase().includes(q)) ||
      (po.items && po.items.some((i) => i.description.toLowerCase().includes(q)));

    return matchesFilter && matchesSearch;
  });

  return (
    <div>
      <Topbar
        title="Purchase Orders"
        subtitle="View and manage purchase orders to match with invoices."
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Controls: Search, Filter Tabs, and Create Button */}
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setStatusFilter("all")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${statusFilter === "all"
                ? "bg-slate-800 text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                }`}
            >
              All POs ({purchaseOrders.length})
            </button>
            <button
              onClick={() => setStatusFilter("open")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${statusFilter === "open"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-white text-blue-700 hover:bg-blue-50 border border-blue-200"
                }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              <span>Open ({openCount})</span>
            </button>
            <button
              onClick={() => setStatusFilter("matched")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${statusFilter === "matched"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-white text-emerald-700 hover:bg-emerald-50 border border-emerald-200"
                }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Fully Matched ({matchedCount})</span>
            </button>
            <button
              onClick={() => setStatusFilter("partially_matched")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${statusFilter === "partially_matched"
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-white text-amber-800 hover:bg-amber-50 border border-amber-200"
                }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span>Partially Matched ({partialCount})</span>
            </button>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search PO #, vendor, or items..."
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-navy-900"
              />
            </div>

            {/* Create Purchase Order Button - Matched with Sidebar navy-900 + emerald accent */}
            <button
              onClick={() => setShowModal(true)}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold flex items-center gap-2 border border-slate-700 shadow-sm hover:shadow-md transition-all flex-shrink-0 group"
            >
              <Plus className="w-4 h-4 text-emerald-400 group-hover:rotate-90 transition-transform duration-200" />
              <span>Create Purchase Order</span>
            </button>
          </div>
        </div>

        {/* PO Table Card with Crisp SaaS Look */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-bold text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4 whitespace-nowrap">PO Number</th>
                  <th className="py-3.5 px-4">Vendor</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Order Date</th>
                  <th className="py-3.5 px-4">Line Items</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Total Amount</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Matching Status</th>
                  <th className="py-3.5 px-4">Notes</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <TableRowsSkeleton rows={5} cols={8} />
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-16 text-center text-slate-500 text-xs">
                      <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="font-semibold text-slate-700">No purchase orders found</p>
                      <p className="text-slate-400 mt-1">Try adjusting your search query or filter.</p>
                    </td>
                  </tr>
                ) : (
                  filtered.map((po) => {
                    return (
                      <tr
                        key={po._id}
                        onClick={() => setSelectedPO(po)}
                        className="hover:bg-slate-50/90 transition-colors cursor-pointer group"
                      >
                        {/* PO Number - strictly whitespace-nowrap */}
                        <td className="py-4 px-4 whitespace-nowrap">
                          <span className="font-mono font-bold text-xs text-slate-900 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-md border border-slate-200/80 inline-block transition-colors">
                            {po.poNumber}
                          </span>
                        </td>

                        {/* Vendor Name */}
                        <td className="py-4 px-4 font-semibold text-slate-900 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-md bg-slate-100 text-slate-600 flex items-center justify-center flex-shrink-0">
                              <Building2 className="w-3.5 h-3.5" />
                            </div>
                            <span className="group-hover:text-indigo-600 transition-colors">
                              {po.vendorName}
                            </span>
                          </div>
                        </td>

                        {/* Order Date */}
                        <td className="py-4 px-4 text-slate-600 whitespace-nowrap">
                          {formatDate(po.orderDate)}
                        </td>

                        {/* Line Items Description */}
                        <td className="py-4 px-4 text-slate-700 min-w-[200px]">
                          {po.items?.length > 0 ? (
                            <span className="truncate max-w-[240px] block font-medium">
                              {po.items[0].description}
                              {po.items.length > 1 && (
                                <span className="text-slate-400 font-normal">
                                  {" "}
                                  (+{po.items.length - 1} more)
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-slate-400">General</span>
                          )}
                        </td>

                        {/* Total Amount */}
                        <td className="py-4 px-4 font-bold text-slate-900 text-sm whitespace-nowrap">
                          {formatCurrency(po.totalAmount)}
                        </td>

                        {/* Matching Status */}
                        <td className="py-4 px-4 whitespace-nowrap">
                          {po.status === "matched" ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              <span>Fully Matched</span>
                            </span>
                          ) : po.status === "partially_matched" ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              <span>Partially Matched</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                              <span>Open PO</span>
                            </span>
                          )}
                        </td>

                        {/* Notes */}
                        <td className="py-4 px-4 text-slate-500 text-[11px] max-w-xs truncate">
                          {po.notes || "—"}
                        </td>

                        {/* Action: PDF Download & Review Button */}
                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                downloadPurchaseOrderPdf(po);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 transition-colors"
                              title="Download PO as PDF"
                            >
                              <Download className="w-3.5 h-3.5 text-emerald-600" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPO(po);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-navy-900 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-500" />
                              <span>Review</span>
                            </button>
                          </div>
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

      {/* Review Purchase Order Detail Card / Modal */}
      {selectedPO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-5 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-navy-900 text-white flex items-center justify-center shadow-sm">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      Purchase Order #{selectedPO.poNumber}
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleCopyPONumber(selectedPO.poNumber)}
                      title="Copy PO Number"
                      className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100"
                    >
                      {copiedPO ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Committed vendor expenditure for 2-Way automated matching.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {selectedPO.status === "matched" ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Fully Matched</span>
                  </span>
                ) : selectedPO.status === "partially_matched" ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    <span>Partially Matched</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                    <span>Open PO</span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedPO(null)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Metadata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-100 text-xs">
              <div>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Vendor
                </span>
                <span className="font-bold text-slate-900 mt-0.5 block truncate">
                  {selectedPO.vendorName}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Order Date
                </span>
                <span className="font-bold text-slate-900 mt-0.5 block">
                  {formatDate(selectedPO.orderDate)}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Total Committed
                </span>
                <span className="font-bold text-slate-900 mt-0.5 block">
                  {formatCurrency(selectedPO.totalAmount)}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Matching Engine
                </span>
                <span className="font-semibold text-emerald-700 mt-0.5 block">2-Way Verified</span>
              </div>
            </div>

            {/* Line Items Table */}
            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Authorized Line Items ({selectedPO.items?.length || 0})
              </h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Item Description</th>
                      <th className="py-2.5 px-3 text-right">Quantity</th>
                      <th className="py-2.5 px-3 text-right">Unit Price</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedPO.items && selectedPO.items.length > 0 ? (
                      selectedPO.items.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {item.description}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-700">{item.quantity}</td>
                          <td className="py-2.5 px-3 text-right text-slate-700">
                            {formatCurrency(item.unitPrice)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                            {formatCurrency(item.amount)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-slate-400">
                          No line items specified.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot className="bg-slate-50/60 border-t border-slate-200 font-semibold text-xs">
                    <tr>
                      <td colSpan={3} className="py-2.5 px-3 text-right text-slate-600">
                        Total PO Amount:
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 text-sm">
                        {formatCurrency(selectedPO.totalAmount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Notes Section */}
            {selectedPO.notes && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                <span className="font-semibold text-slate-700 block mb-0.5">Authorization Notes:</span>
                <p className="text-slate-600 leading-relaxed">{selectedPO.notes}</p>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-3 border-t">
              <Link
                href="/invoices"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
              >
                <span>View Invoices matching this PO</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadPurchaseOrderPdf(selectedPO)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPO(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold transition-colors"
                >
                  Close Review
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Purchase Order Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Create Purchase Order</h3>
                <p className="text-xs text-slate-500">
                  Authorized commitment against future vendor billings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false);
                  setFormErrors({});
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePO} className="space-y-3 text-xs" noValidate>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">PO Number *</label>
                <input
                  type="text"
                  placeholder="e.g. PO-2024-005"
                  value={newPoNumber}
                  onChange={(e) => {
                    setNewPoNumber(e.target.value);
                    if (formErrors.poNumber) setFormErrors({ ...formErrors, poNumber: "" });
                  }}
                  className={`w-full px-3 py-2 border rounded-lg transition-colors ${formErrors.poNumber
                    ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                    : "bg-slate-50 border-slate-200 focus:bg-white"
                    }`}
                />
                {formErrors.poNumber && (
                  <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                    <span>{formErrors.poNumber}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Vendor Name *</label>
                <input
                  type="text"
                  placeholder="e.g. TechLogix Infrastructure"
                  value={vendorName}
                  onChange={(e) => {
                    setVendorName(e.target.value);
                    if (formErrors.vendorName) setFormErrors({ ...formErrors, vendorName: "" });
                  }}
                  className={`w-full px-3 py-2 border rounded-lg transition-colors ${formErrors.vendorName
                    ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                    : "bg-slate-50 border-slate-200 focus:bg-white"
                    }`}
                />
                {formErrors.vendorName && (
                  <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                    <span>{formErrors.vendorName}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Item Description *</label>
                <input
                  type="text"
                  placeholder="e.g. Cloud Hosting Services"
                  value={itemDesc}
                  onChange={(e) => {
                    setItemDesc(e.target.value);
                    if (formErrors.itemDesc) setFormErrors({ ...formErrors, itemDesc: "" });
                  }}
                  className={`w-full px-3 py-2 border rounded-lg transition-colors ${formErrors.itemDesc
                    ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                    : "bg-slate-50 border-slate-200 focus:bg-white"
                    }`}
                />
                {formErrors.itemDesc && (
                  <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                    <span>{formErrors.itemDesc}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Quantity *</label>
                  <input
                    type="number"
                    min="1"
                    value={itemQty}
                    onChange={(e) => {
                      setItemQty(parseInt(e.target.value) || 0);
                      if (formErrors.itemQty) setFormErrors({ ...formErrors, itemQty: "" });
                    }}
                    className={`w-full px-3 py-2 border rounded-lg transition-colors ${formErrors.itemQty
                      ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                      : "bg-slate-50 border-slate-200 focus:bg-white"
                      }`}
                  />
                  {formErrors.itemQty && (
                    <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                      <AlertCircle className="w-3 h-3 flex-shrink-0" />
                      <span>{formErrors.itemQty}</span>
                    </p>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit Price ($) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={itemPrice}
                    onChange={(e) => {
                      setItemPrice(parseFloat(e.target.value) || 0);
                      if (formErrors.itemPrice) setFormErrors({ ...formErrors, itemPrice: "" });
                    }}
                    className={`w-full px-3 py-2 border rounded-lg transition-colors ${formErrors.itemPrice
                      ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                      : "bg-slate-50 border-slate-200 focus:bg-white"
                      }`}
                  />
                  {formErrors.itemPrice && (
                    <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                      <AlertCircle className="w-3 h-3 flex-shrink-0" />
                      <span>{formErrors.itemPrice}</span>
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes (Optional)</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional internal reference notes..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg resize-none h-16"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setFormErrors({});
                  }}
                  className="px-3.5 py-2 border rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-slate-800 text-white rounded-lg font-semibold hover:bg-slate-700 disabled:opacity-50 transition-colors flex items-center gap-1.5"
                >
                  <span>{saving ? "Saving..." : "Save Purchase Order"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
