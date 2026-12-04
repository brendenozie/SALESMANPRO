"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  CubeIcon as PackageIcon,
  PlusIcon as Plus,
  PencilSquareIcon as Edit2,
  TrashIcon as Trash2,
  CheckCircleIcon as CheckCircle2,
  TicketIcon as Ticket,
  ChartBarIcon as BarChart3,
  MagnifyingGlassIcon as Search,
  ArrowPathIcon as RefreshCw,
  XMarkIcon as X,
  SparklesIcon as Sparkles,
  Square3Stack3DIcon as Layers,
  CalendarIcon as Calendar,
  ShieldCheckIcon as ShieldCheck,
  DocumentDuplicateIcon,
  PhotoIcon,
  QrCodeIcon,
} from "@heroicons/react/24/outline";
import MediaUploadGateway, { UploadedMediaItem } from "@/components/media/MediaUploadGateway";

const PACKAGE_TYPES = [
  { value: "PRODUCT_BUNDLE", label: "Product Bundle" },
  { value: "SERVICE_PACKAGE", label: "Service Package" },
  { value: "BOOKING_PACKAGE", label: "Booking / Experience Package" },
  { value: "PREPAID_PACK", label: "Prepaid Session / Credit Pack" },
  { value: "SUBSCRIPTION", label: "Subscription / Membership" },
  { value: "TIERED_PACKAGE", label: "Tiered Package (Basic / Pro)" },
  { value: "DIGITAL_PACKAGE", label: "Digital / Course Bundle" },
  { value: "HYBRID", label: "Hybrid Package" },
];

const INVENTORY_MODES = [
  { value: "DEDUCT_COMPONENTS", label: "Deduct Component Stock" },
  { value: "DEDUCT_PACKAGE_STOCK", label: "Deduct Package Stock" },
  { value: "HYBRID", label: "Hybrid (Both)" },
  { value: "NONE", label: "No Physical Stock (Service/Digital)" },
];

const COMPONENT_TYPES = ["PRODUCT", "SERVICE", "DIGITAL_ASSET", "COURSE", "TOUR_PACKAGE", "MEMBERSHIP_PLAN", "CUSTOM"];

