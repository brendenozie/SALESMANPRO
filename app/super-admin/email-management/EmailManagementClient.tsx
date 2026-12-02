"use client";

import React, { useEffect, useState, useCallback } from "react";
import toast from "react-hot-toast";
import {
  EnvelopeIcon,
  Cog6ToothIcon,
  CubeIcon,
  ChartBarIcon,
  ShieldCheckIcon,
  PlusIcon,
  PencilSquareIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  NoSymbolIcon,
} from "@heroicons/react/24/outline";

type TabId = "CONFIG" | "PACKAGES" | "ANALYTICS" | "TENANTS";

const BILLING_CATEGORIES = [
  { key: "MARKETING", label: "Marketing Campaigns" },
  { key: "PROMOTIONAL", label: "Promotional Emails" },
  { key: "NEWSLETTER", label: "Newsletters" },
  { key: "BULK_CUSTOMER", label: "Bulk Customer Emails" },
  { key: "BUSINESS_COMM", label: "Business & Inbox Communications" },
  { key: "GENERAL_NOTIFICATION", label: "General Customer Notifications" },
  { key: "TRANSACTIONAL_AUTH", label: "OTP & Authentication (Auth)" },
  { key: "TRANSACTIONAL_SECURITY", label: "Critical Security Alerts" },
  { key: "TRANSACTIONAL_PAYMENT", label: "Payment & Receipt Confirmations" },
  { key: "TRANSACTIONAL_ORDER", label: "Order Confirmations & Updates" },
  { key: "TRANSACTIONAL_BOOKING", label: "Booking Confirmations" },
  { key: "SYSTEM", label: "Platform System Alerts" },
];

