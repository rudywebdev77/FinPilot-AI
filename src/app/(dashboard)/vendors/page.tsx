"use client";

import React, { useState, useEffect } from "react";
import { Topbar } from "@/components/layout/Topbar";
import {
  Building2,
  Search,
  Plus,
  Mail,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Trash2,
  X,
  Save,
  Power,
  SlidersHorizontal,
  Phone,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { IVendor } from "@/types";
import { useToast } from "@/components/ui/Toast";
import { fetchWithClientCache, invalidateClientCache } from "@/lib/clientCache";

export default function VendorsPage() {
  const { toast } = useToast();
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
  const [editPaymentTerms, setEditPaymentTerms] = useState("Net 30");
  const [editStatus, setEditStatus] = useState<"active" | "inactive">("active");
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  // Delete Confirmation Modal state
  const [vendorToDelete, setVendorToDelete] = useState<IVendor | null>(null);
  const [deleting, setDeleting] = useState(false);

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
      errors.vendorCode = "Vendor code is required (e.g. CSH-009).";
    }
    if (!taxId.trim() || taxId.trim().length < 4) {
      errors.taxId = "Valid Tax ID / EIN is required (e.g. 12-3456789).";
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim() || !emailRegex.test(email.trim())) {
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
    if (!editVendorCode.trim() || editVendorCode.trim().length < 2) {
      errors.editVendorCode = "Vendor code is required.";
    }
    if (!editTaxId.trim() || editTaxId.trim().length < 4) {
      errors.editTaxId = "Valid Tax ID / EIN is required.";
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!editEmail.trim() || !emailRegex.test(editEmail.trim())) {
      errors.editEmail = "Please enter a valid billing email address.";
    }
    setEditErrors(errors);
    return Object.keys(errors).length === 0;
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
            country: "USA",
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
        setPaymentTerms("Net 30");
        setFormErrors({});
        invalidateClientCache("/api/vendors");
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
      const res = await fetch(`/api/vendors/${vendorToEdit._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          vendorCode: editVendorCode.trim().toUpperCase(),
          taxId: editTaxId.trim(),
          email: editEmail.trim().toLowerCase(),
          paymentTerms: editPaymentTerms,
          status: editStatus,
          address: {
            ...vendorToEdit.address,
            city: editCity.trim(),
            state: editState.trim(),
          },
        }),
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

  // Quick Toggle Active / Inactive
  const handleToggleStatus = async (v: IVendor) => {
    const newStatus = v.status === "inactive" ? "active" : "inactive";
    // Optimistic UI update
    setVendors((prev) =>
      prev.map((item) => (item._id === v._id ? { ...item, status: newStatus as any } : item))
    );

    try {
      const res = await fetch(`/api/vendors/${v._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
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
        toast.error("Status Update Failed", "Could not change vendor status.");
      }
    } catch (err: any) {
      fetchVendors();
      toast.error("Error", err.message || "Failed to update vendor status.");
    }
  };

  // Delete Vendor
  const handleDeleteVendor = async () => {
    if (!vendorToDelete) return;

    setDeleting(true);
    try {
      const res = await fetch(`/api/vendors/${vendorToDelete._id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(
          "Vendor Deleted",
          `${vendorToDelete.name} has been removed from directory.`
        );
        setVendorToDelete(null);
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
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors flex-shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Vendor</span>
            </button>
          </div>
        </div>

        {/* Vendors Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {loading ? (
            <div className="col-span-3 text-center py-16 text-slate-400 text-xs">
              Loading vendors...
            </div>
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

              return (
                <div
                  key={v._id}
                  className={`bg-white rounded-2xl border p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between relative group ${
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
                            {/* Clickable Status Badge */}
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(v)}
                              title={isActive ? "Click to set Inactive" : "Click to set Active"}
                              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border transition-all cursor-pointer ${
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

                      {/* Action Buttons: Edit & Delete */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(v)}
                          title="Edit Vendor"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {hasRecords ? (
                          <span
                            className="relative group/del inline-flex"
                            title="Has invoices, deactivate instead"
                          >
                            <button
                              type="button"
                              disabled
                              aria-label="Has invoices, deactivate instead"
                              className="p-1.5 rounded-lg text-slate-300 cursor-not-allowed opacity-60"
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
                          <button
                            type="button"
                            onClick={() => setVendorToDelete(v)}
                            title="Delete Vendor"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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
                            {v.address.city}, {v.address.state || "USA"}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">
                        Payment Terms
                      </span>
                      <span className="font-semibold text-slate-800">{v.paymentTerms}</span>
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

              <div className="grid grid-cols-2 gap-2">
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
                  <input
                    type="text"
                    placeholder="e.g. WA"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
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
                  <label className="block font-semibold text-slate-700 mb-1">Vendor Code *</label>
                  <input
                    type="text"
                    value={editVendorCode}
                    onChange={(e) => {
                      setEditVendorCode(e.target.value);
                      if (editErrors.editVendorCode)
                        setEditErrors({ ...editErrors, editVendorCode: "" });
                    }}
                    className={`w-full px-3 py-2 border rounded-lg uppercase transition-colors ${
                      editErrors.editVendorCode
                        ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                        : "bg-slate-50 border-slate-200 focus:bg-white"
                    }`}
                  />
                  {editErrors.editVendorCode && (
                    <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                      <AlertCircle className="w-3 h-3 flex-shrink-0" />
                      <span>{editErrors.editVendorCode}</span>
                    </p>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tax ID / EIN *</label>
                  <input
                    type="text"
                    value={editTaxId}
                    onChange={(e) => {
                      setEditTaxId(e.target.value);
                      if (editErrors.editTaxId) setEditErrors({ ...editErrors, editTaxId: "" });
                    }}
                    className={`w-full px-3 py-2 border rounded-lg transition-colors ${
                      editErrors.editTaxId
                        ? "bg-rose-50/40 border-rose-400 focus:ring-rose-400"
                        : "bg-slate-50 border-slate-200 focus:bg-white"
                    }`}
                  />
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

              <div className="grid grid-cols-2 gap-2">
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
                  <label className="block font-semibold text-slate-700 mb-1">State</label>
                  <input
                    type="text"
                    placeholder="e.g. WA"
                    value={editState}
                    onChange={(e) => setEditState(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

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

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setVendorToDelete(null)}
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
