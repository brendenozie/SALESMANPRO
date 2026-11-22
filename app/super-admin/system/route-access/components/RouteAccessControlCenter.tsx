"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  AdjustmentsHorizontalIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";
import OverviewTab from "./OverviewTab";
import RouteInventoryTab from "./RouteInventoryTab";
import RouteDetailDrawer from "./RouteDetailDrawer";
import FeatureFlagsTab from "./FeatureFlagsTab";
import TenantWhitelistTab from "./TenantWhitelistTab";
import DiscoveryReconcileTab from "./DiscoveryReconcileTab";
import AuditAndSimulatorTab from "./AuditAndSimulatorTab";
import { StoreOption } from "./types";

type TabId = "overview" | "inventory" | "flags" | "whitelists" | "reconcile" | "audit";

export default function RouteAccessControlCenter() {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [overview, setOverview] = useState<any>(null);
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [inventoryFilter, setInventoryFilter] = useState<Record<string, string> | undefined>(undefined);
  const [toast, setToast] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  const showToast = useCallback((type: "success" | "error", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const [ovRes, stRes] = await Promise.all([
        fetch("/api/super-admin/route-access/overview"),
        fetch("/api/super-admin/route-access/stores"),
      ]);
      const [ovJson, stJson] = await Promise.all([ovRes.json(), stRes.json()]);
      if (ovJson.success) setOverview(ovJson.data);
      if (stJson.success) setStores(stJson.data.stores || []);
    } catch (err: any) {
      showToast("error", err.message || "Failed to load Route & Feature Access data");
    }
  }, [showToast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleNavigateTab = (tab: string, extraFilter?: Record<string, string>) => {
    if (extraFilter) setInventoryFilter(extraFilter);
    setActiveTab(tab as TabId);
  };

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "overview", label: "Overview & Health" },
    { id: "inventory", label: "Route Inventory" },
    { id: "flags", label: "Feature Flags" },
    { id: "whitelists", label: "Tenant Whitelists" },
    { id: "reconcile", label: "Discovery & Sync" },
    { id: "audit", label: "Audit Logs & Simulator" },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-start gap-3">
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400">
            <AdjustmentsHorizontalIcon className="h-7 w-7" />
          </div>
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-500">
              System Management • Server-Enforced Governance
            </span>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
              Route & Feature Access Control Center
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Centralized control over application routes, capability flags, tenant testing whitelists, and server-side security boundaries.
            </p>
          </div>
        </div>

        <button
          onClick={loadOverview}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500/40 shadow-sm dark:shadow-none"
        >
          <ArrowPathIcon className="h-4 w-4" />
          Refresh Telemetry
        </button>
      </header>

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2.5 ${
            toast.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircleIcon className="h-5 w-5 shrink-0" />
          ) : (
            <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
              activeTab === t.id
                ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 shadow-sm"
                : "bg-white dark:bg-slate-900/70 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === "overview" && (
        <OverviewTab
          overview={overview}
          onRefresh={loadOverview}
          onToast={showToast}
          onNavigateTab={handleNavigateTab}
        />
      )}

      {activeTab === "inventory" && (
        <RouteInventoryTab
          stores={stores}
          initialFilters={inventoryFilter}
          onSelectRoute={(id) => setSelectedRouteId(id)}
          onRefreshOverview={loadOverview}
          onToast={showToast}
        />
      )}

      {activeTab === "flags" && (
        <FeatureFlagsTab onRefreshOverview={loadOverview} onToast={showToast} />
      )}

      {activeTab === "whitelists" && (
        <TenantWhitelistTab
          stores={stores}
          onRefreshOverview={loadOverview}
          onToast={showToast}
        />
      )}

      {activeTab === "reconcile" && (
        <DiscoveryReconcileTab
          onSelectRoute={(id) => setSelectedRouteId(id)}
          onRefreshOverview={loadOverview}
          onToast={showToast}
        />
      )}

      {activeTab === "audit" && (
        <AuditAndSimulatorTab stores={stores} onToast={showToast} />
      )}

      {/* Route Detail Slide-over Drawer */}
      <RouteDetailDrawer
        routeId={selectedRouteId}
        stores={stores}
        onClose={() => setSelectedRouteId(null)}
        onUpdated={loadOverview}
        onToast={showToast}
      />
    </div>
  );
}
