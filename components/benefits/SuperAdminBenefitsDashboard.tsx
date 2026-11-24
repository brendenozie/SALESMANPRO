"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  SparklesIcon,
  BanknotesIcon,
  TagIcon,
  AcademicCapIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
  XCircleIcon,
  PlusIcon,
  ArrowPathIcon,
  ClipboardDocumentListIcon,
} from "@heroicons/react/24/outline";

type TabKey = "overview" | "programmes" | "coupons" | "applications" | "funding" | "audit";

export function SuperAdminBenefitsDashboard() {
  const [tab, setTab] = useState<TabKey>("overview");
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<any>(null);
  const [programmes, setProgrammes] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Programme form
  const [showProgForm, setShowProgForm] = useState(false);
  const [progForm, setProgForm] = useState({
    name: "",
    description: "",
    benefitType: "GRANT",
    mechanism: "PARTIAL_FUNDING",
    fundingMode: "PLATFORM_FUNDED",
    grantMode: "APPLICATION_BASED",
    resourceScope: "ALL",
    category: "EDUCATION",
    perBeneficiaryAllocation: "",
    discountPercentage: "",
    maxBeneficiaries: "",
    seatCapacity: "",
    featuredOnGhuba: true,
    status: "APPLICATIONS_OPEN",
  });

  // Create Coupon form
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [couponForm, setCouponForm] = useState({
    name: "",
    code: "",
    mechanism: "PERCENTAGE_DISCOUNT",
    value: "20",
    maxTotalRedemptions: "100",
    maxRedemptionsPerUser: "1",
    resourceScope: "ALL",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, prRes, cpRes, apRes, auRes] = await Promise.all([
        fetch("/api/super-admin/benefits/overview"),
        fetch("/api/benefits/programmes?limit=50"),
        fetch("/api/benefits/coupons?limit=50"),
        fetch("/api/benefits/applications?scope=manage&limit=50"),
        fetch("/api/super-admin/benefits/audit?limit=40"),
      ]);
      const [ov, pr, cp, ap, au] = await Promise.all([
        ovRes.json(),
        prRes.json(),
        cpRes.json(),
        apRes.json(),
        auRes.json(),
      ]);
      if (ov?.success) setOverview(ov.data);
      if (pr?.success) setProgrammes(pr.data.programmes || []);
      if (cp?.success) setCoupons(cp.data.coupons || []);
      if (ap?.success) setApplications(ap.data.applications || []);
      if (au?.success) setAuditLogs(au.data.logs || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function createProgramme(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/benefits/programmes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...progForm,
        perBeneficiaryAllocation: progForm.perBeneficiaryAllocation
          ? Number(progForm.perBeneficiaryAllocation)
          : undefined,
        discountPercentage: progForm.discountPercentage ? Number(progForm.discountPercentage) : undefined,
        maxBeneficiaries: progForm.maxBeneficiaries ? Number(progForm.maxBeneficiaries) : undefined,
        seatCapacity: progForm.seatCapacity ? Number(progForm.seatCapacity) : undefined,
      }),
    });
    const json = await res.json();
    if (json?.success) {
      setShowProgForm(false);
      setNotice("Programme created successfully.");
      loadAll();
    } else {
      setNotice(json?.message || "Failed to create programme.");
    }
  }

  async function createCoupon(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/benefits/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: couponForm.name,
        code: couponForm.code.trim() || undefined,
        mechanism: couponForm.mechanism,
        value: Number(couponForm.value || 0),
        maxTotalRedemptions: couponForm.maxTotalRedemptions
          ? Number(couponForm.maxTotalRedemptions)
          : undefined,
        maxRedemptionsPerUser: Number(couponForm.maxRedemptionsPerUser || 1),
        resourceScope: couponForm.resourceScope,
        fundingMode: "PLATFORM_FUNDED",
        status: "ACTIVE",
      }),
    });
    const json = await res.json();
    if (json?.success) {
      setShowCouponForm(false);
      setNotice(`Coupon ${json.data.code} created.`);
      loadAll();
    } else {
      setNotice(json?.message || "Failed to create coupon.");
    }
  }

  async function reviewApp(id: string, decision: "APPROVE" | "REJECT") {
    const res = await fetch(`/api/benefits/applications/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    const json = await res.json();
    setNotice(json?.message || "Updated");
    loadAll();
  }

  async function verifyFunding(sponsorId: string, fundingId: string, approve: boolean) {
    const res = await fetch(`/api/benefits/sponsors/${sponsorId}/funding`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fundingId, approve }),
    });
    const json = await res.json();
    setNotice(json?.message || "Funding updated");
    loadAll();
  }

  async function toggleProgrammeStatus(id: string, status: string) {
    const next = status === "ACTIVE" ? "PAUSED" : "ACTIVE";
    await fetch(`/api/benefits/programmes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    loadAll();
  }

  async function toggleCouponStatus(id: string, status: string) {
    const next = status === "ACTIVE" ? "PAUSED" : "ACTIVE";
    await fetch(`/api/benefits/coupons/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    loadAll();
  }

  const kpis = overview?.kpis || {};
  const fmt = (n: number) => `KES ${Number(n || 0).toLocaleString()}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
            Platform Governance
          </span>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Unified Grants, Offers, Coupons &amp; Scholarships
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Centralized benefits governance, verified sponsor funding reconciliation, and entitlement oversight across SalesmanPro &amp; Ghuba.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowProgForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            <PlusIcon className="h-4 w-4" /> New Programme
          </button>
          <button
            onClick={() => setShowCouponForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-bold"
          >
            <TagIcon className="h-4 w-4" /> New Coupon
          </button>
          <button
            onClick={loadAll}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Refresh"
          >
            <ArrowPathIcon className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Active Programmes", value: kpis.activeProgrammes ?? 0, sub: `${kpis.expiringProgrammes ?? 0} expiring soon`, icon: SparklesIcon },
          { label: "Verified Funding Allocated", value: fmt(kpis.totalFundingAllocated), sub: `Utilized: ${fmt(kpis.totalFundingUtilized)}`, icon: BanknotesIcon },
          { label: "Active Coupons & Redemptions", value: `${kpis.activeCoupons ?? 0} / ${kpis.totalRedemptions ?? 0}`, sub: `Awards issued: ${kpis.totalAwardsIssued ?? 0}`, icon: TagIcon },
          { label: "Pending Reviews", value: (kpis.pendingApplications ?? 0) + (kpis.pendingFundingCount ?? 0), sub: `${kpis.pendingApplications ?? 0} apps · ${kpis.pendingFundingCount ?? 0} fundings`, icon: AcademicCapIcon },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm"
          >
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider">{card.label}</span>
              <card.icon className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-2">{card.value}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Create Programme Drawer */}
      {showProgForm && (
        <form
          onSubmit={createProgramme}
          className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Create Platform Benefit Programme</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              required
              placeholder="Programme Name"
              value={progForm.name}
              onChange={(e) => setProgForm({ ...progForm, name: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <select
              value={progForm.benefitType}
              onChange={(e) => setProgForm({ ...progForm, benefitType: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              {["GRANT", "SCHOLARSHIP", "PROMOTION", "SPONSORED_ACCESS", "FREE_ACCESS", "GROUP_ACCESS", "REFERRAL_REWARD"].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <select
              value={progForm.mechanism}
              onChange={(e) => setProgForm({ ...progForm, mechanism: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              {["PERCENTAGE_DISCOUNT", "FIXED_DISCOUNT", "FIXED_FUNDING", "FULL_FUNDING", "PARTIAL_FUNDING", "FREE_ENROLLMENT", "GROUP_ENTITLEMENT"].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <select
              value={progForm.resourceScope}
              onChange={(e) => setProgForm({ ...progForm, resourceScope: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              {["ALL", "MARKETPLACE_LISTING", "PRODUCT", "SERVICE", "DIGITAL_PRODUCT", "COURSE", "CLASS", "EVENT_TICKET", "RENTAL"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Per-Beneficiary Cap (KES)"
              value={progForm.perBeneficiaryAllocation}
              onChange={(e) => setProgForm({ ...progForm, perBeneficiaryAllocation: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <input
              type="number"
              placeholder="Discount % (optional)"
              value={progForm.discountPercentage}
              onChange={(e) => setProgForm({ ...progForm, discountPercentage: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <textarea
            placeholder="Eligibility criteria & programme description..."
            value={progForm.description}
            onChange={(e) => setProgForm({ ...progForm, description: e.target.value })}
            rows={2}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowProgForm(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">
              Create Programme
            </button>
          </div>
        </form>
      )}

      {/* Create Coupon Drawer */}
      {showCouponForm && (
        <form
          onSubmit={createCoupon}
          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Create Platform Coupon</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              required
              placeholder="Coupon Name"
              value={couponForm.name}
              onChange={(e) => setCouponForm({ ...couponForm, name: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <input
              placeholder="Code (blank = auto-generate)"
              value={couponForm.code}
              onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <input
              type="number"
              required
              placeholder="Value (% or KES)"
              value={couponForm.value}
              onChange={(e) => setCouponForm({ ...couponForm, value: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <input
              type="number"
              placeholder="Max Redemptions"
              value={couponForm.maxTotalRedemptions}
              onChange={(e) => setCouponForm({ ...couponForm, maxTotalRedemptions: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCouponForm(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold">
              Issue Coupon
            </button>
          </div>
        </form>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {(
          [
            ["overview", "Overview & Verification"],
            ["programmes", `Programmes (${programmes.length})`],
            ["coupons", `Coupons (${coupons.length})`],
            ["applications", `Applications (${applications.length})`],
            ["audit", `Audit Trail (${auditLogs.length})`],
          ] as Array<[TabKey, string]>
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
              tab === k
                ? "bg-emerald-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === "overview" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
              <ShieldCheckIcon className="h-4 w-4 text-emerald-500" />
              Sponsor Funding Deposits Awaiting Verification
            </h3>
            {!overview?.pendingFundings?.length ? (
              <p className="text-xs text-slate-500">No pending sponsor funding deposits.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.pendingFundings.map((f: any) => (
                  <div key={f.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {f.sponsor?.name} — {f.currency} {Number(f.amount).toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Source: {f.fundingSource} · Ref: {f.paymentReference || "N/A"} · Programme: {f.programme?.name || "General Pool"}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => verifyFunding(f.sponsorId, f.id, true)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                      >
                        <CheckCircleIcon className="h-3.5 w-3.5" /> Verify &amp; Credit
                      </button>
                      <button
                        onClick={() => verifyFunding(f.sponsorId, f.id, false)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                      >
                        <XCircleIcon className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "programmes" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-black">
              <tr>
                <th className="px-4 py-3">Programme</th>
                <th className="px-4 py-3">Type / Mode</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Funding (Alloc / Rem)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {programmes.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{p.name}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.benefitType} · {p.fundingMode}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.resourceScope}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {p.remainingFunding !== null ? `${fmt(p.totalFundingAllocated)} / ${fmt(p.remainingFunding)}` : "Seller Discount"}
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => toggleProgrammeStatus(p.id, p.status)}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {p.status === "ACTIVE" ? "Pause" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
              {programmes.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No benefit programmes created yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "coupons" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-black">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Value</th>
                <th className="px-4 py-3">Redemptions</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {coupons.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">{c.code}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{c.name}</td>
                  <td className="px-4 py-3">{c.mechanism === "PERCENTAGE_DISCOUNT" ? `${c.value}%` : fmt(c.value)}</td>
                  <td className="px-4 py-3">{c.currentRedemptions} / {c.maxTotalRedemptions ?? "∞"}</td>
                  <td className="px-4 py-3">{c.status}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => toggleCouponStatus(c.id, c.status)}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {c.status === "ACTIVE" ? "Pause" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
              {coupons.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No coupons created yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "applications" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {applications.map((a) => (
            <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {a.applicantName} ({a.applicantEmail}) — {a.programme?.name}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Requested: {a.currency} {Number(a.requestedAmount).toLocaleString()} · Status: <strong>{a.status}</strong>
                </div>
                {a.statement && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{a.statement}</p>}
              </div>
              {["SUBMITTED", "UNDER_REVIEW"].includes(a.status) && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => reviewApp(a.id, "APPROVE")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                  >
                    Approve &amp; Issue Award
                  </button>
                  <button
                    onClick={() => reviewApp(a.id, "REJECT")}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
          {applications.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-500">No grant or scholarship applications found.</div>
          )}
        </div>
      )}

      {tab === "audit" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {auditLogs.map((log) => (
            <div key={log.id} className="p-3.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2.5">
                <ClipboardDocumentListIcon className="h-4 w-4 text-slate-400" />
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">{log.action}</span>
                  <span className="text-slate-500 ml-2">{log.entityType} #{log.entityId.slice(-6)}</span>
                </div>
              </div>
              <span className="text-[11px] text-slate-400">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
          {auditLogs.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-500">No audit records yet.</div>
          )}
        </div>
      )}
    </div>
  );
}