export default function EmailManagementClient() {
  const [activeTab, setActiveTab] = useState<TabId>("ANALYTICS");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [policy, setPolicy] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [search, setSearch] = useState("");

  // Package modal state
  const [editingPkg, setEditingPkg] = useState<any | null>(null);
  const [showPkgModal, setShowPkgModal] = useState(false);

  // Manual tenant adjustment modal state
  const [selectedAccount, setSelectedAccount] = useState<any | null>(null);
  const [adjustAction, setAdjustAction] = useState<
    "GRANT_CREDITS" | "DEDUCT_CREDITS" | "SET_FREE_ALLOWANCE" | "SUSPEND" | "RESTORE"
  >("GRANT_CREDITS");
  const [adjustAmount, setAdjustAmount] = useState<number>(100);
  const [adjustReason, setAdjustReason] = useState("");
  const [inspectData, setInspectData] = useState<any | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [polRes, pkgRes, anaRes] = await Promise.all([
        fetch("/api/super-admin/email-management/policy").then((r) => r.json()),
        fetch("/api/super-admin/email-management/packages").then((r) => r.json()),
        fetch(
          `/api/super-admin/email-management/analytics?search=${encodeURIComponent(search)}`
        ).then((r) => r.json()),
      ]);
      if (polRes.success) setPolicy(polRes.data);
      if (pkgRes.success) setPackages(pkgRes.data || []);
      if (anaRes.success) setAnalytics(anaRes.data);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load email management data");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleSavePolicy = async () => {
    if (!policy) return;
    setSaving(true);
    try {
      const res = await fetch("/api/super-admin/email-management/policy", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monetizationEnabled: Boolean(policy.monetizationEnabled),
          defaultFreeAllowance: Number(policy.defaultFreeAllowance),
          freeAllowanceResetFrequency: policy.freeAllowanceResetFrequency,
          freeAllowanceExpires: Boolean(policy.freeAllowanceExpires),
          defaultPaidExpiryMode: policy.defaultPaidExpiryMode,
          defaultPaidExpiryDays: policy.defaultPaidExpiryDays
            ? Number(policy.defaultPaidExpiryDays)
            : null,
          categoryPolicies: policy.categoryPolicies,
          warningThresholds: policy.warningThresholds || [80, 90, 100],
          lowPaidCreditThreshold: Number(policy.lowPaidCreditThreshold || 50),
          defaultDailySendLimit: Number(policy.defaultDailySendLimit || 500),
          defaultMonthlySendLimit: Number(policy.defaultMonthlySendLimit || 10000),
        }),
      }).then((r) => r.json());

      if (res.success) {
        setPolicy(res.data);
        toast.success("Global email policy updated");
      } else {
        toast.error(res.message || "Failed to save policy");
      }
    } catch {
      toast.error("Failed to save policy");
    } finally {
      setSaving(false);
    }
  };

  const openNewPackage = () => {
    setEditingPkg({
      name: "",
      description: "",
      emailCredits: 1000,
      price: 200,
      currency: "KES",
      isActive: true,
      isRecommended: false,
      isPromotional: false,
      promoLabel: "",
      isRecurringMonthly: false,
      expiryMode: policy?.defaultPaidExpiryMode || "END_OF_MONTH",
      expiryDays: 30,
      targetCompanyId: "",
      sortOrder: packages.length + 1,
    });
    setShowPkgModal(true);
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPkg) return;
    setSaving(true);
    try {
      const isEdit = Boolean(editingPkg.id);
      const res = await fetch("/api/super-admin/email-management/packages", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: editingPkg.id } : {}),
          name: editingPkg.name,
          description: editingPkg.description || null,
          emailCredits: Number(editingPkg.emailCredits),
          price: Number(editingPkg.price),
          currency: editingPkg.currency || "KES",
          isActive: Boolean(editingPkg.isActive),
          isRecommended: Boolean(editingPkg.isRecommended),
          isPromotional: Boolean(editingPkg.isPromotional),
          promoLabel: editingPkg.promoLabel || null,
          isRecurringMonthly: Boolean(editingPkg.isRecurringMonthly),
          expiryMode: editingPkg.expiryMode,
          expiryDays:
            editingPkg.expiryMode === "FIXED_DAYS"
              ? Number(editingPkg.expiryDays || 30)
              : null,
          targetCompanyId: editingPkg.targetCompanyId?.trim() || null,
          sortOrder: Number(editingPkg.sortOrder || 0),
        }),
      }).then((r) => r.json());

      if (res.success) {
        toast.success(isEdit ? "Package updated (new version saved)" : "Package created");
        setShowPkgModal(false);
        setEditingPkg(null);
        fetchAll();
      } else {
        toast.error(res.message || "Failed to save package");
      }
    } catch {
      toast.error("Failed to save package");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePackage = async (pkg: any) => {
    try {
      const res = await fetch("/api/super-admin/email-management/packages", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pkg.id, isActive: !pkg.isActive }),
      }).then((r) => r.json());
      if (res.success) {
        toast.success(pkg.isActive ? "Package disabled" : "Package enabled");
        fetchAll();
      }
    } catch {
      toast.error("Failed to toggle package");
    }
  };

  const handleInspectAccount = async (account: any) => {
    setSelectedAccount(account);
    setInspectData(null);
    setAdjustReason("");
    try {
      const res = await fetch(
        `/api/super-admin/email-management/adjust?companyId=${account.companyId}`
      ).then((r) => r.json());
      if (res.success) setInspectData(res.data);
    } catch {
      toast.error("Failed to load store ledger");
    }
  };

  const handleApplyAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount || !adjustReason.trim()) {
      toast.error("Audit reason is required");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/super-admin/email-management/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: selectedAccount.companyId,
          action: adjustAction,
          amount:
            adjustAction === "SUSPEND" || adjustAction === "RESTORE"
              ? undefined
              : Number(adjustAmount),
          reason: adjustReason.trim(),
        }),
      }).then((r) => r.json());

      if (res.success) {
        toast.success("Adjustment applied and audited");
        setAdjustReason("");
        fetchAll();
        handleInspectAccount(selectedAccount);
      } else {
        toast.error(res.message || "Adjustment failed");
      }
    } catch {
      toast.error("Adjustment failed");
    } finally {
      setSaving(false);
    }
  };

  const summary = analytics?.summary || {};

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <EnvelopeIcon className="w-7 h-7 text-indigo-600" />
            Email Monetization & Credit Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Control free allowances, top-up packages, category billing policies, usage analytics, and store credit ledgers.
          </p>
        </div>
        <button
          onClick={fetchAll}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
        >
          <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: "ANALYTICS", label: "Usage & Revenue", icon: ChartBarIcon },
          { id: "PACKAGES", label: "Top-Up Packages", icon: CubeIcon },
          { id: "CONFIG", label: "Global Policy", icon: Cog6ToothIcon },
          { id: "TENANTS", label: "Store Accounts & Audit", icon: ShieldCheckIcon },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TabId)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
                active
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ANALYTICS */}
      {activeTab === "ANALYTICS" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <p className="text-xs font-medium text-slate-500 uppercase">Total Emails Sent</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {(summary.totalEmailsSent || 0).toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Free: {(summary.totalFreeSent || 0).toLocaleString()} · Paid:{" "}
                {(summary.totalPaidSent || 0).toLocaleString()} · Protected:{" "}
                {(summary.totalProtectedSent || 0).toLocaleString()}
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <p className="text-xs font-medium text-slate-500 uppercase">Top-Up Revenue</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1">
                KES {(summary.totalRevenue || 0).toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 mt-2">
                {summary.completedPurchases || 0} purchases ·{" "}
                {(summary.totalCreditsPurchased || 0).toLocaleString()} credits sold
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <p className="text-xs font-medium text-slate-500 uppercase">Remaining Store Credits</p>
              <p className="text-2xl font-bold text-indigo-700 mt-1">
                {(summary.totalPaidCreditsRemaining || 0).toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Free remaining: {(summary.totalFreeCreditsRemaining || 0).toLocaleString()} across{" "}
                {summary.totalAccounts || 0} stores
              </p>
            </div>
            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <p className="text-xs font-medium text-slate-500 uppercase">Failed & Bounced</p>
              <p className="text-2xl font-bold text-rose-600 mt-1">
                {((summary.totalFailed || 0) + (summary.bouncedEmails || 0)).toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Failed dispatches: {summary.totalFailed || 0} · Bounces: {summary.bouncedEmails || 0}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Consumers */}
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-3">
                Top Email-Consuming Stores
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 border-b">
                      <th className="pb-2">Store</th>
                      <th className="pb-2 text-right">Sent</th>
                      <th className="pb-2 text-right">Free Used</th>
                      <th className="pb-2 text-right">Paid Bal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(analytics?.topConsumers || []).map((acc: any) => (
                      <tr key={acc.id}>
                        <td className="py-2 font-medium text-slate-800">
                          {acc.company?.name || acc.companyId}
                        </td>
                        <td className="py-2 text-right">{acc.totalEmailsSent.toLocaleString()}</td>
                        <td className="py-2 text-right">
                          {acc.freeAllowanceUsed}/{acc.freeAllowanceTotal}
                        </td>
                        <td className="py-2 text-right font-medium text-indigo-700">
                          {acc.paidCreditsBalance.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                    {(!analytics?.topConsumers || analytics.topConsumers.length === 0) && (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-400">
                          No email usage recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Purchases */}
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-3">
                Recent Top-Up Purchases
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 border-b">
                      <th className="pb-2">Store</th>
                      <th className="pb-2 text-right">Credits</th>
                      <th className="pb-2 text-right">Amount</th>
                      <th className="pb-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(analytics?.recentPurchases || []).map((tx: any) => (
                      <tr key={tx.id}>
                        <td className="py-2 font-medium text-slate-800">
                          {tx.company?.name || tx.companyId}
                          <div className="text-xs text-slate-400">{tx.gateway || "—"}</div>
                        </td>
                        <td className="py-2 text-right">+{tx.creditsDelta.toLocaleString()}</td>
                        <td className="py-2 text-right">
                          {tx.currency || "KES"} {(tx.amountPaid || 0).toLocaleString()}
                        </td>
                        <td className="py-2 text-right">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              tx.status === "COMPLETED"
                                ? "bg-emerald-100 text-emerald-700"
                                : tx.status === "PENDING"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {tx.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {(!analytics?.recentPurchases || analytics.recentPurchases.length === 0) && (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-400">
                          No top-up purchases yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PACKAGES */}
      {activeTab === "PACKAGES" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600">
              All packages are loaded dynamically from the database. Editing a package creates a new version without altering past purchases.
            </p>
            <button
              onClick={openNewPackage}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
            >
              <PlusIcon className="w-4 h-4" />
              Create Package
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {packages.map((pkg) => (
              <div
                key={pkg.id}
                className={`bg-white rounded-xl border p-5 flex flex-col justify-between ${
                  pkg.isRecommended ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200"
                } ${!pkg.isActive ? "opacity-60" : ""}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-slate-900">{pkg.name}</h3>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      v{pkg.version || 1}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {pkg.isRecommended && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-medium">
                        Recommended
                      </span>
                    )}
                    {pkg.isPromotional && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">
                        {pkg.promoLabel || "Promo"}
                      </span>
                    )}
                    {pkg.isRecurringMonthly && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 font-medium">
                        Monthly
                      </span>
                    )}
                    {pkg.targetCompany && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium">
                        Custom: {pkg.targetCompany.name}
                      </span>
                    )}
                  </div>
                  <p className="text-3xl font-extrabold text-slate-900 mt-4">
                    {pkg.currency} {Number(pkg.price).toLocaleString()}
                  </p>
                  <p className="text-sm font-semibold text-indigo-600 mt-1">
                    {Number(pkg.emailCredits).toLocaleString()} emails
                  </p>
                  <p className="text-xs text-slate-500 mt-2">
                    Expiry:{" "}
                    {pkg.expiryMode === "NEVER"
                      ? "Never expires"
                      : pkg.expiryMode === "FIXED_DAYS"
                      ? `${pkg.expiryDays || 30} days`
                      : "End of month"}
                  </p>
                  {pkg.description && (
                    <p className="text-xs text-slate-500 mt-2">{pkg.description}</p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-100">
                  <button
                    onClick={() => {
                      setEditingPkg({
                        ...pkg,
                        targetCompanyId: pkg.targetCompanyId || "",
                      });
                      setShowPkgModal(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
                  >
                    <PencilSquareIcon className="w-4 h-4" />
                    Edit
                  </button>
                  <button
                    onClick={() => handleTogglePackage(pkg)}
                    className={`text-xs font-medium px-2.5 py-1 rounded ${
                      pkg.isActive
                        ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
                        : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    }`}
                  >
                    {pkg.isActive ? "Disable" : "Enable"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL POLICY */}
      {activeTab === "CONFIG" && policy && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <label className="flex items-center justify-between p-4 rounded-lg border border-slate-200">
              <div>
                <span className="text-sm font-semibold text-slate-900">
                  Enable Email Monetization
                </span>
                <p className="text-xs text-slate-500">
                  Enforce free allowances and paid credits on metered store emails.
                </p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(policy.monetizationEnabled)}
                onChange={(e) =>
                  setPolicy({ ...policy, monetizationEnabled: e.target.checked })
                }
                className="h-5 w-5 text-indigo-600 rounded"
              />
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Free Email Allowance
              </label>
              <input
                type="number"
                min={0}
                value={policy.defaultFreeAllowance}
                onChange={(e) =>
                  setPolicy({ ...policy, defaultFreeAllowance: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Free Allowance Reset Frequency
              </label>
              <select
                value={policy.freeAllowanceResetFrequency}
                onChange={(e) =>
                  setPolicy({ ...policy, freeAllowanceResetFrequency: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              >
                <option value="YEARLY">Yearly (Annual Reset)</option>
                <option value="MONTHLY">Monthly Reset</option>
                <option value="NEVER">One-Time Lifetime Allowance</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Paid Credit Expiry
              </label>
              <select
                value={policy.defaultPaidExpiryMode}
                onChange={(e) =>
                  setPolicy({ ...policy, defaultPaidExpiryMode: e.target.value })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              >
                <option value="END_OF_MONTH">End of Month</option>
                <option value="FIXED_DAYS">Fixed Number of Days</option>
                <option value="NEVER">Never Expire</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Low Paid Credit Warning Threshold
              </label>
              <input
                type="number"
                min={0}
                value={policy.lowPaidCreditThreshold}
                onChange={(e) =>
                  setPolicy({ ...policy, lowPaidCreditThreshold: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <label className="flex items-center justify-between p-4 rounded-lg border border-slate-200">
              <div>
                <span className="text-sm font-semibold text-slate-900">
                  Unused Free Emails Expire on Reset
                </span>
                <p className="text-xs text-slate-500">
                  When disabled, unused free emails roll over to the next period.
                </p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(policy.freeAllowanceExpires)}
                onChange={(e) =>
                  setPolicy({ ...policy, freeAllowanceExpires: e.target.checked })
                }
                className="h-5 w-5 text-indigo-600 rounded"
              />
            </label>
          </div>

          {/* Category Billing Policies */}
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              Email Category Billing Policies
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {BILLING_CATEGORIES.map((cat) => (
                <div
                  key={cat.key}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800">{cat.label}</p>
                    <p className="text-xs text-slate-500">{cat.key}</p>
                  </div>
                  <select
                    value={policy.categoryPolicies?.[cat.key] || "METERED"}
                    onChange={(e) =>
                      setPolicy({
                        ...policy,
                        categoryPolicies: {
                          ...policy.categoryPolicies,
                          [cat.key]: e.target.value,
                        },
                      })
                    }
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="METERED">Metered (Consumes Credits)</option>
                    <option value="PROTECTED_PLATFORM_FUNDED">
                      Protected (Platform-Funded)
                    </option>
                    <option value="PROTECTED_FREE">Protected (Free Exempt)</option>
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleSavePolicy}
              disabled={saving}
              className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Global Policy"}
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: TENANTS & MANUAL ADJUSTMENTS */}
      {activeTab === "TENANTS" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900">Store Email Accounts</h2>
              <input
                type="text"
                placeholder="Search store name or slug..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm w-64"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b">
                    <th className="pb-2">Store</th>
                    <th className="pb-2 text-right">Free Rem</th>
                    <th className="pb-2 text-right">Paid Credits</th>
                    <th className="pb-2 text-center">Status</th>
                    <th className="pb-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(analytics?.accounts || []).map((acc: any) => {
                    const freeRem = Math.max(
                      0,
                      acc.freeAllowanceTotal - acc.freeAllowanceUsed
                    );
                    return (
                      <tr key={acc.id} className="hover:bg-slate-50">
                        <td className="py-2.5">
                          <div className="font-medium text-slate-900">
                            {acc.company?.name || acc.companyId}
                          </div>
                          <div className="text-xs text-slate-400">
                            /{acc.company?.slug || acc.companyId}
                          </div>
                        </td>
                        <td className="py-2.5 text-right">
                          {freeRem} / {acc.freeAllowanceTotal}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-indigo-700">
                          {acc.paidCreditsBalance.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-center">
                          {acc.isSuspended ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-rose-100 text-rose-700">
                              <NoSymbolIcon className="w-3 h-3" /> Suspended
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-700">
                              <CheckCircleIcon className="w-3 h-3" /> Active
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            onClick={() => handleInspectAccount(acc)}
                            className="text-xs font-medium text-indigo-600 hover:underline"
                          >
                            Manage / Audit
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Selected Store Admin Panel */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Manual Administration</h2>
            {!selectedAccount ? (
              <p className="text-sm text-slate-500">
                Select a store from the table to grant/deduct credits, adjust free allowance, suspend/restore sending, or inspect its immutable ledger.
              </p>
            ) : (
              <form onSubmit={handleApplyAdjustment} className="space-y-4">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-sm font-bold text-slate-900">
                    {selectedAccount.company?.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    Free remaining:{" "}
                    {Math.max(
                      0,
                      selectedAccount.freeAllowanceTotal - selectedAccount.freeAllowanceUsed
                    )}{" "}
                    · Paid: {selectedAccount.paidCreditsBalance.toLocaleString()}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Action
                  </label>
                  <select
                    value={adjustAction}
                    onChange={(e) => setAdjustAction(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="GRANT_CREDITS">Grant Complimentary Credits</option>
                    <option value="DEDUCT_CREDITS">Deduct Paid Credits</option>
                    <option value="SET_FREE_ALLOWANCE">Set Custom Free Allowance</option>
                    <option value="SUSPEND">Suspend Metered Sending</option>
                    <option value="RESTORE">Restore Email Sending</option>
                  </select>
                </div>

                {adjustAction !== "SUSPEND" && adjustAction !== "RESTORE" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Quantity (Emails)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={adjustAmount}
                      onChange={(e) => setAdjustAmount(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Audit Reason (Required)
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="e.g., Promotional onboarding bonus or billing correction"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? "Applying..." : "Apply Audited Adjustment"}
                </button>

                {inspectData && (
                  <div className="pt-3 border-t border-slate-200 space-y-2">
                    <p className="text-xs font-bold text-slate-700 uppercase">
                      Recent Credit Ledger ({inspectData.creditTransactions?.length || 0})
                    </p>
                    <div className="max-h-48 overflow-y-auto space-y-1.5 text-xs">
                      {(inspectData.creditTransactions || []).slice(0, 10).map((tx: any) => (
                        <div
                          key={tx.id}
                          className="p-2 rounded bg-slate-50 border border-slate-100 flex justify-between"
                        >
                          <div>
                            <span className="font-semibold">{tx.type}</span>
                            <div className="text-slate-500 truncate max-w-[160px]">
                              {tx.reason || tx.gateway || "—"}
                            </div>
                          </div>
                          <div className="text-right">
                            <span
                              className={
                                tx.creditsDelta >= 0
                                  ? "text-emerald-700 font-semibold"
                                  : "text-rose-700 font-semibold"
                              }
                            >
                              {tx.creditsDelta >= 0 ? "+" : ""}
                              {tx.creditsDelta}
                            </span>
                            <div className="text-slate-400">Bal: {tx.balanceAfter}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      )}

      {/* PACKAGE MODAL */}
      {showPkgModal && editingPkg && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePackage}
            className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-lg font-bold text-slate-900">
              {editingPkg.id ? "Edit Top-Up Package" : "Create Top-Up Package"}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Package Name
                </label>
                <input
                  type="text"
                  required
                  value={editingPkg.name}
                  onChange={(e) => setEditingPkg({ ...editingPkg, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editingPkg.emailCredits}
                  onChange={(e) =>
                    setEditingPkg({ ...editingPkg, emailCredits: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Price ({editingPkg.currency || "KES"})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={editingPkg.price}
                  onChange={(e) =>
                    setEditingPkg({ ...editingPkg, price: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Expiry Mode
                </label>
                <select
                  value={editingPkg.expiryMode}
                  onChange={(e) =>
                    setEditingPkg({ ...editingPkg, expiryMode: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  <option value="END_OF_MONTH">End of Month</option>
                  <option value="FIXED_DAYS">Fixed Days</option>
                  <option value="NEVER">Never Expire</option>
                </select>
              </div>

              {editingPkg.expiryMode === "FIXED_DAYS" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expiry Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editingPkg.expiryDays || 30}
                    onChange={(e) =>
                      setEditingPkg({ ...editingPkg, expiryDays: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              )}

              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editingPkg.description || ""}
                  onChange={(e) =>
                    setEditingPkg({ ...editingPkg, description: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Store Company ID (Optional — leave blank for all stores)
                </label>
                <input
                  type="text"
                  value={editingPkg.targetCompanyId || ""}
                  onChange={(e) =>
                    setEditingPkg({ ...editingPkg, targetCompanyId: e.target.value })
                  }
                  placeholder="Optional MongoDB Company ID for custom store package"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-sm">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingPkg.isRecommended)}
                  onChange={(e) =>
                    setEditingPkg({ ...editingPkg, isRecommended: e.target.checked })
                  }
                />
                Recommended
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingPkg.isPromotional)}
                  onChange={(e) =>
                    setEditingPkg({ ...editingPkg, isPromotional: e.target.checked })
                  }
                />
                Promotional
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingPkg.isRecurringMonthly)}
                  onChange={(e) =>
                    setEditingPkg({
                      ...editingPkg,
                      isRecurringMonthly: e.target.checked,
                    })
                  }
                />
                Recurring Monthly
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => {
                  setShowPkgModal(false);
                  setEditingPkg(null);
                }}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Package"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
