"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  MagnifyingGlassIcon,
  FunnelIcon,
  ExclamationTriangleIcon,
  ShieldExclamationIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@heroicons/react/24/outline";
import { RouteItem, StoreOption, statusBadgeClasses, riskBadgeClasses } from "./types";

interface RouteInventoryTabProps {
  stores: StoreOption[];
  initialFilters?: Record<string, string>;
  onSelectRoute: (routeId: string) => void;
  onRefreshOverview: () => void;
  onToast: (type: "success" | "error", msg: string) => void;
}

export default function RouteInventoryTab({
  stores,
  initialFilters,
  onSelectRoute,
  onRefreshOverview,
  onToast,
}: RouteInventoryTabProps) {
  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [facets, setFacets] = useState<{ modules: string[]; verticals: string[] }>({
    modules: [],
    verticals: [],
  });
  const [pagination, setPagination] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 1 });

  // Multi-field search & filters
  const [q, setQ] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [verticalFilter, setVerticalFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState(initialFilters?.status || "ALL");
  const [scopeFilter, setScopeFilter] = useState("ALL");
  const [classFilter, setClassFilter] = useState("ALL");
  const [tenantFilter, setTenantFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [envFilter, setEnvFilter] = useState("all");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [managedFilter, setManagedFilter] = useState(initialFilters?.managed || "all");
  const [expiredFilter, setExpiredFilter] = useState(initialFilters?.expired || "");
  const [sortBy, setSortBy] = useState("pathPattern");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);

  // Bulk selection & confirmation dialog
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<string>("ACTIVATE");
  const [bulkConfirmModal, setBulkConfirmModal] = useState<{
    open: boolean;
    action: string;
    reason: string;
    submitting: boolean;
  }>({ open: false, action: "", reason: "", submitting: false });

  useEffect(() => {
    if (initialFilters) {
      if (initialFilters.status) setStatusFilter(initialFilters.status);
      if (initialFilters.managed) setManagedFilter(initialFilters.managed);
      if (initialFilters.expired) setExpiredFilter(initialFilters.expired);
      setPage(1);
    }
  }, [initialFilters]);

  const fetchRoutes = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (moduleFilter !== "all") params.set("module", moduleFilter);
      if (verticalFilter !== "all") params.set("vertical", verticalFilter);
      if (methodFilter !== "ALL") params.set("method", methodFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (scopeFilter !== "ALL") params.set("accessScope", scopeFilter);
      if (classFilter !== "ALL") params.set("routeClass", classFilter);
      if (tenantFilter) params.set("tenant", tenantFilter);
      if (roleFilter !== "ALL") params.set("role", roleFilter);
      if (envFilter !== "all") params.set("environment", envFilter);
      if (riskFilter !== "ALL") params.set("risk", riskFilter);
      if (managedFilter !== "all") params.set("managed", managedFilter);
      if (expiredFilter) params.set("expired", expiredFilter);
      params.set("sortBy", sortBy);
      params.set("sortDir", sortDir);
      params.set("page", String(page));
      params.set("pageSize", "25");

      const res = await fetch(`/api/super-admin/route-access/routes?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setRoutes(json.data.items || []);
        setPagination(json.data.pagination);
        if (json.data.facets) setFacets(json.data.facets);
      } else {
        onToast("error", json.error || "Failed to load route inventory");
      }
    } catch (err: any) {
      onToast("error", err.message || "Error querying routes");
    } finally {
      setLoading(false);
    }
  }, [
    q,
    moduleFilter,
    verticalFilter,
    methodFilter,
    statusFilter,
    scopeFilter,
    classFilter,
    tenantFilter,
    roleFilter,
    envFilter,
    riskFilter,
    managedFilter,
    expiredFilter,
    sortBy,
    sortDir,
    page,
    onToast,
  ]);

  useEffect(() => {
    const t = setTimeout(fetchRoutes, 150);
    return () => clearTimeout(t);
  }, [fetchRoutes]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    if (routes.every((r) => selectedIds.has(r.routeId))) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        routes.forEach((r) => next.delete(r.routeId));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        routes.forEach((r) => next.add(r.routeId));
        return next;
      });
    }
  };

  const executeBulkAction = async (action: string, reason: string) => {
    setBulkConfirmModal((p) => ({ ...p, submitting: true }));
    try {
      const isDisruptive = ["DEACTIVATE", "MARK_DEVELOPMENT", "MARK_TESTING", "RESTRICT_SUPER_ADMIN"].includes(action);
      const res = await fetch("/api/super-admin/route-access/routes/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          routeIds: Array.from(selectedIds),
          action,
          confirmDisruptive: isDisruptive,
          reason: reason || `Bulk ${action}`,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Bulk update failed");

      const skipped = json.data?.skippedCritical?.length || 0;
      onToast(
        "success",
        `Updated ${json.data.updatedCount} route(s).${skipped > 0 ? ` Skipped ${skipped} critical route(s).` : ""}`
      );
      setSelectedIds(new Set());
      setBulkConfirmModal({ open: false, action: "", reason: "", submitting: false });
      fetchRoutes();
      onRefreshOverview();
    } catch (err: any) {
      onToast("error", err.message);
      setBulkConfirmModal((p) => ({ ...p, submitting: false }));
    }
  };

  const handleBulkTrigger = () => {
    if (selectedIds.size === 0) return;
    setBulkConfirmModal({
      open: true,
      action: bulkAction,
      reason: "",
      submitting: false,
    });
  };

  return (
    <div className="space-y-4">
      {/* Search & Multi-Facet Filter Bar */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search by path (/admin/[slug]/orders), route name, module, vertical, or source file..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <FunnelIcon className="h-4 w-4 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
            >
              <option value="pathPattern">Sort: Path</option>
              <option value="name">Sort: Name</option>
              <option value="status">Sort: Status</option>
              <option value="module">Sort: Module</option>
              <option value="riskLevel">Sort: Risk</option>
            </select>
            <button
              onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800"
            >
              {sortDir.toUpperCase()}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
            <option value="ALL">Status: All</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="DEVELOPMENT">DEVELOPMENT</option>
            <option value="TESTING">TESTING</option>
            <option value="RESTRICTED">RESTRICTED</option>
            <option value="DISABLED">DISABLED</option>
          </select>

          <select value={methodFilter} onChange={(e) => { setMethodFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
            <option value="ALL">Method: All</option>
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="PATCH">PATCH</option>
            <option value="DELETE">DELETE</option>
            <option value="ACTION">SERVER ACTION</option>
          </select>

          <select value={verticalFilter} onChange={(e) => { setVerticalFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
            <option value="all">Vertical: All</option>
            {facets.verticals.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>

          <select value={moduleFilter} onChange={(e) => { setModuleFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
            <option value="all">Module: All</option>
            {facets.modules.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>

          <select value={scopeFilter} onChange={(e) => { setScopeFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
            <option value="ALL">Scope: All</option>
            <option value="PUBLIC">PUBLIC</option>
            <option value="AUTHENTICATED">AUTHENTICATED</option>
            <option value="AUTHORIZED_ROLES">AUTHORIZED_ROLES</option>
            <option value="ADMIN_ONLY">ADMIN_ONLY</option>
            <option value="SUPER_ADMIN_ONLY">SUPER_ADMIN_ONLY</option>
            <option value="SELECTED_STORES">SELECTED_STORES</option>
            <option value="SELECTED_TENANTS">SELECTED_TENANTS</option>
            <option value="SELECTED_PLANS">SELECTED_PLANS</option>
          </select>

          <select value={riskFilter} onChange={(e) => { setRiskFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
            <option value="ALL">Risk: All</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>

          <select value={classFilter} onChange={(e) => { setClassFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
            <option value="ALL">Class: All</option>
            <option value="PUBLIC">PUBLIC</option>
            <option value="AUTHENTICATED_USER">AUTHENTICATED_USER</option>
            <option value="STORE_TENANT">STORE_TENANT</option>
            <option value="ADMIN">ADMIN</option>
            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            <option value="API">API</option>
            <option value="INTERNAL_SYSTEM">INTERNAL_SYSTEM</option>
            <option value="DEVELOPMENT_TESTING">DEVELOPMENT_TESTING</option>
            <option value="MOBILE_DESKTOP">MOBILE_DESKTOP</option>
            <option value="AUTH_INFRASTRUCTURE">AUTH_INFRASTRUCTURE</option>
          </select>

          <select value={tenantFilter} onChange={(e) => { setTenantFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
            <option value="">Tenant: Any Store</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.slug})</option>
            ))}
          </select>

          <select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
            <option value="ALL">Role: All</option>
            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            <option value="ADMIN">ADMIN</option>
            <option value="MANAGER">MANAGER</option>
            <option value="AGENT">AGENT</option>
            <option value="STAFF">STAFF</option>
            <option value="EDUCATOR">EDUCATOR</option>
            <option value="STUDENT">STUDENT</option>
            <option value="PARENT">PARENT</option>
            <option value="DOCTOR">DOCTOR</option>
          </select>

          <select value={envFilter} onChange={(e) => { setEnvFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
            <option value="all">Env: All</option>
            <option value="production">production</option>
            <option value="staging">staging</option>
            <option value="development">development</option>
          </select>

          <select value={managedFilter} onChange={(e) => { setManagedFilter(e.target.value); setPage(1); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
            <option value="all">Governance: All</option>
            <option value="managed">Managed</option>
            <option value="unmanaged">Unmanaged / Pending Review</option>
            <option value="orphaned">Orphaned</option>
          </select>

          <button
            onClick={() => {
              setQ("");
              setModuleFilter("all");
              setVerticalFilter("all");
              setMethodFilter("ALL");
              setStatusFilter("ALL");
              setScopeFilter("ALL");
              setClassFilter("ALL");
              setTenantFilter("");
              setRoleFilter("ALL");
              setEnvFilter("all");
              setRiskFilter("ALL");
              setManagedFilter("all");
              setExpiredFilter("");
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
            {selectedIds.size} route(s) selected for bulk policy management
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-500/30"
            >
              <option value="ACTIVATE">Activate Selected</option>
              <option value="DEACTIVATE">Disable Selected (Disruptive)</option>
              <option value="MARK_DEVELOPMENT">Mark as Development</option>
              <option value="MARK_TESTING">Mark as Testing</option>
              <option value="RESTRICT_SUPER_ADMIN">Restrict to Super Admin</option>
              <option value="APPROVE_DISCOVERED">Approve Newly Discovered</option>
            </select>
            <button
              onClick={handleBulkTrigger}
              className="px-4 py-1.5 rounded-xl text-xs font-black bg-amber-500 text-slate-950 hover:bg-amber-400"
            >
              Apply Bulk Action
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Inventory Table */}
      <div className="rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm dark:shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={routes.length > 0 && routes.every((r) => selectedIds.has(r.routeId))}
                    onChange={toggleSelectPage}
                    className="h-4 w-4 accent-amber-500"
                  />
                </th>
                <th className="py-3.5 px-3">Route / Method</th>
                <th className="py-3.5 px-3">Module & Vertical</th>
                <th className="py-3.5 px-3">Status</th>
                <th className="py-3.5 px-3">Access Scope</th>
                <th className="py-3.5 px-3">Risk</th>
                <th className="py-3.5 px-3">Whitelists</th>
                <th className="py-3.5 px-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    Loading routes...
                  </td>
                </tr>
              ) : routes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    No routes matched your filters.
                  </td>
                </tr>
              ) : (
                routes.map((r) => (
                  <tr
                    key={r.routeId}
                    className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors cursor-pointer"
                    onClick={() => onSelectRoute(r.routeId)}
                  >
                    <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(r.routeId)}
                        onChange={() => toggleSelect(r.routeId)}
                        className="h-4 w-4 accent-amber-500"
                      />
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] font-bold text-slate-700 dark:text-slate-300">
                          {r.httpMethod}
                        </span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white truncate">
                          {r.pathPattern}
                        </span>
                        {r.isProtectedCritical && (
                          <span title="Critical Protected Route">
                            <ShieldExclamationIcon className="h-4 w-4 text-amber-500 shrink-0" />
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{r.name}</p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-800 dark:text-slate-200">{r.module}</p>
                      <p className="text-[11px] text-slate-500">{r.vertical} • {r.routeType}</p>
                    </td>
                    <td className="py-3 px-3">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-black border ${statusBadgeClasses(r.status)}`}>
                        {r.status}
                      </span>
                      {!r.isManaged && (
                        <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-500/10 text-orange-600 dark:text-orange-400">
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{r.accessScope}</span>
                      {r.dependencies.length > 0 && (
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Deps: {r.dependencies.join(", ")}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-black border ${riskBadgeClasses(r.riskLevel)}`}>
                        {r.riskLevel}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        {r.whitelistCount || 0}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectRoute(r.routeId);
                        }}
                        className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 transition-colors"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing page {pagination.page} of {pagination.totalPages} ({pagination.total.toLocaleString()} total routes)
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Confirmation Modal */}
      {bulkConfirmModal.open && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
              <ExclamationTriangleIcon className="h-7 w-7 shrink-0" />
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Confirm Bulk Policy Change
                </h3>
                <p className="text-xs text-slate-500">
                  Applying <strong>{bulkConfirmModal.action}</strong> across {selectedIds.size} selected route(s).
                </p>
              </div>
            </div>

            <div className="text-xs space-y-2">
              <p className="text-slate-600 dark:text-slate-300">
                Critical authentication, health, webhook, and recovery routes are automatically protected and skipped.
              </p>
              <label className="block font-bold text-slate-700 dark:text-slate-300">Audit Reason</label>
              <input
                type="text"
                value={bulkConfirmModal.reason}
                onChange={(e) => setBulkConfirmModal((p) => ({ ...p, reason: e.target.value }))}
                placeholder="Reason for bulk change (recorded in immutable audit log)"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setBulkConfirmModal({ open: false, action: "", reason: "", submitting: false })}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800"
              >
                Cancel
              </button>
              <button
                disabled={bulkConfirmModal.submitting}
                onClick={() => executeBulkAction(bulkConfirmModal.action, bulkConfirmModal.reason)}
                className="px-4 py-2 rounded-xl text-xs font-black bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {bulkConfirmModal.submitting ? "Applying..." : "Confirm & Apply"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
