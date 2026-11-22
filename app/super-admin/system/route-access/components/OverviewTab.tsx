"use client";

import React, { useState } from "react";
import {
  ShieldCheckIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  ArrowUturnLeftIcon,
  CameraIcon,
  CheckCircleIcon,
  LockClosedIcon,
  ServerStackIcon,
} from "@heroicons/react/24/outline";

interface OverviewTabProps {
  overview: any;
  onRefresh: () => void;
  onToast: (type: "success" | "error", msg: string) => void;
  onNavigateTab: (tab: string, extraFilter?: Record<string, string>) => void;
}

export default function OverviewTab({
  overview,
  onRefresh,
  onToast,
  onNavigateTab,
}: OverviewTabProps) {
  const [savingConfig, setSavingConfig] = useState(false);
  const [snapLabel, setSnapLabel] = useState("");
  const [creatingSnap, setCreatingSnap] = useState(false);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);

  if (!overview) {
    return (
      <div className="p-8 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
        Loading platform route access telemetry...
      </div>
    );
  }

  const { summary, securityWarnings = [], recentChanges = [], snapshots = [], config, cacheStats } = overview;

  const kpis: Array<{
    label: string;
    value: number;
    tone: string;
    filter: Record<string, string>;
  }> = [
      { label: "Total Registered Routes", value: summary.totalRoutes, tone: "text-slate-900 dark:text-white", filter: {} },
      { label: "Active Routes", value: summary.activeRoutes, tone: "text-emerald-600 dark:text-emerald-400", filter: { status: "ACTIVE" } },
      { label: "Development Routes", value: summary.developmentRoutes, tone: "text-amber-600 dark:text-amber-400", filter: { status: "DEVELOPMENT" } },
      { label: "Testing Routes", value: summary.testingRoutes, tone: "text-sky-600 dark:text-sky-400", filter: { status: "TESTING" } },
      { label: "Restricted Routes", value: summary.restrictedRoutes, tone: "text-purple-600 dark:text-purple-400", filter: { status: "RESTRICTED" } },
      { label: "Disabled Routes", value: summary.disabledRoutes, tone: "text-rose-600 dark:text-rose-400", filter: { status: "DISABLED" } },
      { label: "Unmanaged / Pending", value: summary.unmanagedRoutes, tone: "text-orange-600 dark:text-orange-400", filter: { managed: "unmanaged" } },
      { label: "Expired Access", value: summary.expiredAccessRoutes + summary.expiredWhitelists, tone: "text-rose-600 dark:text-rose-400", filter: { expired: "true" } },
    ];

  const handleConfigPatch = async (patch: Record<string, any>) => {
    setSavingConfig(true);
    try {
      const res = await fetch("/api/super-admin/route-access/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Failed to save config");
      onToast("success", "Global access policy configuration updated across cluster.");
      onRefresh();
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCreateSnapshot = async () => {
    if (!snapLabel.trim()) {
      onToast("error", "Enter a label for the recovery snapshot.");
      return;
    }
    setCreatingSnap(true);
    try {
      const res = await fetch("/api/super-admin/route-access/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: snapLabel.trim(), reason: "Super Admin manual snapshot" }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Snapshot creation failed");
      setSnapLabel("");
      onToast("success", "Emergency recovery snapshot created.");
      onRefresh();
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setCreatingSnap(false);
    }
  };

  const handleRollback = async (snapshotId: string, label: string) => {
    if (!window.confirm(`Restore ALL route policies, feature flags, and whitelists to snapshot "${label}"?`)) {
      return;
    }
    setRollingBackId(snapshotId);
    try {
      const res = await fetch("/api/super-admin/route-access/emergency-rollback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshotId, confirmRollback: true }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Rollback failed");
      onToast("success", `Rolled back policies to snapshot "${label}".`);
      onRefresh();
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setRollingBackId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <button
            key={k.label}
            onClick={() => onNavigateTab("inventory", k.filter)}
            className="text-left p-5 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 hover:border-amber-500/40 transition-all shadow-sm dark:shadow-none"
          >
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              {k.label}
            </p>
            <p className={`text-2xl sm:text-3xl font-black mt-1.5 ${k.tone}`}>
              {Number(k.value || 0).toLocaleString()}
            </p>
          </button>
        ))}
      </div>

      {/* Secondary KPI strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Capability Feature Flags</p>
            <p className="text-xl font-black text-slate-900 dark:text-white mt-1">
              {summary.activeFeatureFlags} / {summary.totalFeatureFlags} Active
            </p>
          </div>
          <button
            onClick={() => onNavigateTab("flags")}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
          >
            Manage Flags
          </button>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Active Tenant Whitelists</p>
            <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              {summary.activeWhitelists} Store Grants
            </p>
          </div>
          <button
            onClick={() => onNavigateTab("whitelists")}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
          >
            Whitelists
          </button>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Cluster Policy Version</p>
            <p className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
              v{cacheStats?.clusterPolicyVersion || config?.policyVersion || 1}
            </p>
            <p className="text-[11px] text-slate-500">
              Redis: {cacheStats?.isRedisConnected ? "Connected" : "In-Memory Fallback"}
            </p>
          </div>
          <ServerStackIcon className="h-8 w-8 text-amber-500/70" />
        </div>
      </div>

      {/* Security Warnings + Global Policy Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Security Warnings */}
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <ExclamationTriangleIcon className="h-5 w-5 text-amber-500" />
              Security & Governance Warnings
            </h3>
            <span className="text-xs font-bold text-slate-500">{securityWarnings.length} alerts</span>
          </div>

          {securityWarnings.length === 0 ? (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 flex items-center gap-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircleIcon className="h-5 w-5 shrink-0" />
              <span>All routes reconciled and policy posture nominal.</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {securityWarnings.map((w: any) => (
                <div
                  key={w.code}
                  className={`p-3.5 rounded-2xl border text-xs ${w.severity === "HIGH"
                      ? "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 text-rose-800 dark:text-rose-300"
                      : "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 text-amber-800 dark:text-amber-300"
                    }`}
                >
                  <div className="flex items-center justify-between font-black text-[11px] uppercase tracking-wider mb-1">
                    <span>{w.code}</span>
                    <span>{w.severity}</span>
                  </div>
                  <p>{w.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Global Super Admin-Owned Store & Infrastructure Policy */}
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <LockClosedIcon className="h-5 w-5 text-amber-500" />
            Global Governance & Super Admin Store Policy
          </h3>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Super Admin-Owned Stores Development Access Policy
              </label>
              <select
                value={config?.superAdminOwnedStoresPolicy || "EXPLICIT_OPT_IN"}
                disabled={savingConfig}
                onChange={(e) => handleConfigPatch({ superAdminOwnedStoresPolicy: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold"
              >
                <option value="EXPLICIT_OPT_IN">EXPLICIT_OPT_IN — Require explicit whitelist grant (Recommended)</option>
                <option value="ALLOW_IN_NON_PROD">ALLOW_IN_NON_PROD — Auto-allow in development & staging</option>
                <option value="ALLOW_ALL_SUPER_ADMIN_STORES">ALLOW_ALL_SUPER_ADMIN_STORES — Auto-allow across all environments</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Development routes are never auto-exposed by store category alone.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="font-bold text-slate-700 dark:text-slate-300">Fail-Closed Privileged Routes</span>
                <input
                  type="checkbox"
                  checked={config?.failClosedForPrivileged ?? true}
                  disabled={savingConfig}
                  onChange={(e) => handleConfigPatch({ failClosedForPrivileged: e.target.checked })}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="font-bold text-slate-700 dark:text-slate-300">Fail-Open Public Discovery</span>
                <input
                  type="checkbox"
                  checked={config?.failOpenForPublic ?? true}
                  disabled={savingConfig}
                  onChange={(e) => handleConfigPatch({ failOpenForPublic: e.target.checked })}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Unmanaged Newly Discovered Route Mode
              </label>
              <select
                value={config?.unmanagedRouteMode || "ALLOW_AND_LOG"}
                disabled={savingConfig}
                onChange={(e) => handleConfigPatch({ unmanagedRouteMode: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-semibold"
              >
                <option value="ALLOW_AND_LOG">ALLOW_AND_LOG — Safe migration (do not block legacy production routes)</option>
                <option value="RESTRICT_NON_PUBLIC">RESTRICT_NON_PUBLIC — Block unmanaged admin endpoints</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Policy Changes & Emergency Snapshots */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <ClockIcon className="h-5 w-5 text-sky-500" />
              Recent Policy Changes
            </h3>
            <button
              onClick={() => onNavigateTab("audit")}
              className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline"
            >
              View Full Audit Log
            </button>
          </div>
          {recentChanges.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No policy mutations recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {recentChanges.slice(0, 8).map((log: any, idx: number) => (
                <div key={log.id || idx} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">
                      <span className="text-amber-600 dark:text-amber-400">{log.action}</span> — {log.targetId}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {log.actorEmail} • {log.reason || "No reason provided"}
                    </p>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {log.createdAt ? new Date(log.createdAt).toLocaleString() : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Emergency Recovery Snapshots */}
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheckIcon className="h-5 w-5 text-emerald-500" />
            Emergency Snapshots & Policy Rollback
          </h3>

          <div className="flex gap-2">
            <input
              type="text"
              value={snapLabel}
              onChange={(e) => setSnapLabel(e.target.value)}
              placeholder="Snapshot label (e.g. Pre-Rollout Baseline)"
              className="flex-1 px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />
            <button
              onClick={handleCreateSnapshot}
              disabled={creatingSnap}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 hover:opacity-90 disabled:opacity-50"
            >
              <CameraIcon className="h-4 w-4" />
              {creatingSnap ? "Saving..." : "Take Snapshot"}
            </button>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {snapshots.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">No emergency snapshots saved yet.</p>
            ) : (
              snapshots.map((s: any) => (
                <div
                  key={s.id}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{s.label}</p>
                    <p className="text-[11px] text-slate-500">
                      v{s.policyVersion} • {s.routesCount} overrides, {s.whitelistsCount} whitelists •{" "}
                      {new Date(s.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRollback(s.id, s.label)}
                    disabled={rollingBackId === s.id}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                  >
                    <ArrowUturnLeftIcon className="h-3.5 w-3.5" />
                    {rollingBackId === s.id ? "Restoring..." : "Rollback"}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
