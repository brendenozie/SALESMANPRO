"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  XMarkIcon as X,
  ShieldCheckIcon as ShieldCheck,
  BuildingStorefrontIcon as Store,
  EyeIcon as Eye,
  CheckIcon as Check,
  LockClosedIcon as Lock,
  NoSymbolIcon as Ban,
  ArrowPathIcon as RefreshCw,
  ArrowRightOnRectangleIcon as LogOut,
  PlayIcon as Play,
} from "@heroicons/react/24/outline";
import {
  PERMISSION_DEFINITIONS,
  PERMISSION_MODULES,
  PermissionId,
} from "@/lib/rbac/permissions";

export interface StaffAccessDrawerProps {
  staff: any;
  companyId: string;
  roles: { id: string; name: string; permissions: PermissionId[] }[];
  locations: { id: string; name: string; city?: string }[];
  onClose: () => void;
  onUpdated: () => void;
}

export default function StaffAccessDrawer({
  staff,
  companyId,
  roles,
  locations,
  onClose,
  onUpdated,
}: StaffAccessDrawerProps) {
  const [jobTitle, setJobTitle] = useState(staff.staffProfile?.jobTitle || "");
  const [department, setDepartment] = useState(staff.staffProfile?.department || "");
  const [roleId, setRoleId] = useState<string>(staff.roleId || "");
  const [accessScope, setAccessScope] = useState<string>(staff.accessScope || "COMPANY");
  const [assignedLocationIds, setAssignedLocationIds] = useState<string[]>(
    Array.isArray(staff.assignedLocationIds) ? staff.assignedLocationIds : [],
  );
  const [grantedPermissions, setGrantedPermissions] = useState<string[]>(
    Array.isArray(staff.grantedPermissions) ? staff.grantedPermissions : [],
  );
  const [revokedPermissions, setRevokedPermissions] = useState<string[]>(
    Array.isArray(staff.revokedPermissions) ? staff.revokedPermissions : [],
  );
  const [qualifiedServiceIds, setQualifiedServiceIds] = useState<string[]>(
    Array.isArray(staff.staffProfile?.permissions?.qualifiedServiceIds)
      ? staff.staffProfile.permissions.qualifiedServiceIds
      : [],
  );
  const [companyServices, setCompanyServices] = useState<{ id: string; name: string }[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    if (!companyId) return;
    fetch(`/api/admin/pos-marketplace-listings?companyId=${encodeURIComponent(companyId)}&itemType=SERVICE&limit=100`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        const rows = Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.listings)
          ? json.listings
          : [];
        setCompanyServices(rows.map((s: any) => ({ id: s.id, name: s.name || "Service" })));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [companyId]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Read-only Staff Access Simulator state
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState<any | null>(null);

  const selectedRole = roles.find((r) => r.id === roleId);

  const effectivePermissionSet = useMemo(() => {
    const set = new Set<string>(selectedRole?.permissions || []);
    for (const p of grantedPermissions) set.add(p);
    for (const p of revokedPermissions) set.delete(p);
    return set;
  }, [selectedRole, grantedPermissions, revokedPermissions]);

  const previewSummary = useMemo(() => {
    const can: string[] = [];
    const cannot: string[] = [];
    for (const mod of PERMISSION_MODULES) {
      const defs = PERMISSION_DEFINITIONS.filter((d) => d.module === mod.id);
      const granted = defs.filter((d) => effectivePermissionSet.has(d.id));
      if (granted.length === 0) cannot.push(mod.label);
      else if (granted.length === defs.length) can.push(`${mod.label} (Full)`);
      else if (granted.every((g) => g.action === "view")) can.push(`${mod.label} (View Only)`);
      else can.push(`${mod.label} (${granted.map((g) => g.label).join(", ")})`);
    }
    return { can, cannot };
  }, [effectivePermissionSet]);

  const toggleLocation = (locId: string) => {
    setAssignedLocationIds((prev) =>
      prev.includes(locId) ? prev.filter((id) => id !== locId) : [...prev, locId],
    );
  };

  const toggleIndividualPerm = (permId: string) => {
    const inRole = selectedRole?.permissions.includes(permId as PermissionId);
    if (effectivePermissionSet.has(permId)) {
      if (inRole) {
        setRevokedPermissions((prev) => (prev.includes(permId) ? prev : [...prev, permId]));
      }
      setGrantedPermissions((prev) => prev.filter((p) => p !== permId));
    } else {
      setRevokedPermissions((prev) => prev.filter((p) => p !== permId));
      if (!inRole) {
        setGrantedPermissions((prev) => (prev.includes(permId) ? prev : [...prev, permId]));
      }
    }
  };

  const handleSave = async (extraPayload: Record<string, any> = {}) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/admin/staff/${staff.id}?companyId=${companyId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          jobTitle,
          department,
          roleId: roleId || null,
          accessScope,
          assignedLocationIds,
          grantedPermissions,
          revokedPermissions,
          qualifiedServiceIds,
          ...extraPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setStatusMsg(json.message || json.error || "Failed to update staff access");
        return;
      }
      setStatusMsg("Staff permissions & access updated. Changes take effect immediately.");
      onUpdated();
    } catch {
      setStatusMsg("Network error while updating staff.");
    } finally {
      setSaving(false);
    }
  };

  const handleRunSimulator = async () => {
    setSimLoading(true);
    try {
      const res = await fetch(`/api/admin/rbac/simulate?companyId=${companyId}&staffId=${staff.id}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setSimResult(json.data);
      } else {
        setStatusMsg(json.message || "Failed to run access simulator");
      }
    } catch {
      setStatusMsg("Network error while running simulator");
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 h-full flex flex-col shadow-2xl border-l border-slate-200 dark:border-slate-800">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
              Manage Access: {staff.name}
            </h2>
            <p className="text-xs text-slate-500">
              {staff.email} • Status: {staff.suspendedAt ? "SUSPENDED" : staff.employmentStatus || "ACTIVE"}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-6">
          {statusMsg && (
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-medium">
              {statusMsg}
            </div>
          )}

          {/* Profile & Role */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Job Title</label>
              <input
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Department</label>
              <input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Assigned Role</label>
              <select
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="">No Custom Role (Fallback)</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.permissions.length} perms)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Data & Store Access Scope
              </label>
              <select
                value={accessScope}
                onChange={(e) => setAccessScope(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="COMPANY">Company-Wide</option>
                <option value="ASSIGNED_STORES">Assigned Stores Only</option>
                <option value="ASSIGNED_BRANCHES">Assigned Branches Only</option>
                <option value="ASSIGNED_LOCATIONS">Assigned Locations / Warehouses</option>
                <option value="OWN_RECORDS">Own Records Only</option>
              </select>
            </div>
          </div>

          {/* Assigned Stores / Branches */}
          {accessScope !== "COMPANY" && accessScope !== "OWN_RECORDS" && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Store className="w-4 h-4 text-amber-500" />
                Assigned Stores / Branches ({assignedLocationIds.length} selected)
              </div>
              {locations.length === 0 ? (
                <p className="text-xs text-slate-500">No store locations configured yet under Store Locations.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {locations.map((loc) => {
                    const checked = assignedLocationIds.includes(loc.id);
                    return (
                      <label
                        key={loc.id}
                        className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer ${
                          checked
                            ? "bg-amber-50 dark:bg-amber-950/30 border-amber-400 dark:border-amber-700 font-semibold"
                            : "border-slate-200 dark:border-slate-800"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLocation(loc.id)}
                          className="rounded text-amber-600"
                        />
                        <span>
                          {loc.name} {loc.city ? `(${loc.city})` : ""}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Service Qualifications (Skill Matrix) */}
          {companyServices.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Service Qualifications (Skill Matrix)
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {qualifiedServiceIds.length === 0
                    ? "All services (Generalist)"
                    : `${qualifiedServiceIds.length} qualified`}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                {companyServices.map((svc) => {
                  const checked = qualifiedServiceIds.includes(svc.id);
                  return (
                    <label
                      key={svc.id}
                      className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer ${
                        checked
                          ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700 font-semibold"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setQualifiedServiceIds((prev) =>
                            checked ? prev.filter((id) => id !== svc.id) : [...prev, svc.id],
                          )
                        }
                        className="rounded text-emerald-600"
                      />
                      <span className="truncate">{svc.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Permission Preview */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <Eye className="w-4 h-4 text-blue-600" />
                Effective Permission Preview ({effectivePermissionSet.size} active)
              </div>
              <button
                type="button"
                onClick={handleRunSimulator}
                disabled={simLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                <Play className="w-3 h-3" />
                {simLoading ? "Simulating..." : "Simulate Access"}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <p className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">Can:</p>
                <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                  {previewSummary.can.slice(0, 6).map((c) => (
                    <li key={c} className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-red-700 dark:text-red-400 mb-1">Cannot:</p>
                <ul className="space-y-1 text-slate-500 dark:text-slate-400">
                  {previewSummary.cannot.slice(0, 6).map((c) => (
                    <li key={c} className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {simResult && (
              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <p className="font-bold text-indigo-600 dark:text-indigo-400">
                  Read-Only Access Simulator Result — Landing: <code>{simResult.preview?.recommendedLandingPath}</code>
                </p>
                <div className="flex flex-wrap gap-3 text-[11px]">
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    Accessible Routes: {simResult.accessibleRoutes?.length || 0}
                  </span>
                  <span className="text-red-600 dark:text-red-400 font-semibold">
                    Blocked Routes: {simResult.blockedRoutes?.length || 0}
                  </span>
                  <span className="text-blue-600 dark:text-blue-400 font-semibold">
                    Authorized Stores: {simResult.authorizedStores?.length || 0}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Individual Permission Overrides */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
              Individual Permission Overrides
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-1">
              {PERMISSION_DEFINITIONS.map((def) => {
                const active = effectivePermissionSet.has(def.id);
                return (
                  <label
                    key={def.id}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                      active
                        ? "bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800"
                        : "border-slate-100 dark:border-slate-800"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleIndividualPerm(def.id)}
                      className="rounded text-blue-600"
                    />
                    <span className="truncate">{def.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Security Controls */}
          <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/20 p-4 space-y-3">
            <h3 className="text-xs font-bold text-red-700 dark:text-red-400 uppercase">
              Account & Session Security Controls
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave({ revokeSessions: true })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                <LogOut className="w-3.5 h-3.5" />
                Revoke Active Sessions
              </button>
              {staff.suspendedAt || !staff.isActive ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave({ suspend: false, employmentStatus: "ACTIVE" })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reactivate Account
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave({ suspend: true })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Suspend Access Immediately
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 bg-slate-50 dark:bg-slate-950">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300"
          >
            Close
          </button>
          <button
            onClick={() => handleSave()}
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold"
          >
            {saving ? "Saving..." : "Save Access Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
