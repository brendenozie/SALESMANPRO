"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  PlusIcon,
  TagIcon,
  SparklesIcon,
  AcademicCapIcon,
  MagnifyingGlassIcon,
  CheckIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

export interface BenefitCatalogItem {
  id: string;
  name: string;
  kind: "SERVICE" | "PRODUCT" | "PACKAGE" | "COURSE";
  price: number;
  targetField: "eligibleListingIds" | "eligibleCourseIds";
}

interface MerchantBenefitsDashboardProps {
  slug?: string;
  companyId: string;
  companyName: string;
  storeCategory?: string;
  currency?: string;
  catalogItems?: BenefitCatalogItem[];
}

type ActiveFormMode = "NONE" | "PROMOTION" | "COUPON" | "GRANT";

function scopeToFilter(scope: string): "ALL" | "SERVICE" | "PRODUCT" | "PACKAGE" | "COURSE" {
  if (scope === "SERVICE") return "SERVICE";
  if (scope === "PRODUCT") return "PRODUCT";
  if (scope === "PACKAGE") return "PACKAGE";
  if (scope === "COURSE" || scope === "CLASS") return "COURSE";
  return "ALL";
}

function ItemTargetPicker({
  items,
  selectedListingIds,
  selectedCourseIds,
  onToggle,
  currency,
  defaultKind = "ALL",
  availableKinds,
}: {
  items: BenefitCatalogItem[];
  selectedListingIds: string[];
  selectedCourseIds: string[];
  onToggle: (item: BenefitCatalogItem) => void;
  currency: string;
  defaultKind?: "ALL" | "SERVICE" | "PRODUCT" | "PACKAGE" | "COURSE";
  availableKinds: Array<"ALL" | "SERVICE" | "PRODUCT" | "PACKAGE" | "COURSE">;
}) {
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"ALL" | "SERVICE" | "PRODUCT" | "PACKAGE" | "COURSE">(defaultKind);

  useEffect(() => {
    setKindFilter(defaultKind);
  }, [defaultKind]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((i) => {
        if (kindFilter !== "ALL" && i.kind !== kindFilter) return false;
        if (q && !`${i.name} ${i.kind}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, 40);
  }, [items, search, kindFilter]);

  const totalSelected = selectedListingIds.length + selectedCourseIds.length;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
          Target Specific Store Items{" "}
          <span className="font-normal text-slate-500">(optional — leave empty to apply to all items in scope)</span>
          {totalSelected > 0 && (
            <span className="ml-2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px]">
              {totalSelected} selected
            </span>
          )}
        </span>
        <div className="flex flex-wrap gap-1">
          {availableKinds.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${
                kindFilter === k
                  ? "bg-emerald-600 text-white"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              {k === "ALL" ? "All" : `${k[0]}${k.slice(1).toLowerCase()}s`}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <MagnifyingGlassIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search this store's items by name..."
          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        />
      </div>

      {items.length === 0 ? (
        <p className="text-[11px] text-slate-400 text-center py-2">
          No catalog items found for this store yet — this offer will apply store-wide.
        </p>
      ) : (
        <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {filtered.map((item) => {
            const checked =
              item.targetField === "eligibleCourseIds"
                ? selectedCourseIds.includes(item.id)
                : selectedListingIds.includes(item.id);
            return (
              <button
                key={`${item.kind}:${item.id}`}
                type="button"
                onClick={() => onToggle(item)}
                className={`text-left px-2.5 py-1.5 rounded-lg border text-xs flex items-center justify-between gap-2 transition ${
                  checked
                    ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-400"
                }`}
              >
                <span className="truncate flex items-center gap-1.5">
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                      checked
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "border-slate-300 dark:border-slate-600"
                    }`}
                  >
                    {checked && <CheckIcon className="w-3 h-3" />}
                  </span>
                  <span className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-bold">
                    {item.kind}
                  </span>
                  <span className="font-medium truncate">{item.name}</span>
                </span>
                <span className="text-[10px] text-slate-500 shrink-0">
                  {currency} {item.price.toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MerchantBenefitsDashboard({
  slug,
  companyId,
  companyName,
  storeCategory,
  currency = "KES",
  catalogItems = [],
}: MerchantBenefitsDashboardProps) {
  const [tab, setTab] = useState<"programmes" | "coupons" | "applications">("programmes");
  const [activeForm, setActiveForm] = useState<ActiveFormMode>("NONE");
  const [programmes, setProgrammes] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const hasCourses = useMemo(
    () =>
      catalogItems.some((i) => i.kind === "COURSE") ||
      /course|school|educat|academy|fitness/i.test(storeCategory || ""),
    [catalogItems, storeCategory],
  );

  const availableKinds = useMemo(() => {
    const kinds: Array<"ALL" | "SERVICE" | "PRODUCT" | "PACKAGE" | "COURSE"> = ["ALL", "SERVICE", "PRODUCT", "PACKAGE"];
    if (hasCourses) kinds.push("COURSE");
    return kinds;
  }, [hasCourses]);

  const defaultScope = useMemo(() => {
    const cat = (storeCategory || "").toLowerCase();
    if (cat.includes("course") || cat.includes("school") || cat.includes("educat")) return "COURSE";
    if (cat.includes("service") || cat.includes("clean") || cat.includes("salon") || cat.includes("barber")) return "SERVICE";
    return "ALL";
  }, [storeCategory]);

  const [progForm, setProgForm] = useState({
    name: "",
    description: "",
    benefitType: "PROMOTION",
    mechanism: "PERCENTAGE_DISCOUNT",
    fundingMode: "SELLER_DISCOUNT",
    grantMode: "AUTOMATIC",
    resourceScope: defaultScope,
    discountPercentage: "15",
    minPurchaseAmount: "",
    startsAt: "",
    expiresAt: "",
    perBeneficiaryAllocation: "",
    seatCapacity: "",
    status: "ACTIVE",
    eligibleListingIds: [] as string[],
    eligibleCourseIds: [] as string[],
  });

  const [couponForm, setCouponForm] = useState({
    name: "",
    code: "",
    mechanism: "PERCENTAGE_DISCOUNT",
    value: "15",
    minPurchaseAmount: "",
    startsAt: "",
    expiresAt: "",
    maxTotalRedemptions: "50",
    resourceScope: defaultScope,
    eligibleListingIds: [] as string[],
    eligibleCourseIds: [] as string[],
  });

  const loadData = useCallback(async () => {
    const [pRes, cRes, aRes] = await Promise.all([
      fetch(`/api/benefits/programmes?companyId=${companyId}`),
      fetch(`/api/benefits/coupons?companyId=${companyId}`),
      fetch(`/api/benefits/applications?scope=manage&companyId=${companyId}`),
    ]);
    const [p, c, a] = await Promise.all([pRes.json(), cRes.json(), aRes.json()]);
    if (p?.success) setProgrammes(p.data.programmes || []);
    if (c?.success) setCoupons(c.data.coupons || []);
    if (a?.success) setApplications(a.data.applications || []);
  }, [companyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleItem = (
    setter: React.Dispatch<React.SetStateAction<any>>,
    item: BenefitCatalogItem,
  ) => {
    setter((prev: any) => {
      const list: string[] = prev[item.targetField] || [];
      const exists = list.includes(item.id);
      const next = exists ? list.filter((id) => id !== item.id) : [...list, item.id];
      return { ...prev, [item.targetField]: next };
    });
  };

  const openForm = (mode: ActiveFormMode) => {
    setActiveForm((prev) => (prev === mode ? "NONE" : mode));
    if (mode === "PROMOTION") {
      setProgForm((p) => ({ ...p, benefitType: "PROMOTION", grantMode: "AUTOMATIC" }));
    } else if (mode === "GRANT") {
      setProgForm((p) => ({
        ...p,
        benefitType: hasCourses ? "SCHOLARSHIP" : "GRANT",
        grantMode: "APPLICATION_BASED",
      }));
    }
  };

  async function handleCreateProgramme(e: React.FormEvent) {
    e.preventDefault();
    const isGrantOrScholarship = ["GRANT", "SCHOLARSHIP"].includes(progForm.benefitType);
    const res = await fetch("/api/benefits/programmes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyId,
        ...progForm,
        discountPercentage: progForm.discountPercentage ? Number(progForm.discountPercentage) : undefined,
        minPurchaseAmount: progForm.minPurchaseAmount ? Number(progForm.minPurchaseAmount) : undefined,
        startsAt: progForm.startsAt || undefined,
        expiresAt: progForm.expiresAt || undefined,
        perBeneficiaryAllocation:
          isGrantOrScholarship && progForm.perBeneficiaryAllocation
            ? Number(progForm.perBeneficiaryAllocation)
            : undefined,
        seatCapacity:
          (progForm.resourceScope === "COURSE" || progForm.resourceScope === "CLASS") && progForm.seatCapacity
            ? Number(progForm.seatCapacity)
            : undefined,
      }),
    });
    const json = await res.json();
    setNotice(json?.message || "Saved");
    if (json?.success) {
      setActiveForm("NONE");
      setProgForm((p) => ({
        ...p,
        name: "",
        minPurchaseAmount: "",
        startsAt: "",
        expiresAt: "",
        eligibleListingIds: [],
        eligibleCourseIds: [],
      }));
      loadData();
    }
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/benefits/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyId,
        name: couponForm.name,
        code: couponForm.code.trim() || undefined,
        mechanism: couponForm.mechanism,
        value: Number(couponForm.value || 0),
        minPurchaseAmount: couponForm.minPurchaseAmount ? Number(couponForm.minPurchaseAmount) : undefined,
        startsAt: couponForm.startsAt || undefined,
        expiresAt: couponForm.expiresAt || undefined,
        maxTotalRedemptions: couponForm.maxTotalRedemptions
          ? Number(couponForm.maxTotalRedemptions)
          : undefined,
        resourceScope: couponForm.resourceScope,
        eligibleListingIds: couponForm.eligibleListingIds,
        eligibleCourseIds: couponForm.eligibleCourseIds,
        status: "ACTIVE",
      }),
    });
    const json = await res.json();
    setNotice(json?.message || "Saved");
    if (json?.success) {
      setActiveForm("NONE");
      setCouponForm((c) => ({
        ...c,
        name: "",
        code: "",
        minPurchaseAmount: "",
        startsAt: "",
        expiresAt: "",
        eligibleListingIds: [],
        eligibleCourseIds: [],
      }));
      loadData();
    }
  }

  async function handleUpdateProgrammeStatus(id: string, status: "ACTIVE" | "PAUSED" | "CANCELLED") {
    const res = await fetch(`/api/benefits/programmes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    setNotice(json?.message || `Programme updated to ${status}`);
    if (json?.success) loadData();
  }

  async function handleUpdateCouponStatus(id: string, status: "ACTIVE" | "PAUSED" | "REVOKED") {
    const res = await fetch(`/api/benefits/coupons/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    setNotice(json?.message || `Coupon updated to ${status}`);
    if (json?.success) loadData();
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`Copied ${label}: ${text}`);
    } catch {
      setNotice(`Copy failed — value: ${text}`);
    }
  }

  async function handleReview(id: string, decision: "APPROVE" | "REJECT") {
    const res = await fetch(`/api/benefits/applications/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    const json = await res.json();
    setNotice(json?.message || "Reviewed");
    loadData();
  }

  const isGrantMode = activeForm === "GRANT" || ["GRANT", "SCHOLARSHIP"].includes(progForm.benefitType);
  const showSeatCapacity = progForm.resourceScope === "COURSE" || progForm.resourceScope === "CLASS";

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-black uppercase tracking-widest text-emerald-600">
            {companyName}{storeCategory ? ` · ${storeCategory}` : ""}
          </span>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">
            Promotions, Coupons &amp; Benefits
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Create targeted store promotions, redeemable promo codes, or beneficiary grants tailored to your store catalog.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openForm("PROMOTION")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              activeForm === "PROMOTION"
                ? "bg-emerald-700 text-white ring-2 ring-emerald-400"
                : "bg-emerald-600 hover:bg-emerald-700 text-white"
            }`}
          >
            <PlusIcon className="h-4 w-4" /> New Store Promotion
          </button>
          <button
            type="button"
            onClick={() => openForm("COUPON")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              activeForm === "COUPON"
                ? "bg-indigo-600 text-white ring-2 ring-indigo-400"
                : "bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white"
            }`}
          >
            <TagIcon className="h-4 w-4" /> New Coupon
          </button>
          <button
            type="button"
            onClick={() => openForm("GRANT")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              activeForm === "GRANT"
                ? "bg-purple-600 text-white border-purple-600"
                : "border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            <AcademicCapIcon className="h-4 w-4" /> {hasCourses ? "Grant / Scholarship" : "Grant / Sponsored Access"}
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-[11px] underline">Dismiss</button>
        </div>
      )}

      {/* FORM 1: PROMOTION OR GRANT / SCHOLARSHIP (Mutually Exclusive) */}
      {(activeForm === "PROMOTION" || activeForm === "GRANT") && (
        <form onSubmit={handleCreateProgramme} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-bold">
              {activeForm === "GRANT"
                ? hasCourses
                  ? "Create Grant or Course Scholarship"
                  : "Create Store Grant / Sponsored Access"
                : "Create Automatic Storefront Promotion"}
            </h2>
            <button type="button" onClick={() => setActiveForm("NONE")} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
              <XMarkIcon className="w-4 h-4 text-slate-500" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Campaign Name *</label>
              <input
                required
                placeholder={activeForm === "GRANT" ? "e.g. Community Support Grant" : "e.g. Weekend 15% Off"}
                value={progForm.name}
                onChange={(e) => setProgForm({ ...progForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            {activeForm === "GRANT" && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Programme Type</label>
                <select
                  value={progForm.benefitType}
                  onChange={(e) =>
                    setProgForm({
                      ...progForm,
                      benefitType: e.target.value,
                      grantMode: e.target.value === "FREE_ACCESS" ? "AUTOMATIC" : "APPLICATION_BASED",
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                >
                  <option value="GRANT">Product / Service Grant</option>
                  {hasCourses && <option value="SCHOLARSHIP">Course / Class Scholarship</option>}
                  <option value="FREE_ACCESS">Free Access Programme</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Applies To (Scope)</label>
              <select
                value={progForm.resourceScope}
                onChange={(e) => setProgForm({ ...progForm, resourceScope: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="ALL">All Store Items</option>
                <option value="SERVICE">Services Only</option>
                <option value="PRODUCT">Products Only</option>
                <option value="PACKAGE">Packages &amp; Bundles Only</option>
                <option value="MARKETPLACE_LISTING">Marketplace Listings</option>
                {hasCourses && <option value="COURSE">Courses Only</option>}
                {hasCourses && <option value="CLASS">Scheduled Classes</option>}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Discount Percentage (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                placeholder="15"
                value={progForm.discountPercentage}
                onChange={(e) => setProgForm({ ...progForm, discountPercentage: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Minimum Spend ({currency}, optional)</label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 2000"
                value={progForm.minPurchaseAmount}
                onChange={(e) => setProgForm({ ...progForm, minPurchaseAmount: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            {isGrantMode && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Per-Beneficiary Funding ({currency})</label>
                <input
                  type="number"
                  min={0}
                  placeholder="e.g. 5000"
                  value={progForm.perBeneficiaryAllocation}
                  onChange={(e) => setProgForm({ ...progForm, perBeneficiaryAllocation: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
            )}

            {showSeatCapacity && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Seat Capacity</label>
                <input
                  type="number"
                  min={1}
                  placeholder="e.g. 30"
                  value={progForm.seatCapacity}
                  onChange={(e) => setProgForm({ ...progForm, seatCapacity: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Start Date (optional)</label>
              <input
                type="date"
                value={progForm.startsAt}
                onChange={(e) => setProgForm({ ...progForm, startsAt: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Expiry Date (optional)</label>
              <input
                type="date"
                value={progForm.expiresAt}
                onChange={(e) => setProgForm({ ...progForm, expiresAt: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
          </div>

          <ItemTargetPicker
            items={catalogItems}
            selectedListingIds={progForm.eligibleListingIds}
            selectedCourseIds={progForm.eligibleCourseIds}
            onToggle={(item) => toggleItem(setProgForm, item)}
            currency={currency}
            defaultKind={scopeToFilter(progForm.resourceScope)}
            availableKinds={availableKinds}
          />

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setActiveForm("NONE")} className="px-4 py-2 text-xs font-bold">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
              Publish {activeForm === "GRANT" ? "Programme" : "Promotion"}
            </button>
          </div>
        </form>
      )}

      {/* FORM 2: REDEEMABLE COUPON (Mutually Exclusive) */}
      {activeForm === "COUPON" && (
        <form onSubmit={handleCreateCoupon} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-bold">Create Redeemable Coupon Code</h2>
            <button type="button" onClick={() => setActiveForm("NONE")} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
              <XMarkIcon className="w-4 h-4 text-slate-500" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Coupon Label *</label>
              <input
                required
                placeholder="e.g. First Clean 15% Off"
                value={couponForm.name}
                onChange={(e) => setCouponForm({ ...couponForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Promo Code (blank = auto)</label>
              <input
                placeholder="e.g. CLEAN15"
                value={couponForm.code}
                onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Applies To (Scope)</label>
              <select
                value={couponForm.resourceScope}
                onChange={(e) => setCouponForm({ ...couponForm, resourceScope: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="ALL">All Store Items</option>
                <option value="SERVICE">Services Only</option>
                <option value="PRODUCT">Products Only</option>
                <option value="PACKAGE">Packages &amp; Bundles Only</option>
                <option value="MARKETPLACE_LISTING">Marketplace Listings</option>
                {hasCourses && <option value="COURSE">Courses Only</option>}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Discount Type</label>
              <select
                value={couponForm.mechanism}
                onChange={(e) => setCouponForm({ ...couponForm, mechanism: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="PERCENTAGE_DISCOUNT">Percentage Discount (%)</option>
                <option value="FIXED_DISCOUNT">Fixed Amount Off ({currency})</option>
                <option value="BUNDLE_PRICING">Bundle / Package Discount (%)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Discount Value ({couponForm.mechanism === "FIXED_DISCOUNT" ? currency : "%"}) *
              </label>
              <input
                type="number"
                required
                min={0}
                value={couponForm.value}
                onChange={(e) => setCouponForm({ ...couponForm, value: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Max Redemptions</label>
              <input
                type="number"
                min={1}
                placeholder="50"
                value={couponForm.maxTotalRedemptions}
                onChange={(e) => setCouponForm({ ...couponForm, maxTotalRedemptions: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Minimum Spend ({currency}, optional)</label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 1500"
                value={couponForm.minPurchaseAmount}
                onChange={(e) => setCouponForm({ ...couponForm, minPurchaseAmount: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Start Date (optional)</label>
              <input
                type="date"
                value={couponForm.startsAt}
                onChange={(e) => setCouponForm({ ...couponForm, startsAt: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Expiry Date (optional)</label>
              <input
                type="date"
                value={couponForm.expiresAt}
                onChange={(e) => setCouponForm({ ...couponForm, expiresAt: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
          </div>

          <ItemTargetPicker
            items={catalogItems}
            selectedListingIds={couponForm.eligibleListingIds}
            selectedCourseIds={couponForm.eligibleCourseIds}
            onToggle={(item) => toggleItem(setCouponForm, item)}
            currency={currency}
            defaultKind={scopeToFilter(couponForm.resourceScope)}
            availableKinds={availableKinds}
          />

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setActiveForm("NONE")} className="px-4 py-2 text-xs font-bold">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold">
              Create Coupon
            </button>
          </div>
        </form>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          ["programmes", `Promotions & Grants (${programmes.length})`, SparklesIcon],
          ["coupons", `Coupons (${coupons.length})`, TagIcon],
          ["applications", `Applications (${applications.length})`, AcademicCapIcon],
        ].map(([k, label]) => (
          <button
            key={k as string}
            onClick={() => setTab(k as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
              tab === k ? "bg-emerald-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            {label as string}
          </button>
        ))}
      </div>

      {tab === "programmes" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {programmes.map((p) => {
            const targetCount = (p.eligibleListingIds?.length || 0) + (p.eligibleCourseIds?.length || 0);
            const isActive = p.status === "ACTIVE" || p.status === "PUBLISHED";
            return (
              <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase text-emerald-600">{p.benefitType}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">{p.status}</span>
                </div>
                <h3 className="text-sm font-black">{p.name}</h3>
                <p className="text-xs text-slate-500">
                  Scope: {p.resourceScope}
                  {targetCount > 0 ? ` (${targetCount} specific item${targetCount > 1 ? "s" : ""})` : " (All)"} · Beneficiaries: {p.currentBeneficiaries}
                  {p.maxBeneficiaries ? `/${p.maxBeneficiaries}` : ""}
                  {p.minPurchaseAmount ? ` · Min ${currency} ${Number(p.minPurchaseAmount).toLocaleString()}` : ""}
                  {p.expiresAt ? ` · Ends ${new Date(p.expiresAt).toLocaleDateString()}` : ""}
                </p>
                {p.status !== "CANCELLED" && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleUpdateProgrammeStatus(p.id, isActive ? "PAUSED" : "ACTIVE")}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {isActive ? "Pause" : "Activate"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Cancel programme "${p.name}"?`)) handleUpdateProgrammeStatus(p.id, "CANCELLED");
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {programmes.length === 0 && <p className="text-xs text-slate-500">No promotions or grants yet.</p>}
        </div>
      )}

      {tab === "coupons" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {coupons.map((c) => {
            const targetCount = (c.eligibleListingIds?.length || 0) + (c.eligibleCourseIds?.length || 0);
            const isActive = c.status === "ACTIVE";
            const shareUrl =
              typeof window !== "undefined" && slug
                ? `${window.location.origin}/site/${slug}?promo=${encodeURIComponent(c.code)}`
                : "";
            return (
              <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-black text-emerald-600">{c.code}</span>
                    <span className="font-bold">{c.name}</span>
                    <span className="text-[11px] text-slate-400">
                      ({c.resourceScope}{targetCount > 0 ? ` · ${targetCount} item${targetCount > 1 ? "s" : ""}` : ""})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {c.currentRedemptions}/{c.maxTotalRedemptions ?? "∞"} used · {c.status}
                    {c.minPurchaseAmount ? ` · Min ${currency} ${Number(c.minPurchaseAmount).toLocaleString()}` : ""}
                    {c.expiresAt ? ` · Expires ${new Date(c.expiresAt).toLocaleDateString()}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText(c.code, "coupon code")}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Copy Code
                  </button>
                  {shareUrl && (
                    <button
                      type="button"
                      onClick={() => copyText(shareUrl, "promo link")}
                      className="px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
                    >
                      Copy Link
                    </button>
                  )}
                  {c.status !== "REVOKED" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleUpdateCouponStatus(c.id, isActive ? "PAUSED" : "ACTIVE")}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {isActive ? "Pause" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Revoke coupon "${c.code}"?`)) handleUpdateCouponStatus(c.id, "REVOKED");
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                      >
                        Revoke
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {coupons.length === 0 && <div className="p-6 text-center text-xs text-slate-500">No coupons yet.</div>}
        </div>
      )}

      {tab === "applications" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {applications.map((a) => (
            <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold">{a.applicantName} — {a.programme?.name}</div>
                <div className="text-[11px] text-slate-500">Status: {a.status} · Requested {currency} {Number(a.requestedAmount).toLocaleString()}</div>
              </div>
              {["SUBMITTED", "UNDER_REVIEW"].includes(a.status) && (
                <div className="flex gap-2">
                  <button onClick={() => handleReview(a.id, "APPROVE")} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">Approve</button>
                  <button onClick={() => handleReview(a.id, "REJECT")} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold">Reject</button>
                </div>
              )}
            </div>
          ))}
          {applications.length === 0 && <div className="p-6 text-center text-xs text-slate-500">No applications awaiting review.</div>}
        </div>
      )}
    </div>
  );
}
