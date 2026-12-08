"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Topbar } from "@/components/layout/Topbar";
import {
  Building2,
  Search,
  Plus,
  Mail,
  MapPin,
  AlertCircle,
  Edit3,
  Trash2,
  X,
  Save,
  Lock,
  AlertTriangle,
  FileText,
  ShoppingBag,
  ExternalLink,
  Download,
} from "lucide-react";
import { downloadAllVendorsPdf, downloadSingleVendorPdf } from "@/lib/pdf/invoicePdf";
import { formatCurrency, formatDate } from "@/lib/utils";
import { IVendor, IInvoice, IPurchaseOrder } from "@/types";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/components/auth/AuthProvider";
import { fetchWithClientCache, invalidateClientCache } from "@/lib/clientCache";
import { CardGridSkeleton, Skeleton } from "@/components/ui/Skeleton";

const TAX_ID_REGEX = /^\d{2}-\d{7}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const COUNTRIES = [
  "USA",
  "Canada",
  "United Kingdom",
  "UAE",
  "Pakistan",
  "Germany",
  "Australia",
  "India",
  "Singapore",
  "Other",
];

const US_STATES = [
  { code: "AL", name: "Alabama" }, { code: "AK", name: "Alaska" }, { code: "AZ", name: "Arizona" },
  { code: "AR", name: "Arkansas" }, { code: "CA", name: "California" }, { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" }, { code: "DE", name: "Delaware" }, { code: "DC", name: "District of Columbia" },
  { code: "FL", name: "Florida" }, { code: "GA", name: "Georgia" }, { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" }, { code: "IL", name: "Illinois" }, { code: "IN", name: "Indiana" },
  { code: "IA", name: "Iowa" }, { code: "KS", name: "Kansas" }, { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" }, { code: "ME", name: "Maine" }, { code: "MD", name: "Maryland" },
  { code: "MA", name: "Massachusetts" }, { code: "MI", name: "Michigan" }, { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" }, { code: "MO", name: "Missouri" }, { code: "MT", name: "Montana" },
  { code: "NE", name: "Nebraska" }, { code: "NV", name: "Nevada" }, { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" }, { code: "NM", name: "New Mexico" }, { code: "NY", name: "New York" },
  { code: "NC", name: "North Carolina" }, { code: "ND", name: "North Dakota" }, { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" }, { code: "OR", name: "Oregon" }, { code: "PA", name: "Pennsylvania" },
  { code: "RI", name: "Rhode Island" }, { code: "SC", name: "South Carolina" }, { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" }, { code: "TX", name: "Texas" }, { code: "UT", name: "Utah" },
  { code: "VT", name: "Vermont" }, { code: "VA", name: "Virginia" }, { code: "WA", name: "Washington" },
  { code: "WV", name: "West Virginia" }, { code: "WI", name: "Wisconsin" }, { code: "WY", name: "Wyoming" },
];

function getNextVendorCode(vendorsList: IVendor[]): string {
  let maxNum = 0;
  for (const v of vendorsList) {
    const match = (v.vendorCode || "").match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `VEN-${String(maxNum + 1).padStart(3, "0")}`;
}

export default function VendorsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const canManageVendors = user?.role === "admin" || user?.role === "finance";
  const isAdmin = user?.role === "admin";

  const [vendors, setVendors] = useState<IVendor[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState<"all" | "active" | "inactive">("all");

  // Add Vendor Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [vendorCode, setVendorCode] = useState("");
  const [taxId, setTaxId] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [country, setCountry] = useState("USA");
  const [paymentTerms, setPaymentTerms] = useState("Net 30");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Edit Vendor Modal state
  const [vendorToEdit, setVendorToEdit] = useState<IVendor | null>(null);
  const [updating, setUpdating] = useState(false);
  const [editName, setEditName] = useState("");
  const [editVendorCode, setEditVendorCode] = useState("");
  const [editTaxId, setEditTaxId] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editState, setEditState] = useState("");
  const [editCountry, setEditCountry] = useState("USA");
  const [editPaymentTerms, setEditPaymentTerms] = useState("Net 30");
  const [editStatus, setEditStatus] = useState<"active" | "inactive">("active");
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  // Delete & Deactivate Confirmation Modal states
  const [vendorToDelete, setVendorToDelete] = useState<IVendor | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [vendorToDeactivate, setVendorToDeactivate] = useState<IVendor | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  // Vendor Detail Modal state
  const [selectedVendor, setSelectedVendor] = useState<IVendor | null>(null);
  const [detailInvoices, setDetailInvoices] = useState<IInvoice[]>([]);
  const [detailPOs, setDetailPOs] = useState<IPurchaseOrder[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const fetchVendors = async () => {
    try {
      const data = await fetchWithClientCache<{ success: boolean; vendors: IVendor[] }>("/api/vendors");
      if (data?.success) {
        setVendors(data.vendors);
      }
    } catch (err) {
      console.error("Failed to load vendors:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVendors();
  }, []);

  // Validation helper for Create
  const validateCreateForm = () => {
    const errors: Record<string, string> = {};
    if (!name.trim() || name.trim().length < 2) {
      errors.name = "Vendor name is required (min 2 characters).";
    }
    if (!vendorCode.trim() || vendorCode.trim().length < 2) {
      errors.vendorCode = "Vendor code is required (e.g. VEN-006).";
    }
    if (!taxId.trim() || !TAX_ID_REGEX.test(taxId.trim())) {
      errors.taxId = "Tax ID / EIN must match XX-XXXXXXX (e.g. 12-3456789).";
    }
    if (!email.trim() || !EMAIL_REGEX.test(email.trim())) {
      errors.email = "Please enter a valid billing email address.";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Validation helper for Edit
  const validateEditForm = () => {
    const errors: Record<string, string> = {};
    if (!editName.trim() || editName.trim().length < 2) {
      errors.editName = "Vendor name is required (min 2 characters).";
    }
    if (isAdmin && (!editTaxId.trim() || !TAX_ID_REGEX.test(editTaxId.trim()))) {
      errors.editTaxId = "Tax ID / EIN must match XX-XXXXXXX (e.g. 12-3456789).";
    }
    if (!editEmail.trim() || !EMAIL_REGEX.test(editEmail.trim())) {
      errors.editEmail = "Please enter a valid billing email address.";
    }
    setEditErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleOpenAdd = () => {
    setVendorCode(getNextVendorCode(vendors));
    setCountry("USA");
    setState("");
    setFormErrors({});
    setShowAddModal(true);
  };

  // Create Vendor
  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateCreateForm()) {
      toast.error("Validation Error", "Please fill all required fields correctly.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/vendors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          vendorCode: vendorCode.trim().toUpperCase(),
          taxId: taxId.trim(),
          email: email.trim().toLowerCase(),
          paymentTerms,
          status: "active",
          address: {
            city: city.trim(),
            state: state.trim(),
            street: "",
            zipCode: "",
            country: country || "USA",
          },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success("Vendor Added!", `${name} has been added to vendor directory.`);
        setShowAddModal(false);
        setName("");
        setVendorCode("");
        setTaxId("");
        setEmail("");
        setCity("");
        setState("");
        setCountry("USA");
        setPaymentTerms("Net 30");
        setFormErrors({});
        invalidateClientCache("/api/vendors");
        invalidateClientCache("/api/history");
        fetchVendors();
      } else {
        toast.error("Failed to Add Vendor", data.error || "Please check vendor details.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to communicate with server.");
    } finally {
      setSaving(false);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (v: IVendor) => {
    setVendorToEdit(v);
    setEditName(v.name);
    setEditVendorCode(v.vendorCode);
    setEditTaxId(v.taxId);
    setEditEmail(v.email);
    setEditCity(v.address?.city || "");
    setEditState(v.address?.state || "");
    setEditCountry(v.address?.country || "USA");
    setEditPaymentTerms(v.paymentTerms || "Net 30");
    setEditStatus((v.status as any) || "active");
    setEditErrors({});
  };

  // Save Edit Vendor
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorToEdit) return;

    if (!validateEditForm()) {
      toast.error("Validation Error", "Please correct the highlighted fields.");
      return;
    }

    setUpdating(true);
    try {
      const payload: Record<string, any> = {
        name: editName.trim(),
        email: editEmail.trim().toLowerCase(),
        paymentTerms: editPaymentTerms,
        status: editStatus,
        address: {
          ...vendorToEdit.address,
          city: editCity.trim(),
          state: editState.trim(),
          country: editCountry || "USA",
        },
      };
      if (isAdmin && editTaxId.trim() !== vendorToEdit.taxId) {
        payload.taxId = editTaxId.trim();
      }

      const res = await fetch(`/api/vendors/${vendorToEdit._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok) {
        toast.success(
          "Vendor Updated!",
          `Changes for ${editName} have been saved successfully.`
        );
        setVendorToEdit(null);
        invalidateClientCache("/api/vendors");
        invalidateClientCache("/api/history");
        fetchVendors();
      } else {
        toast.error("Update Failed", data.error || "Could not update vendor.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to save vendor updates.");
    } finally {
      setUpdating(false);
    }
  };

  const performStatusChange = async (v: IVendor, newStatus: "active" | "inactive") => {
    setVendors((prev) =>
      prev.map((item) => (item._id === v._id ? { ...item, status: newStatus as any } : item))
    );

    try {
      const res = await fetch(`/api/vendors/${v._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (res.ok) {
        invalidateClientCache("/api/vendors");
        invalidateClientCache("/api/history");
        if (newStatus === "active") {
          toast.success("Vendor Activated", `${v.name} is now Active.`);
        } else {
          toast.warning("Vendor Deactivated", `${v.name} has been set to Inactive.`);
        }
      } else {
        fetchVendors();
        toast.error("Status Update Failed", data.error || "Could not change vendor status.");
      }
    } catch (err: any) {
      fetchVendors();
      toast.error("Error", err.message || "Failed to update vendor status.");
    }
  };

  // Quick Toggle Active / Inactive
  const handleToggleStatus = async (v: IVendor) => {
    if (!canManageVendors) return;
    const newStatus = v.status === "inactive" ? "active" : "inactive";
    if (newStatus === "inactive" && (v.openInvoiceCount || 0) > 0) {
      setVendorToDeactivate(v);
      return;
    }
    await performStatusChange(v, newStatus);
  };

  const confirmDeactivateVendor = async () => {
    if (!vendorToDeactivate) return;
    setDeactivating(true);
    try {
      await performStatusChange(vendorToDeactivate, "inactive");
      setVendorToDeactivate(null);
    } finally {
      setDeactivating(false);
    }
  };

  // Open Vendor Detail Modal
  const handleOpenDetail = async (v: IVendor) => {
    setSelectedVendor(v);
    setDetailInvoices([]);
    setDetailPOs([]);
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/vendors/${v._id}`);
      const data = await res.json();
      if (res.ok && data?.success) {
        setDetailInvoices(data.invoices || []);
        setDetailPOs(data.purchaseOrders || []);
      }
    } catch (err) {
      console.error("Failed to fetch vendor detail:", err);
    } finally {
      setLoadingDetail(false);
    }
  };

  // Delete Vendor
  const handleDeleteVendor = async () => {
    if (!vendorToDelete) return;

    setDeleting(true);
    try {
      const res = await fetch(`/api/vendors/${vendorToDelete._id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: deleteReason.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(
          "Vendor Deleted",
          `${vendorToDelete.name} has been removed from directory.`
        );
        setVendorToDelete(null);
        setDeleteReason("");
        invalidateClientCache("/api/vendors");
        invalidateClientCache("/api/history");
        fetchVendors();
      } else {
        toast.error("Delete Failed", data.error || "Could not delete vendor.");
      }
    } catch (err: any) {
      toast.error("Error", err.message || "Failed to delete vendor.");
    } finally {
      setDeleting(false);
    }
  };

  // Filter logic
  const activeCount = vendors.filter((v) => (v.status || "active") === "active").length;
  const inactiveCount = vendors.filter((v) => v.status === "inactive").length;

  const filtered = vendors.filter((v) => {
    const vStatus = v.status || "active";
    const matchesTab =
      statusTab === "all" ||
      (statusTab === "active" && vStatus === "active") ||
      (statusTab === "inactive" && vStatus === "inactive");

    const q = search.toLowerCase();
    const matchesSearch =
      v.name.toLowerCase().includes(q) ||
      v.vendorCode.toLowerCase().includes(q) ||
      v.taxId.includes(q) ||
      (v.email && v.email.toLowerCase().includes(q)) ||
      (v.address?.city && v.address.city.toLowerCase().includes(q));

    return matchesTab && matchesSearch;
  });

  return (
    <div>
      <Topbar
        title="Vendors"
        subtitle="Manage your vendor list, payment terms, and status."
      />

      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Controls Bar: Search, Status Filters, Add Button */}
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setStatusTab("all")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                statusTab === "all"
                  ? "bg-slate-800 text-white shadow-xs"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              All Vendors ({vendors.length})
            </button>
            <button
              onClick={() => setStatusTab("active")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                statusTab === "active"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-white text-emerald-700 hover:bg-emerald-50 border border-emerald-200"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Active ({activeCount})</span>
            </button>
            <button
              onClick={() => setStatusTab("inactive")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                statusTab === "inactive"
                  ? "bg-slate-700 text-white shadow-xs"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              <span>Inactive ({inactiveCount})</span>
            </button>
          </div>

          <div className="flex items-center gap-3 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search vendor name, code, or tax ID..."
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <button
              type="button"
              onClick={() => downloadAllVendorsPdf(filtered)}
              disabled={filtered.length === 0}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors flex-shrink-0 disabled:opacity-50"
              title="Download all visible vendors as PDF"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export PDF</span>
            </button>

            {canManageVendors ? (
              <button
                onClick={handleOpenAdd}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors flex-shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add Vendor</span>
              </button>
            ) : (
              <span className="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-xs font-semibold border border-slate-200 flex-shrink-0">
                View Only
              </span>
            )}
          </div>
        </div>

        {/* Vendors Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {loading ? (
            <CardGridSkeleton count={6} />
          ) : filtered.length === 0 ? (
            <div className="col-span-3 text-center py-16 bg-white rounded-2xl border border-slate-200 text-slate-500 text-xs">
              <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="font-semibold text-slate-700">No vendors found</p>
              <p className="text-slate-400 mt-1">Try adjusting your search query or filter tab.</p>
            </div>
          ) : (
            filtered.map((v) => {
              const isActive = (v.status || "active") === "active";
              const hasRecords = Boolean(v.hasRecords || (v.invoiceCount || 0) > 0);
              const overdueBal = v.overdueBalance || 0;
              const outstandingBal = v.outstandingBalance || 0;

              return (
                <div
                  key={v._id}
                  onClick={() => handleOpenDetail(v)}
                  className={`bg-white rounded-2xl border p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between relative group cursor-pointer ${
                    isActive ? "border-slate-200" : "border-slate-200/80 bg-slate-50/40 opacity-90"
                  }`}
                >
                  <div>
                    {/* Card Top: Avatar, Code, Status Badge, Actions */}
                    <div className="flex items-start justify-between mb-3 gap-2">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${
                            isActive
                              ? "bg-indigo-50 text-indigo-700"
                              : "bg-slate-100 text-slate-400"
                          }`}
                        >
                          <Building2 className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 border text-slate-700">
                              {v.vendorCode}
                            </span>
                            {/* Status Badge */}
                            <button
                              type="button"
                              disabled={!canManageVendors}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleStatus(v);
                              }}
                              title={
                                !canManageVendors
                                  ? isActive
                                    ? "Active"
                                    : "Inactive"
                                  : isActive
                                  ? "Click to set Inactive"
                                  : "Click to set Active"
                              }
                              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border transition-all ${
                                canManageVendors ? "cursor-pointer" : "cursor-default"
                              } ${
                                isActive
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                  : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isActive ? "bg-emerald-500" : "bg-slate-400"
                                }`}
                              />
                              <span>{isActive ? "Active" : "Inactive"}</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Action Buttons: PDF Download + Edit & Delete (Admin / Finance only) */}
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="relative group/pdf inline-flex" title="Download Vendor PDF">
                          <button
                            type="button"
                            onClick={() => downloadSingleVendorPdf(v)}
                            aria-label="Download Vendor PDF"
                            className="p-2 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <span
                            role="tooltip"
                            className="pointer-events-none opacity-0 group-hover/pdf:opacity-100 transition-opacity duration-150 absolute right-0 top-full mt-1.5 z-20 whitespace-nowrap px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-medium shadow-md"
                          >
                            Download PDF
                          </span>
                        </span>

                        {canManageVendors && (
                          <>
                            <span className="relative group/edit inline-flex" title="Edit vendor">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(v)}
                              aria-label="Edit vendor"
                              className="p-2 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <span
                              role="tooltip"
                              className="pointer-events-none opacity-0 group-hover/edit:opacity-100 transition-opacity duration-150 absolute right-0 top-full mt-1.5 z-20 whitespace-nowrap px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-medium shadow-md"
                            >
                              Edit vendor
                            </span>
                          </span>
                          {hasRecords ? (
                            <span
                              className="relative group/del inline-flex"
                              title="Has invoices, deactivate instead"
                            >
                              <button
                                type="button"
                                disabled
                                aria-label="Has invoices, deactivate instead"
                                className="p-2 rounded-lg text-slate-300 cursor-not-allowed opacity-60"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                              <span
                                role="tooltip"
                                className="pointer-events-none opacity-0 group-hover/del:opacity-100 transition-opacity duration-150 absolute right-0 top-full mt-1.5 z-20 whitespace-nowrap px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-medium shadow-md"
                              >
                                Has invoices, deactivate instead
                              </span>
                            </span>
                          ) : (
                            <span className="relative group/del inline-flex" title="Delete vendor">
                              <button
                                type="button"
                                onClick={() => setVendorToDelete(v)}
                                aria-label="Delete vendor"
                                className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                              <span
                                role="tooltip"
                                className="pointer-events-none opacity-0 group-hover/del:opacity-100 transition-opacity duration-150 absolute right-0 top-full mt-1.5 z-20 whitespace-nowrap px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-medium shadow-md"
                              >
                                Delete vendor
                              </span>
                            </span>
                          )}
                          </>
                        )}
                      </div>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900 tracking-tight">{v.name}</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">Tax ID: {v.taxId}</p>

                    <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="truncate">{v.email || "billing@domain.com"}</span>
                      </div>
                      {v.address?.city && (
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                          <span>
                            {v.address.city}
                            {v.address.state ? `, ${v.address.state}` : ""}
                            {v.address.country && v.address.country !== "USA"
                              ? `, ${v.address.country}`
                              : ""}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">
                        Terms
                      </span>
                      <span className="font-semibold text-slate-800">{v.paymentTerms}</span>
                    </div>

                    <div className="text-center">
                      <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">
                        {overdueBal > 0 ? "Overdue" : "Outstanding"}
                      </span>
                      <span
                        className={`font-bold ${
                          overdueBal > 0
                            ? "text-rose-600"
                            : outstandingBal > 0
                            ? "text-amber-700"
                            : "text-slate-500"
                        }`}
                      >
                        {formatCurrency(overdueBal > 0 ? overdueBal : outstandingBal)}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">
                        Total Spend
                      </span>
                      <span className="font-bold text-slate-900">
                        {formatCurrency(v.totalSpend)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add New Vendor Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Add New Vendor</h3>
                <p className="text-xs text-slate-500">Register supplier details and payment terms.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setFormErrors({});
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateVendor} className="space-y-3 text-xs" noValidate>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Company / Vendor Name *</label>
                <input
                  type="text"
                  placeholder="e.g. CloudScale Hosting Inc"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formErrors.name) setFormErrors({ ...formErrors, name: "" });
                  }}
                  className={`w-full px-3 py-2 border rounded-lg transition-colors ${
                    formErrors.name
                      ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                      : "bg-slate-50 border-slate-200 focus:bg-white"
                  }`}
                />
                {formErrors.name && (
                  <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                    <span>{formErrors.name}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vendor Code *</label>
                  <input
                    type="text"
                    placeholder="e.g. CSH-009"
                    value={vendorCode}
                    onChange={(e) => {
                      setVendorCode(e.target.value);
                      if (formErrors.vendorCode) setFormErrors({ ...formErrors, vendorCode: "" });
                    }}
                    className={`w-full px-3 py-2 border rounded-lg uppercase transition-colors ${
                      formErrors.vendorCode
                        ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                        : "bg-slate-50 border-slate-200 focus:bg-white"
                    }`}
                  />
                  {formErrors.vendorCode && (
                    <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                      <AlertCircle className="w-3 h-3 flex-shrink-0" />
                      <span>{formErrors.vendorCode}</span>
                    </p>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tax ID / EIN *</label>
                  <input
                    type="text"
                    placeholder="e.g. 12-3456789"
                    value={taxId}
                    onChange={(e) => {
                      setTaxId(e.target.value);
                      if (formErrors.taxId) setFormErrors({ ...formErrors, taxId: "" });
                    }}
                    className={`w-full px-3 py-2 border rounded-lg transition-colors ${
                      formErrors.taxId
                        ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                        : "bg-slate-50 border-slate-200 focus:bg-white"
                    }`}
                  />
                  {formErrors.taxId && (
                    <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                      <AlertCircle className="w-3 h-3 flex-shrink-0" />
                      <span>{formErrors.taxId}</span>
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Billing Email *</label>
                <input
                  type="email"
                  placeholder="ap@vendor.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (formErrors.email) setFormErrors({ ...formErrors, email: "" });
                  }}
                  className={`w-full px-3 py-2 border rounded-lg transition-colors ${
                    formErrors.email
                      ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                      : "bg-slate-50 border-slate-200 focus:bg-white"
                  }`}
                />
                {formErrors.email && (
                  <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                    <span>{formErrors.email}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Country</label>
                  <select
                    value={country}
                    onChange={(e) => {
                      setCountry(e.target.value);
                      setState("");
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    placeholder="e.g. Seattle"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">State / Province</label>
                  {country === "USA" ? (
                    <select
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value="">Select state</option>
                      {US_STATES.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder="Province / Region"
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Payment Terms</label>
                <select
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="Net 15">Net 15</option>
                  <option value="Net 30">Net 30</option>
                  <option value="Net 60">Net 60</option>
                  <option value="Due on Receipt">Due on Receipt</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setFormErrors({});
                  }}
                  className="px-3.5 py-2 border rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-slate-800 text-white rounded-lg font-semibold hover:bg-slate-700 disabled:opacity-50 transition-colors"
                >
                  {saving ? "Saving..." : "Save Vendor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Vendor Modal */}
      {vendorToEdit && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                  <Edit3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Edit Vendor</h3>
                  <p className="text-xs text-slate-500">Update supplier details and status.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVendorToEdit(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs" noValidate>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Company / Vendor Name *</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    if (editErrors.editName) setEditErrors({ ...editErrors, editName: "" });
                  }}
                  className={`w-full px-3 py-2 border rounded-lg transition-colors ${
                    editErrors.editName
                      ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                      : "bg-slate-50 border-slate-200 focus:bg-white"
                  }`}
                />
                {editErrors.editName && (
                  <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                    <span>{editErrors.editName}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="flex items-center gap-1 font-semibold text-slate-700 mb-1">
                    <span>Vendor Code</span>
                    <Lock className="w-3 h-3 text-slate-400" />
                  </label>
                  <input
                    type="text"
                    value={editVendorCode}
                    disabled
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg uppercase bg-slate-100 text-slate-500 cursor-not-allowed font-mono"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Locked after creation</p>
                </div>
                <div>
                  <label className="flex items-center gap-1 font-semibold text-slate-700 mb-1">
                    <span>Tax ID / EIN *</span>
                    {!isAdmin && <Lock className="w-3 h-3 text-slate-400" />}
                  </label>
                  <input
                    type="text"
                    value={editTaxId}
                    disabled={!isAdmin}
                    placeholder="12-3456789"
                    onChange={(e) => {
                      setEditTaxId(e.target.value);
                      if (editErrors.editTaxId) setEditErrors({ ...editErrors, editTaxId: "" });
                    }}
                    className={`w-full px-3 py-2 border rounded-lg transition-colors ${
                      !isAdmin
                        ? "bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed"
                        : editErrors.editTaxId
                        ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                        : "bg-slate-50 border-slate-200 focus:bg-white"
                    }`}
                  />
                  {!isAdmin && (
                    <p className="text-[10px] text-slate-400 mt-1">Only Admin can edit Tax ID</p>
                  )}
                  {editErrors.editTaxId && (
                    <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                      <AlertCircle className="w-3 h-3 flex-shrink-0" />
                      <span>{editErrors.editTaxId}</span>
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Billing Email *</label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => {
                    setEditEmail(e.target.value);
                    if (editErrors.editEmail) setEditErrors({ ...editErrors, editEmail: "" });
                  }}
                  className={`w-full px-3 py-2 border rounded-lg transition-colors ${
                    editErrors.editEmail
                      ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                      : "bg-slate-50 border-slate-200 focus:bg-white"
                  }`}
                />
                {editErrors.editEmail && (
                  <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                    <span>{editErrors.editEmail}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Country</label>
                  <select
                    value={editCountry}
                    onChange={(e) => {
                      setEditCountry(e.target.value);
                      setEditState("");
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    placeholder="e.g. Seattle"
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">State / Province</label>
                  {editCountry === "USA" ? (
                    <select
                      value={editState}
                      onChange={(e) => setEditState(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value="">Select state</option>
                      {US_STATES.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder="Province / Region"
                      value={editState}
                      onChange={(e) => setEditState(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  )}
                </div>
              </div>

              {editStatus === "inactive" &&
                vendorToEdit.status !== "inactive" &&
                (vendorToEdit.openInvoiceCount || 0) > 0 && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                    <span>
                      This vendor has <strong>{vendorToEdit.openInvoiceCount}</strong> open invoice
                      {(vendorToEdit.openInvoiceCount || 0) > 1 ? "s" : ""}. Deactivating will block
                      new invoice uploads and approvals.
                    </span>
                  </div>
                )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Terms</label>
                  <select
                    value={editPaymentTerms}
                    onChange={(e) => setEditPaymentTerms(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="Net 15">Net 15</option>
                    <option value="Net 30">Net 30</option>
                    <option value="Net 60">Net 60</option>
                    <option value="Due on Receipt">Due on Receipt</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vendor Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as "active" | "inactive")}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t mt-4">
                <button
                  type="button"
                  onClick={() => setVendorToEdit(null)}
                  className="px-3.5 py-2 border rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="px-4 py-2 bg-slate-800 text-white rounded-lg font-semibold hover:bg-slate-700 disabled:opacity-50 transition-colors flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{updating ? "Saving..." : "Save Changes"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deactivate Warning Modal */}
      {vendorToDeactivate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Deactivate Vendor?</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  <strong className="text-slate-900">{vendorToDeactivate.name}</strong> has{" "}
                  <strong className="text-amber-700">
                    {vendorToDeactivate.openInvoiceCount} open invoice
                    {(vendorToDeactivate.openInvoiceCount || 0) > 1 ? "s" : ""}
                  </strong>
                  . Deactivating will block new invoice uploads and approvals for this vendor.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setVendorToDeactivate(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deactivating}
                onClick={confirmDeactivateVendor}
                className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors shadow-xs disabled:opacity-50"
              >
                {deactivating ? "Deactivating..." : "Deactivate Vendor"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Vendor Detail Modal (Invoices & Purchase Orders) */}
      {selectedVendor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in"
          onClick={() => setSelectedVendor(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-5 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{selectedVendor.name}</h3>
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 border text-slate-700">
                      {selectedVendor.vendorCode}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        (selectedVendor.status || "active") === "active"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      {(selectedVendor.status || "active") === "active" ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tax ID: {selectedVendor.taxId} • {selectedVendor.email} •{" "}
                    {selectedVendor.paymentTerms}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVendor(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                  Total Spend
                </span>
                <span className="text-sm font-bold text-slate-900">
                  {formatCurrency(selectedVendor.totalSpend)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                  Outstanding
                </span>
                <span className="text-sm font-bold text-amber-700">
                  {formatCurrency(selectedVendor.outstandingBalance || 0)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                  Overdue
                </span>
                <span className="text-sm font-bold text-rose-600">
                  {formatCurrency(selectedVendor.overdueBalance || 0)}
                </span>
              </div>
            </div>

            {loadingDetail ? (
              <div className="space-y-3 py-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Invoices ({detailInvoices.length})</span>
                  </h4>
                  {detailInvoices.length === 0 ? (
                    <p className="text-xs text-slate-400 bg-slate-50 rounded-lg p-3 border border-slate-100">
                      No invoices recorded for this vendor.
                    </p>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Invoice #</th>
                            <th className="px-3 py-2">Date</th>
                            <th className="px-3 py-2">Status</th>
                            <th className="px-3 py-2 text-right">Amount</th>
                            <th className="px-3 py-2 text-right">View</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detailInvoices.map((inv) => (
                            <tr key={inv._id} className="hover:bg-slate-50/80">
                              <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                                {inv.invoiceNumber}
                              </td>
                              <td className="px-3 py-2 text-slate-500">
                                {formatDate(inv.invoiceDate)}
                              </td>
                              <td className="px-3 py-2 capitalize font-medium text-slate-700">
                                {inv.status.replace("_", " ")}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold text-slate-900">
                                {formatCurrency(inv.totalAmount)}
                              </td>
                              <td className="px-3 py-2 text-right">
                                <Link
                                  href={`/invoices/${inv._id}`}
                                  className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-semibold"
                                >
                                  <span>Open</span>
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Purchase Orders ({detailPOs.length})</span>
                  </h4>
                  {detailPOs.length === 0 ? (
                    <p className="text-xs text-slate-400 bg-slate-50 rounded-lg p-3 border border-slate-100">
                      No purchase orders linked to this vendor.
                    </p>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">PO #</th>
                            <th className="px-3 py-2">Order Date</th>
                            <th className="px-3 py-2">Status</th>
                            <th className="px-3 py-2 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detailPOs.map((po) => (
                            <tr key={po._id} className="hover:bg-slate-50/80">
                              <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                                {po.poNumber}
                              </td>
                              <td className="px-3 py-2 text-slate-500">
                                {formatDate(po.orderDate)}
                              </td>
                              <td className="px-3 py-2 capitalize font-medium text-slate-700">
                                {po.status.replace("_", " ")}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold text-slate-900">
                                {formatCurrency(po.totalAmount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Modal */}
      {vendorToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Vendor?</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Are you sure you want to delete{" "}
                  <strong className="text-slate-800">{vendorToDelete.name}</strong> (
                  <span className="font-mono">{vendorToDelete.vendorCode}</span>)? This will remove
                  the vendor from your accounting directory.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Reason for deletion (optional)
              </label>
              <input
                type="text"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="e.g. Duplicate test vendor or inactive supplier"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setVendorToDelete(null);
                  setDeleteReason("");
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteVendor}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? "Deleting..." : "Delete Vendor"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
