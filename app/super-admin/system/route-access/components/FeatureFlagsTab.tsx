"use client";

import React, { useEffect, useState, useCallback } from "react";
import { FlagIcon, PlusIcon, CheckCircleIcon } from "@heroicons/react/24/outline";
import { FeatureFlagItem, RouteStatus, statusBadgeClasses } from "./types";

interface FeatureFlagsTabProps {
  onRefreshOverview: () => void;
  onToast: (type: "success" | "error", msg: string) => void;
}

export default function FeatureFlagsTab({
  onRefreshOverview,
  onToast,
}: FeatureFlagsTabProps) {
  const [flags, setFlags] = useState<FeatureFlagItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [newKey, setNewKey] = useState("");
  const [newName, setNewName] = useState("");
  const [newModule, setNewModule] = useState("commerce");
  const [newVertical, setNewVertical] = useState("commerce");
  const [newStatus, setNewStatus] = useState<RouteStatus>("DEVELOPMENT");
  const [newScope, setNewScope] = useState("SELECTED_STORES");
  const [newDeps, setNewDeps] = useState("");
  const [newVersion, setNewVersion] = useState("v1.0.0-dev");
  const [saving, setSaving] = useState(false);

  const fetchFlags = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/super-admin/route-access/flags");
      const json = await res.json();
      if (json.success) {
        setFlags(json.data.flags || []);
      }
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    fetchFlags();
  }, [fetchFlags]);

  const handleUpdateFlag = async (flagKey: string, patch: Record<string, any>) => {
    setSaving(true);
    try {
      const res = await fetch(
        `/api/super-admin/route-access/flags/${encodeURIComponent(flagKey)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }
      );
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Failed to update feature flag");
      onToast("success", `Feature flag "${flagKey}" updated.`);
      fetchFlags();
      onRefreshOverview();
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/super-admin/route-access/flags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flagKey: newKey.trim(),
          name: newName.trim(),
          module: newModule.trim(),
          vertical: newVertical.trim(),
          status: newStatus,
          accessScope: newScope,
          dependencies: newDeps
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          developmentVersion: newVersion || null,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Failed to create feature flag");
      onToast("success", `Feature flag "${newKey}" saved.`);
      setShowCreate(false);
      setNewKey("");
      setNewName("");
      setNewDeps("");
      fetchFlags();
      onRefreshOverview();
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setSaving(false);
    }
  };

  const filtered = flags.filter((f) => {
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return (
      f.flagKey.toLowerCase().includes(s) ||
      f.name.toLowerCase().includes(s) ||
      f.module.toLowerCase().includes(s) ||
      f.vertical.toLowerCase().includes(s)
    );
  });

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <FlagIcon className="h-5 w-5 text-amber-500" />
            Capability Feature Flags (Decoupled from Page Routes)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Toggle in-page capabilities independently so disabling one capability never breaks unrelated pages or workflows.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search flags..."
            className="flex-1 sm:w-56 px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
          />
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-amber-500 text-slate-950 hover:bg-amber-400"
          >
            <PlusIcon className="h-4 w-4" />
            New Flag
          </button>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateFlag}
          className="p-6 rounded-3xl bg-white dark:bg-slate-900/80 border border-amber-500/30 space-y-4 text-xs"
        >
          <h4 className="text-sm font-black text-slate-900 dark:text-white">Register Capability Feature Flag</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold mb-1">Flag Key</label>
              <input required value={newKey} onChange={(e) => setNewKey(e.target.value)} placeholder="e.g. pos.offline_sync_v2" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
            </div>
            <div>
              <label className="block font-bold mb-1">Display Name</label>
              <input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Offline Sync v2 Engine" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
            </div>
            <div>
              <label className="block font-bold mb-1">Module / Vertical</label>
              <div className="flex gap-2">
                <input value={newModule} onChange={(e) => setNewModule(e.target.value)} placeholder="module" className="w-1/2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
                <input value={newVertical} onChange={(e) => setNewVertical(e.target.value)} placeholder="vertical" className="w-1/2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>
            <div>
              <label className="block font-bold mb-1">Initial Status</label>
              <select value={newStatus} onChange={(e) => setNewStatus(e.target.value as RouteStatus)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
                <option value="DEVELOPMENT">DEVELOPMENT</option>
                <option value="TESTING">TESTING</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="RESTRICTED">RESTRICTED</option>
                <option value="DISABLED">DISABLED</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Access Scope</label>
              <select value={newScope} onChange={(e) => setNewScope(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
                <option value="SELECTED_STORES">SELECTED_STORES</option>
                <option value="AUTHENTICATED">AUTHENTICATED</option>
                <option value="PUBLIC">PUBLIC</option>
                <option value="SUPER_ADMIN_ONLY">SUPER_ADMIN_ONLY</option>
                <option value="SELECTED_PLANS">SELECTED_PLANS</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Dependencies (comma-separated)</label>
              <input value={newDeps} onChange={(e) => setNewDeps(e.target.value)} placeholder="pos.core, ai.infrastructure" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
            </div>
            <div>
              <label className="block font-bold mb-1">Development Version</label>
              <input value={newVersion} onChange={(e) => setNewVersion(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl font-bold bg-slate-100 dark:bg-slate-800">Cancel</button>
            <button disabled={saving} type="submit" className="px-4 py-2 rounded-xl font-black bg-amber-500 text-slate-950">Save Feature Flag</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-2 p-8 text-center text-xs text-slate-500">Loading feature flags...</div>
        ) : (
          filtered.map((flag) => (
            <div
              key={flag.flagKey}
              className="p-5 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono font-black text-amber-600 dark:text-amber-400">{flag.flagKey}</p>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">{flag.name}</h4>
                  <p className="text-slate-500 mt-0.5">{flag.description || `${flag.module} (${flag.vertical})`}</p>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${statusBadgeClasses(flag.status)}`}>
                  {flag.status}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
                <span>Scope: <strong className="text-slate-700 dark:text-slate-300">{flag.accessScope}</strong></span>
                {flag.requiredPlanTier && <span>• Plan: <strong>{flag.requiredPlanTier}</strong></span>}
                {flag.dependencies.length > 0 && (
                  <span>• Requires: <strong className="text-slate-700 dark:text-slate-300">{flag.dependencies.join(", ")}</strong></span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {(["ACTIVE", "DEVELOPMENT", "TESTING", "RESTRICTED", "DISABLED"] as RouteStatus[]).map((st) => (
                  <button
                    key={st}
                    disabled={saving || flag.status === st}
                    onClick={() => handleUpdateFlag(flag.flagKey, { status: st })}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                      flag.status === st
                        ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950"
                        : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {flag.status === st && <CheckCircleIcon className="h-3 w-3 inline mr-1" />}
                    {st}
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
