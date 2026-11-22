"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  XMarkIcon,
  ShieldExclamationIcon,
  PlusIcon,
  TrashIcon,
  ClockIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";
import { RouteItem, StoreOption, WhitelistItem, statusBadgeClasses } from "./types";

interface RouteDetailDrawerProps {
  routeId: string | null;
  stores: StoreOption[];
  onClose: () => void;
  onUpdated: () => void;
  onToast: (type: "success" | "error", msg: string) => void;
}

export default function RouteDetailDrawer({
  routeId,
  stores,
  onClose,
  onUpdated,
  onToast,
}: RouteDetailDrawerProps) {
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<{
    route: RouteItem;
    dependenciesDetail: any[];
    dependents: any[];
    whitelists: WhitelistItem[];
    auditHistory: any[];
    health: any;
  } | null>(null);

  const [testingNotes, setTestingNotes] = useState("");
  const [rolesInput, setRolesInput] = useState("");
  const [depsInput, setDepsInput] = useState("");
  const [expiresAtInput, setExpiresAtInput] = useState("");
  const [rolloutPct, setRolloutPct] = useState<number>(100);
  const [devVersion, setDevVersion] = useState("");
  const [featureOwner, setFeatureOwner] = useState("");
  const [actionReason, setActionReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Quick Add Test Store
  const [quickStoreId, setQuickStoreId] = useState("");
  const [quickReason, setQuickReason] = useState("Controlled testing access");

  const loadDetail = useCallback(async () => {
    if (!routeId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/super-admin/route-access/routes/${encodeURIComponent(routeId)}`
      );
      const json = await res.json();
      if (json.success) {
        setDetail(json.data);
        const r: RouteItem = json.data.route;
        setTestingNotes(r.testingNotes || "");
        setRolesInput((r.requiredRoles || []).join(", "));
        setDepsInput((r.dependencies || []).join(", "));
        setExpiresAtInput(r.expiresAt ? r.expiresAt.slice(0, 16) : "");
        setRolloutPct(r.rolloutPercentage ?? 100);
        setDevVersion(r.developmentVersion || "");
        setFeatureOwner(r.featureOwner || "");
      } else {
        onToast("error", json.error || "Failed to load route details");
      }
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setLoading(false);
    }
  }, [routeId, onToast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (!routeId) return null;

  const runAction = async (action: string, extraPayload: Record<string, any> = {}) => {
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/super-admin/route-access/routes/${encodeURIComponent(routeId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            reason: actionReason || `Executed ${action}`,
            ...extraPayload,
          }),
        }
      );
      const json = await res.json();
      if (!json.success) throw new Error(json.error || `Failed action ${action}`);
      onToast("success", `Route updated (${action}).`);
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddTestStore = async () => {
    if (!quickStoreId) {
      onToast("error", "Select a store to whitelist.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/super-admin/route-access/whitelists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: "ROUTE",
          targetKey: routeId,
          companyIds: [quickStoreId],
          testingReason: quickReason || "Controlled route testing",
          featureVersion: devVersion || null,
          expiresAt: expiresAtInput ? new Date(expiresAtInput).toISOString() : null,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Failed to whitelist store");
      setQuickStoreId("");
      onToast("success", "Store whitelisted for this route.");
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeWhitelist = async (wlId: string) => {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/super-admin/route-access/whitelists/${wlId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Failed to remove store");
      onToast("success", "Store removed from route whitelist.");
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
              Route Policy Inspector
            </p>
            <h2 className="text-lg font-black text-slate-900 dark:text-white font-mono truncate mt-0.5">
              {detail?.route?.httpMethod} {detail?.route?.pathPattern || routeId}
            </h2>
            <p className="text-xs text-slate-500 truncate">{detail?.route?.sourceFile}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {loading || !detail ? (
          <div className="py-12 text-center text-xs text-slate-500">Loading route metadata...</div>
        ) : (
          <div className="space-y-6 text-xs">
            {/* Metadata & Health */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="text-[10px] uppercase font-bold text-slate-500">Status</p>
                <span className={`inline-flex mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${statusBadgeClasses(detail.route.status)}`}>
                  {detail.route.status}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="text-[10px] uppercase font-bold text-slate-500">Access Scope</p>
                <p className="font-bold text-slate-900 dark:text-white mt-1">{detail.route.accessScope}</p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="text-[10px] uppercase font-bold text-slate-500">Module / Vertical</p>
                <p className="font-bold text-slate-900 dark:text-white mt-1">
                  {detail.route.module} / {detail.route.vertical}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="text-[10px] uppercase font-bold text-slate-500">Health</p>
                <p className={`font-black mt-1 ${detail.health?.isHealthy ? "text-emerald-600" : "text-rose-500"}`}>
                  {detail.health?.isHealthy ? "HEALTHY" : detail.health?.isExpired ? "EXPIRED" : "RESTRICTED/OFF"}
                </p>
              </div>
            </div>

            {detail.health?.isCriticalProtected && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center gap-2.5 text-amber-800 dark:text-amber-300 font-semibold">
                <ShieldExclamationIcon className="h-5 w-5 shrink-0" />
                <span>
                  Critical Infrastructure Safeguard: This route cannot be disabled or restricted via toggles.
                </span>
              </div>
            )}

            {/* Quick Management Actions */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="font-black uppercase tracking-wider text-[10px] text-slate-500">
                Quick Management Actions
              </p>
              <div className="flex flex-wrap gap-2">
                <button disabled={submitting} onClick={() => runAction("ACTIVATE")} className="px-3 py-1.5 rounded-xl font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25">Activate</button>
                <button disabled={submitting || detail.health?.isCriticalProtected} onClick={() => runAction("DEACTIVATE")} className="px-3 py-1.5 rounded-xl font-bold bg-rose-500/15 text-rose-700 dark:text-rose-400 hover:bg-rose-500/25 disabled:opacity-40">Deactivate</button>
                <button disabled={submitting || detail.health?.isCriticalProtected} onClick={() => runAction("MARK_DEVELOPMENT")} className="px-3 py-1.5 rounded-xl font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500/25 disabled:opacity-40">Mark Development</button>
                <button disabled={submitting || detail.health?.isCriticalProtected} onClick={() => runAction("MARK_TESTING")} className="px-3 py-1.5 rounded-xl font-bold bg-sky-500/15 text-sky-700 dark:text-sky-400 hover:bg-sky-500/25 disabled:opacity-40">Mark Testing</button>
                <button disabled={submitting || detail.health?.isCriticalProtected} onClick={() => runAction("RESTRICT_SUPER_ADMIN")} className="px-3 py-1.5 rounded-xl font-bold bg-purple-500/15 text-purple-700 dark:text-purple-400 hover:bg-purple-500/25 disabled:opacity-40">Restrict Super Admin</button>
                <button disabled={submitting || detail.health?.isCriticalProtected} onClick={() => runAction("RESTRICT_SELECTED_STORES")} className="px-3 py-1.5 rounded-xl font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-500/25 disabled:opacity-40">Restrict Selected Stores</button>
                <button disabled={submitting || detail.health?.isCriticalProtected} onClick={() => runAction("RESTRICT_SELECTED_ROLES", { requiredRoles: rolesInput.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean) })} className="px-3 py-1.5 rounded-xl font-bold bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-40">Restrict Selected Roles</button>
                <button disabled={submitting} onClick={() => runAction("EXTEND_TESTING", { extendDays: 14 })} className="px-3 py-1.5 rounded-xl font-bold bg-sky-500/10 text-sky-600 dark:text-sky-300 inline-flex items-center gap-1"><ClockIcon className="h-3.5 w-3.5" /> +14d Testing</button>
                {!detail.route.isManaged && (
                  <button disabled={submitting} onClick={() => runAction("APPROVE_DISCOVERED")} className="px-3 py-1.5 rounded-xl font-bold bg-emerald-600 text-white">Approve Discovered</button>
                )}
                <button disabled={submitting} onClick={() => runAction("RESET_DEFAULT")} className="px-3 py-1.5 rounded-xl font-bold bg-slate-200 dark:bg-slate-800 inline-flex items-center gap-1"><ArrowPathIcon className="h-3.5 w-3.5" /> Reset Default</button>
              </div>
            </div>

            {/* Editable Policy Parameters */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="font-black uppercase tracking-wider text-[10px] text-slate-500">
                Policy & Testing Metadata
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Required Roles (comma separated)</label>
                  <input value={rolesInput} onChange={(e) => setRolesInput(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Module/Route Dependencies</label>
                  <input value={depsInput} onChange={(e) => setDepsInput(e.target.value)} placeholder="services.core, ai.infrastructure" className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Access Expiration</label>
                  <input type="datetime-local" value={expiresAtInput} onChange={(e) => setExpiresAtInput(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Rollout Percentage (0-100%)</label>
                  <input type="number" min={0} max={100} value={rolloutPct} onChange={(e) => setRolloutPct(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Development Version</label>
                  <input value={devVersion} onChange={(e) => setDevVersion(e.target.value)} placeholder="e.g. v2.4.0-beta" className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Feature Owner</label>
                  <input value={featureOwner} onChange={(e) => setFeatureOwner(e.target.value)} placeholder="team-platform" className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Testing Notes</label>
                <textarea rows={2} value={testingNotes} onChange={(e) => setTestingNotes(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
              </div>
              <div>
                <label className="block font-bold mb-1">Audit Reason</label>
                <input value={actionReason} onChange={(e) => setActionReason(e.target.value)} placeholder="Why are you updating this route?" className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
              </div>
              <div className="flex justify-end">
                <button
                  disabled={submitting}
                  onClick={() =>
                    runAction("UPDATE_POLICY", {
                      requiredRoles: rolesInput.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean),
                      dependencies: depsInput.split(",").map((s) => s.trim()).filter(Boolean),
                      expiresAt: expiresAtInput ? new Date(expiresAtInput).toISOString() : null,
                      rolloutPercentage: rolloutPct,
                      developmentVersion: devVersion || null,
                      featureOwner: featureOwner || null,
                      testingNotes: testingNotes || null,
                    })
                  }
                  className="px-4 py-2 rounded-xl font-black bg-amber-500 text-slate-950 hover:bg-amber-400"
                >
                  Save Policy Metadata
                </button>
              </div>
            </div>

            {/* Test Store Whitelist Management */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="font-black uppercase tracking-wider text-[10px] text-slate-500">
                Authorized Test Stores ({detail.whitelists.filter((w) => w.isActive).length})
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <select value={quickStoreId} onChange={(e) => setQuickStoreId(e.target.value)} className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
                  <option value="">Select store to grant access...</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.slug}) {s.isSuperAdminOwned ? "[SuperAdmin Store]" : ""}
                    </option>
                  ))}
                </select>
                <input value={quickReason} onChange={(e) => setQuickReason(e.target.value)} placeholder="Testing reason" className="px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
                <button
                  disabled={submitting}
                  onClick={handleAddTestStore}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl font-bold bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950"
                >
                  <PlusIcon className="h-4 w-4" /> Add Store
                </button>
              </div>

              <div className="space-y-2">
                {detail.whitelists.map((w) => (
                  <div key={w.id} className="p-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {w.companyName || w.companyId} ({w.companySlug || "tenant"}){" "}
                        {!w.isActive && <span className="text-rose-500">[REVOKED]</span>}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {w.testingReason || "No reason"} • Expires: {w.expiresAt ? new Date(w.expiresAt).toLocaleString() : "Never"}
                      </p>
                    </div>
                    {w.isActive && (
                      <button
                        onClick={() => handleRevokeWhitelist(w.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                        title="Remove Store"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Dependencies & Existing Protection Signals */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="font-black uppercase tracking-wider text-[10px] text-slate-500">
                Architecture & Auth Signals
              </p>
              <p><strong>Middleware Protected:</strong> {detail.route.middlewareProtected ? "Yes" : "No"}</p>
              <p><strong>Server Protected:</strong> {detail.route.serverProtected ? "Yes" : "No"} ({detail.route.existingAuthMechanisms?.join(", ") || "none"})</p>
              <p><strong>Last Modified By:</strong> {detail.route.lastModifiedByEmail || "System Discovery"} {detail.route.lastModifiedAt ? `(${new Date(detail.route.lastModifiedAt).toLocaleString()})` : ""}</p>
              <p><strong>Recommended Policy:</strong> {detail.route.recommendedPolicy}</p>
            </div>

            {/* Inline Access Audit History */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="font-black uppercase tracking-wider text-[10px] text-slate-500">
                Route Change History ({detail.auditHistory.length})
              </p>
              {detail.auditHistory.length === 0 ? (
                <p className="text-slate-500">No changes logged for this route yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {detail.auditHistory.map((h: any, idx: number) => (
                    <div key={h.id || idx} className="p-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="flex justify-between font-bold">
                        <span className="text-amber-600 dark:text-amber-400">{h.action}</span>
                        <span className="text-[10px] text-slate-400">{new Date(h.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">{h.actorEmail} — {h.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