export default function PackagesManagerClient({
  slug,
  companyId,
  companyName,
  defaultCurrency = "KES",
}: {
  slug: string;
  companyId: string;
  companyName?: string;
  defaultCurrency?: string;
}) {
  const [activeTab, setActiveTab] = useState<"catalog" | "entitlements" | "analytics">("catalog");
  const [packages, setPackages] = useState<any[]>([]);
  const [catalogItems, setCatalogItems] = useState<any[]>([]);
  const [componentSearchMap, setComponentSearchMap] = useState<Record<number, string>>({});
  const [componentFilterMap, setComponentFilterMap] = useState<Record<number, "ALL" | "SERVICE" | "PRODUCT" | "MARKETPLACE">>({});
  const [analytics, setAnalytics] = useState<any>(null);
  const [renewalPulse, setRenewalPulse] = useState<any>(null);
  const [renewalRunning, setRenewalRunning] = useState(false);
  const [lastRenewalRun, setLastRenewalRun] = useState<any>(null);
  const [entitlements, setEntitlements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [entSearch, setEntSearch] = useState("");
  const [voucherLookup, setVoucherLookup] = useState("");
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<any>({
    name: "",
    shortDescription: "",
    description: "",
    images: [] as string[],
    packageType: "PRODUCT_BUNDLE",
    basePrice: 0,
    compareAtPrice: "",
    currency: "KES",
    durationLabel: "",
    validityDays: 90,
    inventoryMode: "DEDUCT_COMPONENTS",
    packageStock: "",
    fulfillmentType: "DELIVERY",
    bookingRequired: false,
    subscriptionInterval: "",
    isPublished: true,
    isFeatured: false,
    showOnGhuba: false,
    inclusionsText: "",
    exclusionsText: "",
    terms: "",
    cancellationPolicy: "",
    tiers: [] as any[],
    components: [] as any[],
    addons: [] as any[],
  });

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        companyId,
        analytics: "true",
        includeCatalog: "true",
        search,
      });
      const res = await fetch(`/api/admin/store-packages?${qs.toString()}`);
      const json = await res.json();
      if (json.success && json.data) {
        setPackages(json.data.packages || []);
        setAnalytics(json.data.analytics || null);
        setCatalogItems(json.data.catalogItems || []);
      }
    } catch {
      showToast("error", "Failed to load packages");
    } finally {
      setLoading(false);
    }
  }, [companyId, search]);

  const loadRenewalPulse = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/store-packages/renewals?companyId=${encodeURIComponent(companyId)}`);
      const json = await res.json();
      if (json.success && json.data) {
        setRenewalPulse(json.data);
      }
    } catch {
      // Non-fatal
    }
  }, [companyId]);

  const handleRunRenewals = async (dryRun: boolean) => {
    setRenewalRunning(true);
    try {
      const res = await fetch(`/api/admin/store-packages/renewals?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Renewal run failed");
      setLastRenewalRun({ ...json.data, dryRun });
      showToast(
        "success",
        dryRun
          ? `Dry run: ${json.data.renewalsProcessed} renewal(s), ${json.data.expiredPackages} expiry(s), ${json.data.expiryRemindersSent} reminder(s).`
          : `Processed ${json.data.renewalsProcessed} renewal(s), ${json.data.expiredPackages} expired, ${json.data.expiryRemindersSent} reminder(s) sent.`,
      );
      if (!dryRun) {
        await Promise.all([loadRenewalPulse(), loadCatalog()]);
      }
    } catch (err: any) {
      showToast("error", err?.message || "Failed to run package renewals");
    } finally {
      setRenewalRunning(false);
    }
  };

  const loadEntitlements = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ companyId, search: entSearch });
      const res = await fetch(`/api/admin/store-packages/entitlements?${qs.toString()}`);
      const json = await res.json();
      if (json.success) setEntitlements(json.data || []);
    } catch {
      showToast("error", "Failed to load customer entitlements");
    }
  }, [companyId, entSearch]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (activeTab === "entitlements") loadEntitlements();
    if (activeTab === "analytics") loadRenewalPulse();
  }, [activeTab, loadEntitlements, loadRenewalPulse]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      name: "",
      shortDescription: "",
      description: "",
      images: [],
      packageType: "PRODUCT_BUNDLE",
      basePrice: 0,
      compareAtPrice: "",
      currency: "KES",
      durationLabel: "",
      validityDays: 90,
      inventoryMode: "DEDUCT_COMPONENTS",
      packageStock: "",
      fulfillmentType: "DELIVERY",
      bookingRequired: false,
      subscriptionInterval: "",
      isPublished: true,
      isFeatured: false,
      showOnGhuba: false,
      inclusionsText: "",
      exclusionsText: "",
      terms: "",
      cancellationPolicy: "",
      tiers: [],
      components: [{ title: "", componentType: "PRODUCT", quantity: 1, unitValue: 0 }],
      addons: [],
    });
    setShowModal(true);
  };

  const openEditModal = (pkg: any) => {
    setEditingId(pkg.id);
    setForm({
      name: pkg.name || "",
      shortDescription: pkg.shortDescription || "",
      description: pkg.description || "",
      images: Array.isArray(pkg.images) ? pkg.images : [],
      packageType: pkg.packageType || "PRODUCT_BUNDLE",
      basePrice: pkg.basePrice ?? 0,
      compareAtPrice: pkg.compareAtPrice ?? "",
      currency: pkg.currency || "KES",
      durationLabel: pkg.durationLabel || "",
      validityDays: pkg.validityDays ?? "",
      inventoryMode: pkg.inventoryMode || "DEDUCT_COMPONENTS",
      packageStock: pkg.packageStock ?? "",
      fulfillmentType: pkg.fulfillmentType || "DELIVERY",
      bookingRequired: Boolean(pkg.bookingRequired),
      subscriptionInterval: pkg.subscriptionInterval || "",
      isPublished: Boolean(pkg.isPublished),
      isFeatured: Boolean(pkg.isFeatured),
      showOnGhuba: Boolean(pkg.showOnGhuba),
      inclusionsText: (pkg.inclusions || []).join("\n"),
      exclusionsText: (pkg.exclusions || []).join("\n"),
      terms: pkg.terms || "",
      cancellationPolicy: pkg.cancellationPolicy || "",
      tiers: pkg.tiers || [],
      components: pkg.components || [],
      addons: pkg.addons || [],
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        companyId,
        basePrice: Number(form.basePrice) || 0,
        compareAtPrice: form.compareAtPrice !== "" ? Number(form.compareAtPrice) : null,
        validityDays: form.validityDays !== "" ? Number(form.validityDays) : null,
        packageStock: form.packageStock !== "" ? Number(form.packageStock) : null,
        inclusions: form.inclusionsText
          .split("\n")
          .map((s: string) => s.trim())
          .filter(Boolean),
        exclusions: form.exclusionsText
          .split("\n")
          .map((s: string) => s.trim())
          .filter(Boolean),
        components: (form.components || []).filter((c: any) => c.title?.trim()),
        tiers: (form.tiers || []).filter((t: any) => t.name?.trim()),
        addons: (form.addons || []).filter((a: any) => a.title?.trim()),
      };

      const url = editingId
        ? `/api/admin/store-packages/${editingId}?companyId=${encodeURIComponent(companyId)}`
        : `/api/admin/store-packages?companyId=${encodeURIComponent(companyId)}`;
      const method = editingId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to save package");
      }
      showToast("success", editingId ? "Package updated successfully" : "Package created successfully");
      setShowModal(false);
      loadCatalog();
    } catch (err: any) {
      showToast("error", err?.message || "Failed to save package");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete or archive this package?")) return;
    try {
      const res = await fetch(`/api/admin/store-packages/${id}?companyId=${encodeURIComponent(companyId)}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      showToast("success", json.data?.archived ? "Package archived (has active purchases)" : "Package deleted");
      loadCatalog();
    } catch (err: any) {
      showToast("error", err?.message || "Delete failed");
    }
  };

  const handleTogglePublish = async (pkg: any) => {
    try {
      const nextPublished = !pkg.isPublished;
      const res = await fetch(`/api/admin/store-packages/${pkg.id}?companyId=${encodeURIComponent(companyId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          isPublished: nextPublished,
          status: nextPublished ? "ACTIVE" : "DRAFT",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      showToast("success", nextPublished ? `"${pkg.name}" published live` : `"${pkg.name}" moved to Draft`);
      loadCatalog();
    } catch (err: any) {
      showToast("error", err?.message || "Toggle failed");
    }
  };

  const handleDuplicate = async (pkg: any) => {
    try {
      const res = await fetch(`/api/admin/store-packages?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          name: `${pkg.name} (Copy)`,
          shortDescription: pkg.shortDescription,
          description: pkg.description,
          images: pkg.images || [],
          packageType: pkg.packageType,
          basePrice: pkg.basePrice,
          compareAtPrice: pkg.compareAtPrice,
          currency: pkg.currency || defaultCurrency,
          durationLabel: pkg.durationLabel,
          validityDays: pkg.validityDays,
          inventoryMode: pkg.inventoryMode,
          packageStock: pkg.packageStock,
          fulfillmentType: pkg.fulfillmentType,
          bookingRequired: pkg.bookingRequired,
          subscriptionInterval: pkg.subscriptionInterval,
          inclusions: pkg.inclusions || [],
          exclusions: pkg.exclusions || [],
          terms: pkg.terms,
          cancellationPolicy: pkg.cancellationPolicy,
          isPublished: false,
          status: "DRAFT",
          components: (pkg.components || []).map((c: any) => ({
            title: c.title,
            componentType: c.componentType,
            marketplaceListingId: c.marketplaceListingId,
            productId: c.productId,
            serviceId: c.serviceId,
            quantity: c.quantity,
            unitValue: c.unitValue,
          })),
          tiers: (pkg.tiers || []).map((t: any) => ({
            name: t.name,
            badge: t.badge,
            description: t.description,
            price: t.price,
            compareAtPrice: t.compareAtPrice,
            isPopular: t.isPopular,
            features: t.features || [],
          })),
          addons: (pkg.addons || []).map((a: any) => ({
            title: a.title,
            description: a.description,
            price: a.price,
            maxQuantity: a.maxQuantity,
            isActive: a.isActive,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      showToast("success", `Cloned "${pkg.name}" as Draft`);
      loadCatalog();
    } catch (err: any) {
      showToast("error", err?.message || "Duplicate failed");
    }
  };

  const handleVoucherLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = voucherLookup.trim().toUpperCase();
    if (!code) {
      loadEntitlements();
      return;
    }
    try {
      const qs = new URLSearchParams({ companyId, voucherCode: code });
      const res = await fetch(`/api/admin/store-packages/entitlements?${qs.toString()}`);
      const json = await res.json();
      if (json.success) {
        setEntitlements(json.data || []);
        if ((json.data || []).length === 0) {
          showToast("error", `No package found for voucher ${code}`);
        }
      }
    } catch {
      showToast("error", "Voucher lookup failed");
    }
  };

  const handleRedeem = async (customerPackageId: string, entitlementId: string) => {
    const notes = prompt("Optional redemption note (e.g. session completed by staff):") || "";
    try {
      const res = await fetch(`/api/admin/store-packages/entitlements?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, customerPackageId, entitlementId, unitsUsed: 1, notes }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      showToast("success", "1 unit redeemed successfully");
      loadEntitlements();
    } catch (err: any) {
      showToast("error", err?.message || "Redemption failed");
    }
  };

  const handleRevoke = async (customerPackageId: string, action: "CANCEL" | "REFUND") => {
    const reason = prompt(`Enter reason for ${action.toLowerCase()}:`) || `${action} by admin`;
    try {
      const res = await fetch(`/api/admin/store-packages/entitlements?companyId=${encodeURIComponent(companyId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, customerPackageId, action, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      showToast("success", `Package ${action.toLowerCase()} processed`);
      loadEntitlements();
    } catch (err: any) {
      showToast("error", err?.message || "Action failed");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 md:p-8">
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${
            toast.type === "success"
              ? "bg-emerald-600 text-white"
              : "bg-rose-600 text-white"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2.5">
              <PackageIcon className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
              Packages, Bundles &amp; Entitlements
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Unified management for product bundles, service packages, tiered plans, prepaid packs, and customer redemptions.
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await fetch(`/api/admin/store-packages?companyId=${encodeURIComponent(companyId)}`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ companyId, action: "SYNC_FROM_PRICING_TIERS" }),
                  });
                  const json = await res.json();
                  if (!res.ok || !json.success) throw new Error(json.message);
                  const d = json.data || {};
                  showToast(
                    "success",
                    `Synced wizard packages (${d.created || 0} created, ${d.updated || 0} updated, ${d.matchedComponents || 0} matched to catalog)`,
                  );
                  loadCatalog();
                } catch (err: any) {
                  showToast("error", err?.message || "Sync failed");
                }
              }}
              className="px-4 py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-sm font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition"
            >
              Sync Store Wizard Packages
            </button>
            <a
              href={`/site/${slug}/packages`}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              View Storefront Packages
            </a>
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              Create Package
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
          {[
            { id: "catalog", label: "Package Catalog", icon: Layers },
            { id: "entitlements", label: "Customer Entitlements & Redemptions", icon: Ticket },
            { id: "analytics", label: "Sales & Utilization Analytics", icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
                  active
                    ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: CATALOG */}
        {activeTab === "catalog" && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search packages..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <button
                onClick={loadCatalog}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {loading ? (
              <div className="p-12 text-center text-slate-500">Loading packages...</div>
            ) : packages.length === 0 ? (
              <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                <PackageIcon className="w-10 h-10 mx-auto text-slate-400 mb-3" />
                <h3 className="font-semibold text-lg">No packages yet</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-4">
                  Create your first product bundle, service plan, prepaid pack, or tiered package.
                </p>
                <button
                  onClick={openCreateModal}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium"
                >
                  Create Package
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {packages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between shadow-sm hover:shadow-md transition"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                          {pkg.packageType.replace(/_/g, " ")}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            pkg.isPublished
                              ? "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {pkg.isPublished ? "Published" : "Draft"}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold mt-3">{pkg.name}</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                        {pkg.shortDescription || pkg.description || "No description"}
                      </p>
                      <div className="mt-4 flex items-baseline gap-2">
                        <span className="text-xl font-bold text-indigo-600 dark:text-indigo-400">
                          {pkg.currency || "KES"} {Number(pkg.basePrice || 0).toLocaleString()}
                        </span>
                        {pkg.compareAtPrice && pkg.compareAtPrice > pkg.basePrice && (
                          <span className="text-sm line-through text-slate-400">
                            {pkg.currency || "KES"} {Number(pkg.compareAtPrice).toLocaleString()}
                          </span>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{pkg.components?.length || 0} components</span>
                        <span>•</span>
                        <span>{pkg.tiers?.length || 0} tiers</span>
                        <span>•</span>
                        <span>{pkg.addons?.length || 0} add-ons</span>
                        <span>•</span>
                        <span>{pkg._count?.customerPackages || 0} sold</span>
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleTogglePublish(pkg)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                          pkg.isPublished
                            ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-700"
                        }`}
                      >
                        {pkg.isPublished ? "Unpublish" : "Publish Live"}
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicate(pkg)}
                          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Duplicate Package"
                        >
                          <DocumentDuplicateIcon className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(pkg)}
                          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Edit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(pkg.id)}
                          className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          title="Delete / Archive"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ENTITLEMENTS & STAFF REDEMPTIONS */}
        {activeTab === "entitlements" && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row gap-3">
              <form onSubmit={handleVoucherLookup} className="flex items-center gap-2 flex-1 max-w-md">
                <div className="relative flex-1">
                  <QrCodeIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-indigo-500" />
                  <input
                    value={voucherLookup}
                    onChange={(e) => setVoucherLookup(e.target.value.toUpperCase())}
                    placeholder="Scan / enter voucher code (e.g. PKG-A1B2C3D4)..."
                    className="w-full pl-9 pr-4 py-2 rounded-xl border-2 border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-sm font-mono uppercase"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shrink-0"
                >
                  Lookup
                </button>
              </form>
              <div className="flex items-center gap-2 flex-1">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    value={entSearch}
                    onChange={(e) => setEntSearch(e.target.value)}
                    placeholder="Or search by customer name, email, phone..."
                    className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVoucherLookup("");
                    loadEntitlements();
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-medium"
                >
                  Search
                </button>
              </div>
            </div>

            {entitlements.length === 0 ? (
              <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-500">
                No purchased customer packages found.
              </div>
            ) : (
              <div className="space-y-4">
                {entitlements.map((cp) => (
                  <div
                    key={cp.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                            {cp.voucherCode}
                          </span>
                          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">
                            {cp.status}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold mt-1.5">
                          {cp.packageName} {cp.tierName ? `(${cp.tierName})` : ""}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Customer: {cp.customerName || cp.customerEmail || "Guest"} • Paid: {cp.currency} {cp.totalPaid}
                          {cp.expiresAt ? ` • Expires: ${new Date(cp.expiresAt).toLocaleDateString()}` : ""}
                        </p>
                      </div>
                      {["ACTIVE", "PARTIALLY_REDEEMED"].includes(cp.status) && (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleRevoke(cp.id, "CANCEL")}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleRevoke(cp.id, "REFUND")}
                            className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-medium hover:bg-rose-100"
                          >
                            Proportional Refund
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {(cp.entitlements || []).map((ent: any) => (
                        <div
                          key={ent.id}
                          className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-semibold">{ent.title}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Remaining: <strong>{ent.remainingUnits}</strong> / {ent.totalUnits} ({ent.status})
                            </p>
                          </div>
                          <button
                            disabled={
                              ent.remainingUnits <= 0 ||
                              ent.status !== "ACTIVE" ||
                              !["ACTIVE", "PARTIALLY_REDEEMED"].includes(cp.status)
                            }
                            onClick={() => handleRedeem(cp.id, ent.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold transition"
                          >
                            Redeem 1
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ANALYTICS */}
        {activeTab === "analytics" && analytics && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: "Total Packages Sold", value: analytics.totalSold, icon: PackageIcon },
                { label: "Net Package Revenue", value: `${defaultCurrency} ${Number(analytics.netRevenue || 0).toLocaleString()}`, icon: Sparkles },
                { label: "Active Customer Entitlements", value: analytics.activeEntitlements, icon: ShieldCheck },
                { label: "Redemption Utilization", value: `${analytics.utilizationRate}% (${analytics.totalRedemptions} uses)`, icon: CheckCircle2 },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5"
                  >
                    <Icon className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mb-2" />
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{stat.label}</p>
                    <p className="text-2xl font-bold mt-1">{stat.value}</p>
                  </div>
                );
              })}
            </div>

            {/* Automated Renewals & Expiry Pulse */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold flex items-center gap-2">
                    <RefreshCw className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    Automated Renewals &amp; Expiry Pulse
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Self-hosted daily worker runs automatically at 02:00 UTC via PM2 core-workers. Preview or trigger a sweep anytime.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    disabled={renewalRunning}
                    onClick={() => handleRunRenewals(true)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition"
                  >
                    {renewalRunning ? "Running..." : "Preview Dry Run"}
                  </button>
                  <button
                    type="button"
                    disabled={renewalRunning}
                    onClick={() => handleRunRenewals(false)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50 transition"
                  >
                    {renewalRunning ? "Processing..." : "Run Renewals Now"}
                  </button>
                </div>
              </div>

              {renewalPulse && (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {[
                    { label: "Due Subscriptions Now", value: renewalPulse.dueSubscriptionsCount, tone: "text-indigo-600 dark:text-indigo-400" },
                    { label: "Upcoming Renewals (7d)", value: renewalPulse.upcomingRenewals7dCount, tone: "text-sky-600 dark:text-sky-400" },
                    { label: "Expiring Soon (7d)", value: renewalPulse.expiringSoon7dCount, tone: "text-amber-600 dark:text-amber-400" },
                    { label: "Pending Renewal Invoices", value: renewalPulse.pendingRenewalOrdersCount, tone: "text-emerald-600 dark:text-emerald-400" },
                    { label: "Elapsed Needing Sweep", value: renewalPulse.expiredNeedingSweepCount, tone: "text-rose-600 dark:text-rose-400" },
                  ].map((m) => (
                    <div key={m.label} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 border border-slate-100 dark:border-slate-800">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{m.label}</p>
                      <p className={`text-xl font-bold mt-1 ${m.tone}`}>{m.value}</p>
                    </div>
                  ))}
                </div>
              )}

              {lastRenewalRun && (
                <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 p-4 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium text-indigo-900 dark:text-indigo-200">
                    <span className="font-bold uppercase mr-2">
                      {lastRenewalRun.dryRun ? "Dry-Run Preview:" : "Completed Run:"}
                    </span>
                    {lastRenewalRun.renewalsProcessed} renewal(s) queued · {lastRenewalRun.expiredPackages} package(s) expired ·{" "}
                    {lastRenewalRun.expiryRemindersSent} reminder(s) · {lastRenewalRun.skippedAlreadyProcessed} skipped
                  </div>
                  <span className="text-indigo-600 dark:text-indigo-400 font-mono">
                    {lastRenewalRun.durationMs}ms
                  </span>
                </div>
              )}

              {renewalPulse?.recentLogs?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Recent Renewal &amp; Expiry Activity
                  </p>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-100 dark:border-slate-800 overflow-hidden">
                    {renewalPulse.recentLogs.map((log: any) => (
                      <div key={log.id} className="px-4 py-2.5 flex items-center justify-between text-xs bg-slate-50/40 dark:bg-slate-900">
                        <div className="flex items-center gap-2.5">
                          <span className="px-2 py-0.5 rounded-md font-semibold bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {log.action.replace(/_/g, " ")}
                          </span>
                          <span className="text-slate-500 font-mono truncate max-w-[180px]">
                            {log.customerPackageId}
                          </span>
                        </div>
                        <span className="text-slate-400">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* CREATE / EDIT MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-xl font-bold">{editingId ? "Edit Package" : "Create New Package"}</h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold uppercase text-slate-500">Package Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Premium Wellness Package"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-slate-500">Package Type *</label>
                <select
                  value={form.packageType}
                  onChange={(e) => setForm({ ...form, packageType: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {PACKAGE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-slate-500">Selling Price ({form.currency}) *</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={form.basePrice}
                  onChange={(e) => setForm({ ...form, basePrice: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-slate-500">Original / Compare-At Price</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.compareAtPrice}
                  onChange={(e) => setForm({ ...form, compareAtPrice: e.target.value })}
                  placeholder="Optional savings anchor"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-slate-500">Inventory Mode</label>
                <select
                  value={form.inventoryMode}
                  onChange={(e) => setForm({ ...form, inventoryMode: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {INVENTORY_MODES.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-slate-500">Validity (Days from Purchase)</label>
                <input
                  type="number"
                  min={1}
                  value={form.validityDays}
                  onChange={(e) => setForm({ ...form, validityDays: e.target.value })}
                  placeholder="e.g. 90"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase text-slate-500">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>

            {/* Cover Images — SalesmanPro Store Media Upload + Existing Previews */}
            <div className="space-y-3 p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
              <label className="text-xs font-semibold uppercase text-slate-500 flex items-center gap-1.5">
                <PhotoIcon className="w-4 h-4 text-indigo-500" />
                Package Images (Storefront &amp; Ghuba Cover)
              </label>

              {Array.isArray(form.images) && form.images.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {form.images.map((url: string, idx: number) => (
                    <div key={`${url}-${idx}`} className="relative w-20 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 group">
                      <img src={url} alt={`Cover ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setForm({ ...form, images: (form.images || []).filter((_: string, i: number) => i !== idx) })
                        }
                        className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/70 text-white"
                        title="Remove image"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <MediaUploadGateway
                companyId={companyId}
                mediaType="image"
                maxFiles={6}
                onMediaChanged={(items: UploadedMediaItem[]) => {
                  const uploadedUrls = items.map((i) => i.url).filter(Boolean);
                  if (uploadedUrls.length === 0) return;
                  setForm((prev: any) => {
                    const existing: string[] = Array.isArray(prev.images) ? prev.images : [];
                    const merged = Array.from(new Set([...existing, ...uploadedUrls]));
                    return { ...prev, images: merged };
                  });
                }}
              />

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Or paste an external image URL (https://...) and click Add"
                  className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = imageUrlInput.trim();
                    if (!trimmed) return;
                    setForm((prev: any) => ({
                      ...prev,
                      images: Array.from(new Set([...(prev.images || []), trimmed])),
                    }));
                    setImageUrlInput("");
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
                >
                  Add URL
                </button>
              </div>
            </div>

            {/* Components */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase text-slate-500">Included Components (Products / Services / Sessions)</label>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      components: [...form.components, { title: "", componentType: "SERVICE", quantity: 1, unitValue: 0 }],
                    })
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  + Add Component
                </button>
              </div>
              {form.components.map((comp: any, idx: number) => {
                const searchVal = componentSearchMap[idx] || "";
                const sourceFilter = componentFilterMap[idx] || "ALL";
                const matchedItem = catalogItems.find(
                  (ci: any) =>
                    (comp.marketplaceListingId && ci.marketplaceListingId === comp.marketplaceListingId) ||
                    (comp.productId && !comp.marketplaceListingId && ci.productId === comp.productId) ||
                    (comp.serviceId && ci.serviceId === comp.serviceId),
                );
                const filteredCatalog = catalogItems
                  .filter((ci: any) => {
                    if (sourceFilter === "SERVICE" && ci.itemType !== "SERVICE" && ci.source !== "SERVICE") return false;
                    if (sourceFilter === "PRODUCT" && ci.itemType !== "PRODUCT" && ci.source !== "PRODUCT") return false;
                    if (sourceFilter === "MARKETPLACE" && ci.source !== "MARKETPLACE") return false;
                    const q = searchVal.trim().toLowerCase();
                    if (!q) return true;
                    return `${ci.name} ${ci.category || ""} ${ci.itemType || ""} ${ci.source || ""}`
                      .toLowerCase()
                      .includes(q);
                  })
                  .slice(0, 20);

                return (
                  <div key={idx} className="space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60">
                    <div className="space-y-1.5">
                      {matchedItem ? (
                        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs">
                          <span className="truncate">
                            <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold mr-1.5">
                              {matchedItem.source === "MARKETPLACE" ? `${matchedItem.itemType} · LISTING` : matchedItem.itemType}
                            </span>
                            <strong>{matchedItem.name}</strong> ({form.currency} {Number(matchedItem.price || 0).toLocaleString()})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...form.components];
                              next[idx] = { ...comp, marketplaceListingId: null, productId: null, serviceId: null };
                              setForm({ ...form, components: next });
                            }}
                            className="text-rose-600 hover:underline font-semibold shrink-0"
                          >
                            Change / Use Custom Text
                          </button>
                        </div>
                      ) : catalogItems.length > 0 ? (
                        <>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <div className="relative flex-1 min-w-[180px]">
                              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                value={searchVal}
                                onChange={(e) => setComponentSearchMap({ ...componentSearchMap, [idx]: e.target.value })}
                                placeholder="Search this store's services, products, or marketplace listings (or type custom below)..."
                                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                            </div>
                            {(["ALL", "SERVICE", "PRODUCT", "MARKETPLACE"] as const).map((f) => (
                              <button
                                key={f}
                                type="button"
                                onClick={() => setComponentFilterMap({ ...componentFilterMap, [idx]: f })}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold transition ${
                                  sourceFilter === f
                                    ? "bg-indigo-600 text-white"
                                    : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                                }`}
                              >
                                {f === "ALL" ? "All" : f === "SERVICE" ? "Services" : f === "PRODUCT" ? "Products" : "Listings"}
                              </button>
                            ))}
                          </div>
                          <div className="max-h-28 overflow-y-auto space-y-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
                            {filteredCatalog.length === 0 ? (
                              <p className="text-[11px] text-slate-400 text-center py-1.5">
                                No matching store items — type any custom component title below.
                              </p>
                            ) : (
                              filteredCatalog.map((ci: any) => (
                                <button
                                  key={ci.key}
                                  type="button"
                                  onClick={() => {
                                    const next = [...form.components];
                                    next[idx] = {
                                      ...comp,
                                      marketplaceListingId: ci.marketplaceListingId,
                                      productId: ci.productId,
                                      serviceId: ci.serviceId,
                                      title: ci.name,
                                      componentType: ci.itemType === "SERVICE" ? "SERVICE" : "PRODUCT",
                                      unitValue: Number(ci.price || 0),
                                    };
                                    setForm({ ...form, components: next });
                                    setComponentSearchMap({ ...componentSearchMap, [idx]: "" });
                                  }}
                                  className="w-full text-left px-2 py-1 rounded hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-xs flex items-center justify-between gap-2 transition"
                                >
                                  <span className="truncate">
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-bold mr-1.5">
                                      {ci.itemType}
                                    </span>
                                    {ci.name}
                                  </span>
                                  <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                                    {form.currency} {Number(ci.price || 0).toLocaleString()}
                                  </span>
                                </button>
                              ))
                            )}
                          </div>
                        </>
                      ) : (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          No services, products, or marketplace listings added to this store yet — enter a custom component title below (you can link it later).
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <input
                        placeholder="Component title (e.g. Carpet Cleaning)"
                        value={comp.title}
                        onChange={(e) => {
                          const next = [...form.components];
                          next[idx] = { ...comp, title: e.target.value };
                          setForm({ ...form, components: next });
                        }}
                        className="col-span-5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                      />
                      <select
                        value={comp.componentType}
                        onChange={(e) => {
                          const next = [...form.components];
                          next[idx] = { ...comp, componentType: e.target.value };
                          setForm({ ...form, components: next });
                        }}
                        className="col-span-3 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      >
                        {COMPONENT_TYPES.map((ct) => (
                          <option key={ct} value={ct}>{ct}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        placeholder="Qty"
                        value={comp.quantity}
                        onChange={(e) => {
                          const next = [...form.components];
                          next[idx] = { ...comp, quantity: Number(e.target.value) || 1 };
                          setForm({ ...form, components: next });
                        }}
                        className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, components: form.components.filter((_: any, i: number) => i !== idx) })}
                        className="col-span-2 text-xs text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Tiers */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase text-slate-500">Package Tiers (Optional: Basic / Standard / Premium)</label>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      tiers: [...form.tiers, { name: "", price: 0, badge: "", features: [], isPopular: false }],
                    })
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  + Add Tier
                </button>
              </div>
              {form.tiers.map((tier: any, idx: number) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    placeholder="Tier name (e.g. Premium)"
                    value={tier.name}
                    onChange={(e) => {
                      const next = [...form.tiers];
                      next[idx] = { ...tier, name: e.target.value };
                      setForm({ ...form, tiers: next });
                    }}
                    className="col-span-4 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Price"
                    value={tier.price}
                    onChange={(e) => {
                      const next = [...form.tiers];
                      next[idx] = { ...tier, price: Number(e.target.value) || 0 };
                      setForm({ ...form, tiers: next });
                    }}
                    className="col-span-3 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                  <input
                    placeholder="Badge (e.g. Popular)"
                    value={tier.badge || ""}
                    onChange={(e) => {
                      const next = [...form.tiers];
                      next[idx] = { ...tier, badge: e.target.value, isPopular: Boolean(e.target.value) };
                      setForm({ ...form, tiers: next });
                    }}
                    className="col-span-3 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, tiers: form.tiers.filter((_: any, i: number) => i !== idx) })}
                    className="col-span-2 text-xs text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            {/* Add-ons */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase text-slate-500">Optional Add-ons</label>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      addons: [...form.addons, { title: "", price: 0, maxQuantity: 5, isActive: true }],
                    })
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  + Add Add-on
                </button>
              </div>
              {form.addons.map((addon: any, idx: number) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    placeholder="Add-on title"
                    value={addon.title}
                    onChange={(e) => {
                      const next = [...form.addons];
                      next[idx] = { ...addon, title: e.target.value };
                      setForm({ ...form, addons: next });
                    }}
                    className="col-span-6 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Price"
                    value={addon.price}
                    onChange={(e) => {
                      const next = [...form.addons];
                      next[idx] = { ...addon, price: Number(e.target.value) || 0 };
                      setForm({ ...form, addons: next });
                    }}
                    className="col-span-4 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, addons: form.addons.filter((_: any, i: number) => i !== idx) })}
                    className="col-span-2 text-xs text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold uppercase text-slate-500">Inclusions (one per line)</label>
                <textarea
                  rows={3}
                  value={form.inclusionsText}
                  onChange={(e) => setForm({ ...form, inclusionsText: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-slate-500">Exclusions (one per line)</label>
                <textarea
                  rows={3}
                  value={form.exclusionsText}
                  onChange={(e) => setForm({ ...form, exclusionsText: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2">
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isPublished}
                  onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                />
                Publish to Storefront
              </label>
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.showOnGhuba}
                  onChange={(e) => setForm({ ...form, showOnGhuba: e.target.checked })}
                />
                Publish on Ghuba Marketplace
              </label>
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.bookingRequired}
                  onChange={(e) => setForm({ ...form, bookingRequired: e.target.checked })}
                />
                Requires Booking Date/Time
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {saving ? "Saving..." : editingId ? "Update Package" : "Create Package"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
