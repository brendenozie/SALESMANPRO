"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  CubeIcon,
  CurrencyDollarIcon,
  SparklesIcon,
  CheckCircleIcon,
  ClockIcon,
  XCircleIcon,
  ArrowPathIcon,
  PencilSquareIcon,
  PlusIcon,
  BuildingStorefrontIcon,
  UserGroupIcon,
  ShieldCheckIcon,
  ArrowTrendingUpIcon,
  ReceiptPercentIcon,
} from "@heroicons/react/24/outline";

interface Props {
  slug: string;
}

export default function GhubaCapacityAdminClient({ slug }: Props) {
  const [activeTab, setActiveTab] = useState<"packages" | "transactions" | "adjust" | "analytics">("analytics");
  const [analytics, setAnalytics] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [audits, setAudits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Manual Grant State
  const [targetCompanyId, setTargetCompanyId] = useState("");
  const [grantSlots, setGrantSlots] = useState("50");
  const [grantReason, setGrantReason] = useState("");
  const [grantNotes, setGrantNotes] = useState("");

  // Edit Package State
  const [editingPkg, setEditingPkg] = useState<any | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [analyticsRes, packagesRes, purchasesRes] = await Promise.all([
        fetch("/api/admin/ghuba/capacity/analytics"),
        fetch("/api/admin/ghuba/capacity/packages"),
        fetch("/api/admin/ghuba/capacity/purchases"),
      ]);

      const [analyticsData, packagesData, purchasesData] = await Promise.all([
        analyticsRes.json(),
        packagesRes.json(),
        purchasesRes.json(),
      ]);

      if (analyticsData.success) setAnalytics(analyticsData);
      if (packagesData.success) setPackages(packagesData.packages || []);
      if (purchasesData.success) {
        setTransactions(purchasesData.purchases || []);
        setAudits(purchasesData.audits || []);
      }
    } catch (err) {
      console.error("Failed to load admin capacity data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPkg) return;
    setActionLoading(true);
    setMessage(null);

    try {
      const res = await fetch("/api/admin/ghuba/capacity/packages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingPkg),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to update package");

      setMessage({ text: "Package updated successfully!", type: "success" });
      setEditingPkg(null);
      await loadData();
    } catch (err: any) {
      setMessage({ text: err.message, type: "error" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleManualGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    setMessage(null);

    try {
      const res = await fetch("/api/admin/ghuba/capacity/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: targetCompanyId.trim(),
          slotsDelta: Number(grantSlots),
          reason: grantReason.trim(),
          notes: grantNotes.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to adjust capacity");

      setMessage({ text: data.message, type: "success" });
      setTargetCompanyId("");
      setGrantReason("");
      setGrantNotes("");
      await loadData();
    } catch (err: any) {
      setMessage({ text: err.message, type: "error" });
    } finally {
      setActionLoading(false);
    }
  };

  const summary = analytics?.summary || {};

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-slate-900 dark:text-white">
              Ghuba Marketplace Monetization & Capacity
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-black uppercase">
              Superadmin
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Centrally manage listing allowances, capacity packages, transparent pricing, and conversion funnels.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {message && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold border flex items-center justify-between ${
            message.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-800"
              : "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/30 dark:border-red-800"
          }`}
        >
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <span className="text-xs text-slate-500 font-bold uppercase tracking-wider">
            Total Capacity Revenue
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              KES {(summary.totalCapacityRevenue || 0).toLocaleString()}
            </span>
            <span className="text-xs text-emerald-600 font-bold">
              {summary.payingSellersCount || 0} paying sellers
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            {summary.totalPurchasedSlots || 0} slots permanently purchased
          </p>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <span className="text-xs text-slate-500 font-bold uppercase tracking-wider">
            Free to Paid Capacity
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-amber-600 dark:text-amber-400">
              {summary.freeToPaidCapacityConversionRate || 0}%
            </span>
            <span className="text-xs text-slate-500 font-medium">
              {summary.totalSellers || 0} total sellers
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            {summary.sellersApproachingLimit || 0} sellers approaching limit (≥80%)
          </p>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <span className="text-xs text-slate-500 font-bold uppercase tracking-wider">
            SalesmanPro Conversion
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
              {summary.ghubaToSalesmanProConversionRate || 0}%
            </span>
            <span className="text-xs text-indigo-600 font-bold">
              {summary.subscribedToSalesmanPro || 0} subscribed
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Full business subscriptions from Ghuba</p>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <span className="text-xs text-slate-500 font-bold uppercase tracking-wider">
            Catalog Utilization
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {summary.overallUtilizationPercent || 0}%
            </span>
            <span className="text-xs text-slate-500 font-medium">
              {summary.totalActiveListings || 0} live items
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Avg {summary.averageListingsPerSeller || 0} items per active merchant
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 text-xs font-bold gap-6">
        <button
          onClick={() => setActiveTab("analytics")}
          className={`pb-3 border-b-2 transition-colors ${
            activeTab === "analytics"
              ? "border-amber-500 text-amber-600 dark:text-amber-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          Commercial Analytics
        </button>
        <button
          onClick={() => setActiveTab("packages")}
          className={`pb-3 border-b-2 transition-colors ${
            activeTab === "packages"
              ? "border-amber-500 text-amber-600 dark:text-amber-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          Package Configuration ({packages.length})
        </button>
        <button
          onClick={() => setActiveTab("transactions")}
          className={`pb-3 border-b-2 transition-colors ${
            activeTab === "transactions"
              ? "border-amber-500 text-amber-600 dark:text-amber-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          Purchases & Audit Log ({transactions.length})
        </button>
        <button
          onClick={() => setActiveTab("adjust")}
          className={`pb-3 border-b-2 transition-colors ${
            activeTab === "adjust"
              ? "border-amber-500 text-amber-600 dark:text-amber-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          Manual Grant / Adjustment
        </button>
      </div>

      {/* Tab: Analytics */}
      {activeTab === "analytics" && (
        <div className="space-y-6">
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Revenue Breakdown by Package
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-3">Package Name</th>
                    <th className="p-3">Transactions</th>
                    <th className="p-3">Total Slots Allocated</th>
                    <th className="p-3">Gross Revenue (KES)</th>
                    <th className="p-3">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analytics?.packageBreakdown?.map((pkg: any) => {
                    const share =
                      summary.totalCapacityRevenue > 0
                        ? Math.round((pkg.revenue / summary.totalCapacityRevenue) * 100)
                        : 0;

                    return (
                      <tr key={pkg.name}>
                        <td className="p-3 font-bold text-slate-900 dark:text-white">{pkg.name}</td>
                        <td className="p-3 text-slate-600 dark:text-slate-300">{pkg.count}</td>
                        <td className="p-3 text-emerald-600 font-bold">+{pkg.slots} slots</td>
                        <td className="p-3 font-black text-slate-900 dark:text-white">
                          KES {pkg.revenue.toLocaleString()}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div className="h-full bg-amber-500" style={{ width: `${share}%` }} />
                            </div>
                            <span className="text-[10px] text-slate-400">{share}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {(!analytics?.packageBreakdown || analytics.packageBreakdown.length === 0) && (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-400">
                        No capacity transactions recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Package Management */}
      {activeTab === "packages" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {packages.map((pkg) => (
              <div
                key={pkg.id}
                className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-base text-slate-900 dark:text-white">
                      {pkg.name}
                    </h4>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                        pkg.isActive
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                          : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {pkg.isActive ? "ACTIVE" : "DISABLED"}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500">{pkg.description}</p>

                  <div className="pt-2">
                    <span className="text-2xl font-black text-slate-900 dark:text-white">
                      {pkg.currency} {pkg.price.toLocaleString()}
                    </span>
                    {pkg.isPromotional && pkg.promoPrice && (
                      <span className="ml-2 text-xs font-bold text-red-500">
                        Promo: {pkg.currency} {pkg.promoPrice.toLocaleString()}
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 font-bold">
                    +{pkg.listingSlots} Permanent Listing Slots
                  </div>

                  <p className="text-[11px] text-slate-400">
                    Purchases count: {pkg._count?.purchases || 0}
                  </p>
                </div>

                <button
                  onClick={() => setEditingPkg({ ...pkg })}
                  className="w-full py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                >
                  <PencilSquareIcon className="w-4 h-4" />
                  <span>Configure Package</span>
                </button>
              </div>
            ))}
          </div>

          {/* Edit Package Modal / Form Drawer */}
          {editingPkg && (
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-amber-500/40 shadow-lg space-y-4">
              <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  Edit Package: {editingPkg.name}
                </h4>
                <button onClick={() => setEditingPkg(null)} className="text-xs text-slate-400">
                  Cancel
                </button>
              </div>

              <form onSubmit={handleSavePackage} className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block text-slate-500 mb-1 font-bold">Package Name</label>
                  <input
                    type="text"
                    value={editingPkg.name}
                    onChange={(e) => setEditingPkg({ ...editingPkg, name: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-500 mb-1 font-bold">Listing Slots</label>
                  <input
                    type="number"
                    value={editingPkg.listingSlots}
                    onChange={(e) => setEditingPkg({ ...editingPkg, listingSlots: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-500 mb-1 font-bold">Standard Price (KES)</label>
                  <input
                    type="number"
                    value={editingPkg.price}
                    onChange={(e) => setEditingPkg({ ...editingPkg, price: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
                    required
                  />
                </div>

                <div>
                  <label className="block text-slate-500 mb-1 font-bold">Promotional Price (KES)</label>
                  <input
                    type="number"
                    value={editingPkg.promoPrice || ""}
                    onChange={(e) =>
                      setEditingPkg({
                        ...editingPkg,
                        promoPrice: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder="Leave empty if none"
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>

                <div className="flex items-center gap-4 pt-5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingPkg.isPromotional}
                      onChange={(e) => setEditingPkg({ ...editingPkg, isPromotional: e.target.checked })}
                      className="rounded"
                    />
                    <span className="font-bold text-slate-700 dark:text-slate-300">Promo Active</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingPkg.isActive}
                      onChange={(e) => setEditingPkg({ ...editingPkg, isActive: e.target.checked })}
                      className="rounded"
                    />
                    <span className="font-bold text-slate-700 dark:text-slate-300">Visible in Store</span>
                  </label>
                </div>

                <div className="flex items-end justify-end gap-2 pt-4">
                  <button
                    type="button"
                    onClick={() => setEditingPkg(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black shadow-sm"
                  >
                    {actionLoading ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Tab: Transactions & Audit Log */}
      {activeTab === "transactions" && (
        <div className="space-y-6">
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Recent Capacity Purchases ({transactions.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Store</th>
                    <th className="p-3">Package / Slots</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Gateway & Ref</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="p-3 text-slate-500">
                        {new Date(t.createdAt).toLocaleDateString()}
                      </td>
                      <td className="p-3 font-bold text-slate-900 dark:text-white">
                        {t.company?.name || t.companyId}
                      </td>
                      <td className="p-3">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {t.package?.name || "Capacity"}
                        </span>
                        <span className="ml-1.5 text-emerald-600 font-bold">
                          +{t.slotsGranted} slots
                        </span>
                      </td>
                      <td className="p-3 font-bold">
                        {t.currency} {t.amountPaid.toLocaleString()}
                      </td>
                      <td className="p-3 text-[11px] font-mono text-slate-400">
                        {t.gateway} • {t.reference}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            t.status === "COMPLETED"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                              : t.status === "PENDING"
                              ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
                              : "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400"
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Trail */}
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Immutable Capacity Audit Log ({audits.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-3">Timestamp</th>
                    <th className="p-3">Store</th>
                    <th className="p-3">Action</th>
                    <th className="p-3">Delta</th>
                    <th className="p-3">Balance Before → After</th>
                    <th className="p-3">Auditable Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {audits.map((a) => (
                    <tr key={a.id}>
                      <td className="p-3 text-slate-500">
                        {new Date(a.createdAt).toLocaleString()}
                      </td>
                      <td className="p-3 font-bold text-slate-900 dark:text-white">
                        {a.company?.name || a.companyId}
                      </td>
                      <td className="p-3 font-black text-slate-700 dark:text-slate-300">
                        {a.action}
                      </td>
                      <td className="p-3 font-bold text-emerald-600">
                        {a.slotsDelta > 0 ? `+${a.slotsDelta}` : a.slotsDelta}
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-400">
                        {a.balanceBefore} → <strong className="text-slate-900 dark:text-white">{a.balanceAfter}</strong>
                      </td>
                      <td className="p-3 text-slate-500 max-w-xs truncate">{a.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Manual Grant / Adjustment */}
      {activeTab === "adjust" && (
        <div className="max-w-xl p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Manual Entitlement Adjustment
            </h3>
            <p className="text-xs text-slate-500">
              Directly grant promotional slots or adjust listing capacity for a specific merchant. Every adjustment is recorded in the permanent audit trail.
            </p>
          </div>

          <form onSubmit={handleManualGrant} className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-500 font-bold mb-1">Company / Store ID</label>
              <input
                type="text"
                value={targetCompanyId}
                onChange={(e) => setTargetCompanyId(e.target.value)}
                placeholder="e.g. 64a8b... or MongoDB ObjectId"
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
                required
              />
            </div>

            <div>
              <label className="block text-slate-500 font-bold mb-1">Slots Delta</label>
              <input
                type="number"
                value={grantSlots}
                onChange={(e) => setGrantSlots(e.target.value)}
                placeholder="+50 or -10"
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
                required
              />
              <span className="text-[11px] text-slate-400">
                Use positive numbers to add slots (e.g. 50), or negative to reduce.
              </span>
            </div>

            <div>
              <label className="block text-slate-500 font-bold mb-1">
                Mandatory Auditable Reason
              </label>
              <textarea
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                rows={2}
                placeholder="e.g. Approved promotional sponsorship for Nairobi Trade Expo"
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
                required
              />
            </div>

            <div>
              <label className="block text-slate-500 font-bold mb-1">Internal Reference / Ticket Notes</label>
              <input
                type="text"
                value={grantNotes}
                onChange={(e) => setGrantNotes(e.target.value)}
                placeholder="e.g. Ticket #4928"
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>

            <button
              type="submit"
              disabled={actionLoading}
              className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs shadow-md transition-all"
            >
              {actionLoading ? "Applying Adjustment..." : "Record & Apply Entitlement Adjustment"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

