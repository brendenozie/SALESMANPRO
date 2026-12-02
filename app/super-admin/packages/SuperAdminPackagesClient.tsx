"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  CubeIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  CheckCircleIcon,
  SparklesIcon,
  TicketIcon,
} from "@heroicons/react/24/outline";

export default function SuperAdminPackagesClient() {
  const [packages, setPackages] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [ghubaOnly, setGhubaOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [runningCron, setRunningCron] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/super-admin/packages?search=${encodeURIComponent(search)}&ghubaOnly=${ghubaOnly}`,
      );
      const json = await res.json();
      if (json.success && json.data) {
        setPackages(json.data.packages || []);
        setStats(json.data.stats || null);
      }
    } finally {
      setLoading(false);
    }
  }, [search, ghubaOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRunRenewals = async () => {
    setRunningCron(true);
    setNotice(null);
    try {
      const res = await fetch("/api/cron/package-renewals", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Run failed");
      const d = json.data || {};
      setNotice(
        `Renewal & expiry sweep complete: ${d.expiredPackages || 0} expired, ${d.renewalsProcessed || 0} subscription renewals queued.`,
      );
      load();
    } catch (err: any) {
      setNotice(err?.message || "Failed to run renewal worker");
    } finally {
      setRunningCron(false);
    }
  };

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2.5">
            <CubeIcon className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
            Platform Packages &amp; Entitlements
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Cross-store oversight for merchant packages, Ghuba marketplace bundles, customer entitlements, and subscription renewals.
          </p>
        </div>
        <button
          type="button"
          disabled={runningCron}
          onClick={handleRunRenewals}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          <ArrowPathIcon className={`w-4 h-4 ${runningCron ? "animate-spin" : ""}`} />
          {runningCron ? "Running Sweep..." : "Run Renewal & Expiry Sweep"}
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-sm font-medium">
          {notice}
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Total Store Packages", value: `${stats.totalPackages} (${stats.publishedPackages} live)`, icon: CubeIcon },
            { label: "Published on Ghuba", value: stats.ghubaPackages, icon: SparklesIcon },
            { label: "Active Customer Entitlements", value: stats.activeEntitlements, icon: TicketIcon },
            { label: "Net Package GMV", value: `KES ${Number(stats.netRevenue || 0).toLocaleString()}`, icon: CheckCircleIcon },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5"
              >
                <Icon className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mb-2" />
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
                <p className="text-2xl font-bold mt-1">{card.value}</p>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <MagnifyingGlassIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by package or store name..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={ghubaOnly}
            onChange={(e) => setGhubaOnly(e.target.checked)}
          />
          Ghuba Marketplace Only
        </label>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Package</th>
              <th className="px-4 py-3">Store</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Components / Sold</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Loading platform packages...
                </td>
              </tr>
            ) : packages.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No packages found.
                </td>
              </tr>
            ) : (
              packages.map((pkg) => (
                <tr key={pkg.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-semibold">{pkg.name}</td>
                  <td className="px-4 py-3">
                    {pkg.company ? (
                      <a
                        href={`/admin/${pkg.company.slug}/packages`}
                        className="text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        {pkg.company.name}
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">{pkg.packageType.replace(/_/g, " ")}</td>
                  <td className="px-4 py-3 font-medium">
                    {pkg.currency} {Number(pkg.basePrice || 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {pkg._count?.components || 0} items • {pkg._count?.customerPackages || 0} sold
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        pkg.isPublished
                          ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600"
                      }`}
                    >
                      {pkg.isPublished ? (pkg.showOnGhuba ? "Live + Ghuba" : "Live") : "Draft"}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
