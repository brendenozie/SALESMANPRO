"use client";

import React, { useEffect, useState, useCallback } from "react";
import { PlusIcon, TagIcon, SparklesIcon, AcademicCapIcon } from "@heroicons/react/24/outline";

interface MerchantBenefitsDashboardProps {
  companyId: string;
  companyName: string;
}

export function MerchantBenefitsDashboard({ companyId, companyName }: MerchantBenefitsDashboardProps) {
  const [tab, setTab] = useState<"programmes" | "coupons" | "applications">("programmes");
  const [programmes, setProgrammes] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [showProgForm, setShowProgForm] = useState(false);
  const [showCouponForm, setShowCouponForm] = useState(false);

  const [progForm, setProgForm] = useState({
    name: "",
    description: "",
    benefitType: "PROMOTION",
    mechanism: "PERCENTAGE_DISCOUNT",
    fundingMode: "SELLER_DISCOUNT",
    grantMode: "AUTOMATIC",
    resourceScope: "MARKETPLACE_LISTING",
    discountPercentage: "15",
    perBeneficiaryAllocation: "",
    seatCapacity: "",
    status: "ACTIVE",
  });

  const [couponForm, setCouponForm] = useState({
    name: "",
    code: "",
    mechanism: "PERCENTAGE_DISCOUNT",
    value: "15",
    maxTotalRedemptions: "50",
    resourceScope: "ALL",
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

  async function handleCreateProgramme(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/benefits/programmes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyId,
        ...progForm,
        discountPercentage: progForm.discountPercentage ? Number(progForm.discountPercentage) : undefined,
        perBeneficiaryAllocation: progForm.perBeneficiaryAllocation
          ? Number(progForm.perBeneficiaryAllocation)
          : undefined,
        seatCapacity: progForm.seatCapacity ? Number(progForm.seatCapacity) : undefined,
      }),
    });
    const json = await res.json();
    setNotice(json?.message || "Saved");
    if (json?.success) {
      setShowProgForm(false);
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
        maxTotalRedemptions: couponForm.maxTotalRedemptions
          ? Number(couponForm.maxTotalRedemptions)
          : undefined,
        resourceScope: couponForm.resourceScope,
        status: "ACTIVE",
      }),
    });
    const json = await res.json();
    setNotice(json?.message || "Saved");
    if (json?.success) {
      setShowCouponForm(false);
      loadData();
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

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-black uppercase tracking-widest text-emerald-600">
            {companyName}
          </span>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">
            Promotions, Coupons, Grants &amp; Scholarships
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Launch storefront offers, issue redeemable coupons, manage course scholarships, and review beneficiary applications.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowProgForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
          >
            <PlusIcon className="h-4 w-4" /> New Offer / Scholarship
          </button>
          <button
            onClick={() => setShowCouponForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold"
          >
            <TagIcon className="h-4 w-4" /> New Coupon
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {showProgForm && (
        <form onSubmit={handleCreateProgramme} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-bold">Create Store Promotion or Course Scholarship</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input required placeholder="Campaign Name" value={progForm.name} onChange={(e) => setProgForm({ ...progForm, name: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <select value={progForm.benefitType} onChange={(e) => setProgForm({ ...progForm, benefitType: e.target.value, grantMode: e.target.value === "SCHOLARSHIP" || e.target.value === "GRANT" ? "APPLICATION_BASED" : "AUTOMATIC" })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
              <option value="PROMOTION">Promotional Offer</option>
              <option value="SCHOLARSHIP">Course / Class Scholarship</option>
              <option value="GRANT">Product / Service Grant</option>
              <option value="FREE_ACCESS">Free Access Programme</option>
            </select>
            <select value={progForm.resourceScope} onChange={(e) => setProgForm({ ...progForm, resourceScope: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs">
              <option value="MARKETPLACE_LISTING">Marketplace Listings</option>
              <option value="PRODUCT">Products</option>
              <option value="SERVICE">Services</option>
              <option value="COURSE">Courses</option>
              <option value="CLASS">Scheduled Classes</option>
              <option value="ALL">All Eligible Items</option>
            </select>
            <input type="number" placeholder="Discount %" value={progForm.discountPercentage} onChange={(e) => setProgForm({ ...progForm, discountPercentage: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <input type="number" placeholder="Seat Capacity (for classes/courses)" value={progForm.seatCapacity} onChange={(e) => setProgForm({ ...progForm, seatCapacity: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <input type="number" placeholder="Per-Beneficiary Funding (KES)" value={progForm.perBeneficiaryAllocation} onChange={(e) => setProgForm({ ...progForm, perBeneficiaryAllocation: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowProgForm(false)} className="px-4 py-2 text-xs font-bold">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Publish</button>
          </div>
        </form>
      )}

      {showCouponForm && (
        <form onSubmit={handleCreateCoupon} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-bold">Create Store / Course Coupon</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input required placeholder="Coupon Label" value={couponForm.name} onChange={(e) => setCouponForm({ ...couponForm, name: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <input placeholder="Code (blank = auto)" value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <input type="number" required placeholder="Discount Value" value={couponForm.value} onChange={(e) => setCouponForm({ ...couponForm, value: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <input type="number" placeholder="Max Redemptions" value={couponForm.maxTotalRedemptions} onChange={(e) => setCouponForm({ ...couponForm, maxTotalRedemptions: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCouponForm(false)} className="px-4 py-2 text-xs font-bold">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold">Create Coupon</button>
          </div>
        </form>
      )}

      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          ["programmes", `Programmes & Scholarships (${programmes.length})`, SparklesIcon],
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
          {programmes.map((p) => (
            <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-emerald-600">{p.benefitType}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">{p.status}</span>
              </div>
              <h3 className="text-sm font-black">{p.name}</h3>
              <p className="text-xs text-slate-500">Scope: {p.resourceScope} · Beneficiaries: {p.currentBeneficiaries}{p.maxBeneficiaries ? `/${p.maxBeneficiaries}` : ""}</p>
            </div>
          ))}
          {programmes.length === 0 && <p className="text-xs text-slate-500">No programmes yet.</p>}
        </div>
      )}

      {tab === "coupons" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {coupons.map((c) => (
            <div key={c.id} className="p-4 flex items-center justify-between text-xs">
              <div>
                <span className="font-mono font-black text-emerald-600 mr-2">{c.code}</span>
                <span className="font-bold">{c.name}</span>
              </div>
              <span className="text-slate-500">{c.currentRedemptions}/{c.maxTotalRedemptions ?? "∞"} used · {c.status}</span>
            </div>
          ))}
          {coupons.length === 0 && <div className="p-6 text-center text-xs text-slate-500">No coupons yet.</div>}
        </div>
      )}

      {tab === "applications" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {applications.map((a) => (
            <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold">{a.applicantName} — {a.programme?.name}</div>
                <div className="text-[11px] text-slate-500">Status: {a.status} · Requested KES {Number(a.requestedAmount).toLocaleString()}</div>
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
