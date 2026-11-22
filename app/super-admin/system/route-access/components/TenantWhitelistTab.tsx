"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  BuildingStorefrontIcon,
  PlusIcon,
  TrashIcon,
  ClockIcon,
  CheckBadgeIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { FeatureFlagItem, RouteItem, StoreOption, WhitelistItem } from "./types";

interface TenantWhitelistTabProps {
  stores: StoreOption[];
  onRefreshOverview: () => void;
  onToast: (type: "success" | "error", msg: string) => void;
}

export default function TenantWhitelistTab({
  stores,
  onRefreshOverview,
  onToast,
}: TenantWhitelistTabProps) {
  const [whitelists, setWhitelists] = useState<WhitelistItem[]>([]);
  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [flags, setFlags] = useState<FeatureFlagItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Grant Form State
  const [targetType, setTargetType] = useState<"ROUTE" | "FEATURE_FLAG" | "MODULE">("ROUTE");
  const [targetKey, setTargetKey] = useState("");
  const [routeSearch, setRouteSearch] = useState("");
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([]);
  const [storeSearch, setStoreSearch] = useState("");
  const [onlySuperAdminStores, setOnlySuperAdminStores] = useState(false);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [expiresAt, setExpiresAt] = useState("");
  const [testingReason, setTestingReason] = useState("");
  const [featureVersion, setFeatureVersion] = useState("v1.0.0-beta");
  const [submitting, setSubmitting] = useState(false);

  // Filter current whitelists
  const [filterStoreId, setFilterStoreId] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [wlRes, rtRes, flRes] = await Promise.all([
        fetch("/api/super-admin/route-access/whitelists"),
        fetch("/api/super-admin/route-access/routes?pageSize=100&sortBy=pathPattern"),
        fetch("/api/super-admin/route-access/flags"),
      ]);
      const [wlJson, rtJson, flJson] = await Promise.all([
        wlRes.json(),
        rtRes.json(),
        flRes.json(),
      ]);
      if (wlJson.success) setWhitelists(wlJson.data.whitelists || []);
      if (rtJson.success) setRoutes(rtJson.data.items || []);
      if (flJson.success) setFlags(flJson.data.flags || []);
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Search routes when typing in routeSearch
  useEffect(() => {
    if (targetType !== "ROUTE") return;
    const t = setTimeout(async () => {
      const q = routeSearch.trim();
      const res = await fetch(
        `/api/super-admin/route-access/routes?pageSize=50${q ? `&q=${encodeURIComponent(q)}` : ""}`
      );
      const json = await res.json();
      if (json.success) setRoutes(json.data.items || []);
    }, 200);
    return () => clearTimeout(t);
  }, [routeSearch, targetType]);

  const toggleStore = (id: string) => {
    setSelectedStoreIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleRole = (role: string) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((x) => x !== role) : [...prev, role]
    );
  };

  const toggleUser = (uid: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]
    );
  };

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetKey) {
      onToast("error", "Select a route, feature flag, or module target.");
      return;
    }
    if (selectedStoreIds.length === 0) {
      onToast("error", "Select at least one eligible store.");
      return;
    }
    if (!testingReason.trim()) {
      onToast("error", "Provide a testing reason for audit logging.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/super-admin/route-access/whitelists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          targetKey,
          companyIds: selectedStoreIds,
          allowedUserIds: selectedUserIds,
          allowedRoles: selectedRoles,
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
          testingReason: testingReason.trim(),
          featureVersion: featureVersion.trim() || null,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Failed to grant whitelist");

      onToast("success", `Granted whitelist access to ${json.data.grantedCount} store(s).`);
      setSelectedStoreIds([]);
      setSelectedUserIds([]);
      setSelectedRoles([]);
      setTestingReason("");
      loadData();
      onRefreshOverview();
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleWhitelistAction = async (id: string, action: "EXTEND" | "REVOKE" | "REACTIVATE") => {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/super-admin/route-access/whitelists/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          extendDays: 14,
          revokeReason: action === "REVOKE" ? "Revoked by Super Admin" : undefined,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Action failed");
      onToast("success", `Whitelist ${action.toLowerCase()} completed.`);
      loadData();
      onRefreshOverview();
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredStores = stores.filter((s) => {
    if (onlySuperAdminStores && !s.isSuperAdminOwned) return false;
    if (!storeSearch.trim()) return true;
    const q = storeSearch.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.slug.toLowerCase().includes(q) ||
      (s.domain || "").toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  const selectedStoresStaff = stores
    .filter((s) => selectedStoreIds.includes(s.id))
    .flatMap((s) => s.staffUsers.map((u) => ({ ...u, storeName: s.name })));

  const visibleWhitelists = whitelists.filter((w) => {
    if (filterStoreId && w.companyId !== filterStoreId) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Grant Whitelist Form */}
      <form
        onSubmit={handleGrant}
        className="p-6 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-5 text-xs"
      >
        <div>
          <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <BuildingStorefrontIcon className="h-5 w-5 text-amber-500" />
            Grant Controlled Testing & Tenant Whitelist Access
          </h3>
          <p className="text-slate-500 mt-0.5">
            Select a route, capability feature flag, or module, then authorize specific stores, roles, or users with an explicit expiration and audit reason.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold mb-1">1. Target Type</label>
            <select
              value={targetType}
              onChange={(e) => {
                setTargetType(e.target.value as any);
                setTargetKey("");
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
            >
              <option value="ROUTE">Route / Endpoint</option>
              <option value="FEATURE_FLAG">Capability Feature Flag</option>
              <option value="MODULE">Platform Module</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block font-bold mb-1">2. Select Target ({targetType})</label>
            {targetType === "ROUTE" && (
              <div className="space-y-2">
                <input
                  value={routeSearch}
                  onChange={(e) => setRouteSearch(e.target.value)}
                  placeholder="Type to search routes (e.g. /admin/[slug]/job-cards or /api/ai)..."
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                />
                <select
                  value={targetKey}
                  onChange={(e) => setTargetKey(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono"
                >
                  <option value="">Select route...</option>
                  {routes.map((r) => (
                    <option key={r.routeId} value={r.routeId}>
                      [{r.status}] {r.httpMethod} {r.pathPattern} ({r.module})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetType === "FEATURE_FLAG" && (
              <select
                value={targetKey}
                onChange={(e) => setTargetKey(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
              >
                <option value="">Select feature flag...</option>
                {flags.map((f) => (
                  <option key={f.flagKey} value={f.flagKey}>
                    [{f.status}] {f.flagKey} — {f.name}
                  </option>
                ))}
              </select>
            )}

            {targetType === "MODULE" && (
              <input
                value={targetKey}
                onChange={(e) => setTargetKey(e.target.value)}
                placeholder="Enter module key (e.g. services, ai, pos, education)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
              />
            )}
          </div>
        </div>

        {/* Store Selection */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="font-bold">3. Select Eligible Stores ({selectedStoreIds.length} selected)</label>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
                <input
                  type="checkbox"
                  checked={onlySuperAdminStores}
                  onChange={(e) => setOnlySuperAdminStores(e.target.checked)}
                  className="accent-amber-500"
                />
                Super Admin Test Stores Only
              </label>
              <input
                value={storeSearch}
                onChange={(e) => setStoreSearch(e.target.value)}
                placeholder="Search stores..."
                className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-2 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            {filteredStores.length === 0 ? (
              <p className="col-span-3 py-4 text-center text-slate-500">
                No stores found (or database unreachable).
              </p>
            ) : (
              filteredStores.map((s) => {
                const checked = selectedStoreIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={`p-2.5 rounded-xl border cursor-pointer flex items-start gap-2 transition-colors ${
                      checked
                        ? "bg-amber-500/10 border-amber-500/40"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStore(s.id)}
                      className="mt-0.5 accent-amber-500"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {s.name}{" "}
                        {s.isSuperAdminOwned && (
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[9px] font-black">
                            SA TEST
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        /{s.slug} • {s.category} • {s.planName}
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>

        {/* Optional User/Role Scoping + Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block font-bold mb-1">4. Allowed Roles (Optional)</label>
            <div className="flex flex-wrap gap-1.5">
              {["ADMIN", "MANAGER", "STAFF", "AGENT", "CASHIER"].map((role) => (
                <button
                  type="button"
                  key={role}
                  onClick={() => toggleRole(role)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                    selectedRoles.includes(role)
                      ? "bg-amber-500 text-slate-950 border-amber-500"
                      : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">5. Expiration Date (Optional)</label>
            <input
              type="datetime-local"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">6. Feature Version</label>
            <input
              value={featureVersion}
              onChange={(e) => setFeatureVersion(e.target.value)}
              placeholder="e.g. v2.1.0-rc1"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">7. Testing Reason *</label>
            <input
              required
              value={testingReason}
              onChange={(e) => setTestingReason(e.target.value)}
              placeholder="Beta validation with pilot store"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
            />
          </div>
        </div>

        {selectedStoresStaff.length > 0 && (
          <div>
            <label className="block font-bold mb-1">
              Optional: Restrict to Specific Store Users ({selectedUserIds.length} selected; leave empty for all authorized store users)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {selectedStoresStaff.map((u) => (
                <button
                  type="button"
                  key={u.userId}
                  onClick={() => toggleUser(u.userId)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                    selectedUserIds.includes(u.userId)
                      ? "bg-sky-500 text-white border-sky-500"
                      : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {u.name} ({u.role} @ {u.storeName})
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            disabled={submitting}
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-black bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            <PlusIcon className="h-4 w-4" />
            {submitting ? "Granting..." : "Grant Controlled Whitelist Access"}
          </button>
        </div>
      </form>

      {/* Active Whitelist Table */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-black text-slate-900 dark:text-white">
            Current Tenant & Store Whitelist ({visibleWhitelists.length})
          </h3>
          <select
            value={filterStoreId}
            onChange={(e) => setFilterStoreId(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
          >
            <option value="">All Stores</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.slug})
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3 px-2">Store</th>
                <th className="py-3 px-2">Target</th>
                <th className="py-3 px-2">Scope (Users / Roles)</th>
                <th className="py-3 px-2">Version & Reason</th>
                <th className="py-3 px-2">Expiration</th>
                <th className="py-3 px-2">Authorization</th>
                <th className="py-3 px-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">Loading whitelists...</td>
                </tr>
              ) : visibleWhitelists.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">No store whitelist entries found.</td>
                </tr>
              ) : (
                visibleWhitelists.map((w) => (
                  <tr key={w.id}>
                    <td className="py-3 px-2">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {w.companyName || w.companyId}
                        {w.isSuperAdminOwnedStore && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9px] font-black">
                            SA STORE
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500">{w.companySlug || w.companyId}</p>
                    </td>
                    <td className="py-3 px-2">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                        {w.targetType}
                      </span>
                      <p className="font-mono font-bold mt-0.5">{w.targetKey}</p>
                    </td>
                    <td className="py-3 px-2">
                      <p>Roles: {w.allowedRoles?.length ? w.allowedRoles.join(", ") : "All Store Roles"}</p>
                      <p className="text-[11px] text-slate-500">
                        Users: {w.allowedUserIds?.length ? `${w.allowedUserIds.length} user(s)` : "All Store Users"}
                      </p>
                    </td>
                    <td className="py-3 px-2 max-w-xs">
                      <p className="font-bold">{w.featureVersion || "—"}</p>
                      <p className="text-[11px] text-slate-500 truncate">{w.testingReason || "—"}</p>
                    </td>
                    <td className="py-3 px-2">
                      {w.expiresAt ? new Date(w.expiresAt).toLocaleString() : "No Expiry"}
                    </td>
                    <td className="py-3 px-2">
                      {w.isCurrentlyAuthorized ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-[10px]">
                          <CheckBadgeIcon className="h-3.5 w-3.5" /> AUTHORIZED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold text-[10px]">
                          <XCircleIcon className="h-3.5 w-3.5" /> {w.isExpired ? "EXPIRED" : "REVOKED"}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-2 text-right space-x-1">
                      <button
                        disabled={submitting}
                        onClick={() => handleWhitelistAction(w.id, "EXTEND")}
                        className="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold hover:bg-sky-500/20 inline-flex items-center gap-1"
                      >
                        <ClockIcon className="h-3.5 w-3.5" /> +14d
                      </button>
                      {w.isActive ? (
                        <button
                          disabled={submitting}
                          onClick={() => handleWhitelistAction(w.id, "REVOKE")}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold hover:bg-rose-500/20 inline-flex items-center gap-1"
                        >
                          <TrashIcon className="h-3.5 w-3.5" /> Revoke
                        </button>
                      ) : (
                        <button
                          disabled={submitting}
                          onClick={() => handleWhitelistAction(w.id, "REACTIVATE")}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold hover:bg-emerald-500/20"
                        >
                          Restore
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
