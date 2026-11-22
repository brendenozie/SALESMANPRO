"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ArrowPathIcon, CheckCircleIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";

interface DiscoveryReconcileTabProps {
  onSelectRoute: (routeId: string) => void;
  onRefreshOverview: () => void;
  onToast: (type: "success" | "error", msg: string) => void;
}

export default function DiscoveryReconcileTab({
  onSelectRoute,
  onRefreshOverview,
  onToast,
}: DiscoveryReconcileTabProps) {
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const runDryScan = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/super-admin/route-access/reconcile");
      const json = await res.json();
      if (json.success) {
        setReport(json.data.report);
      } else {
        onToast("error", json.error || "Discovery scan failed");
      }
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    runDryScan();
  }, [runDryScan]);

  const handleSafeSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/super-admin/route-access/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "SYNC_SAFE" }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Reconciliation failed");
      setReport(json.data.report);
      onToast("success", `Safe reconciliation complete (${json.data.appliedCount} changes synced without blocking production).`);
      onRefreshOverview();
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setSyncing(false);
    }
  };

  if (loading || !report) {
    return (
      <div className="p-8 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
        Scanning Next.js App Router, API handlers, and Server Actions...
      </div>
    );
  }

  const sections = [
    { title: "Newly Discovered Routes", items: report.newRoutes || [], tone: "text-sky-600 dark:text-sky-400" },
    { title: "Removed / Orphaned Routes", items: report.removedRoutes || [], tone: "text-rose-600 dark:text-rose-400" },
    { title: "Unregistered / Pending Review", items: report.unregisteredRoutes || [], tone: "text-amber-600 dark:text-amber-400" },
    { title: "Changed Authorization Implementations", items: report.changedAuthImpl || [], tone: "text-purple-600 dark:text-purple-400" },
    { title: "Changed Path Patterns", items: report.changedPatterns || [], tone: "text-indigo-600 dark:text-indigo-400" },
    { title: "Stale Route Configurations", items: report.staleConfigs || [], tone: "text-orange-600 dark:text-orange-400" },
    { title: "APIs Missing Explicit Auth / Policy Signals", items: report.apisMissingPolicies || [], tone: "text-rose-600 dark:text-rose-400" },
  ];

  return (
    <div className="space-y-6 text-xs">
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-black text-slate-900 dark:text-white">
            Automated Route Discovery & Registry Reconciliation
          </h3>
          <p className="text-slate-500 mt-1">
            Codebase scan: <strong>{report.codebaseCounts.totalEntries}</strong> entries ({report.codebaseCounts.pages} pages, {report.codebaseCounts.apiHandlers} API handlers, {report.codebaseCounts.serverActions} server actions) • Registry: <strong>{report.registryCounts.totalManagedOrKnown}</strong>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={runDryScan}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowPathIcon className="h-4 w-4" />
            Re-Scan Codebase
          </button>
          <button
            onClick={handleSafeSync}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-black bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            <CheckCircleIcon className="h-4 w-4" />
            {syncing ? "Syncing..." : "Safe Sync Registry"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {sections.map((sec) => (
          <div
            key={sec.title}
            className="p-5 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className={`font-black text-sm ${sec.tone}`}>{sec.title}</h4>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-bold">
                {sec.items.length}
              </span>
            </div>

            {sec.items.length === 0 ? (
              <p className="text-slate-500 flex items-center gap-1.5">
                <CheckCircleIcon className="h-4 w-4 text-emerald-500" />
                Zero drift detected in this category.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {sec.items.slice(0, 50).map((item: any, idx: number) => (
                  <div
                    key={`${item.routeId}-${idx}`}
                    onClick={() => onSelectRoute(item.routeId)}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-amber-500/40 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900 dark:text-white truncate">
                        {item.httpMethod} {item.pathPattern}
                      </span>
                      <ExclamationTriangleIcon className="h-4 w-4 text-amber-500 shrink-0" />
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">{item.sourceFile} — {item.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
