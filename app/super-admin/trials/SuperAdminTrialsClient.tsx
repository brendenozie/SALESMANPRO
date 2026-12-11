"use client";

import React, { useCallback, useEffect, useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  ClockIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  CheckCircleIcon,
  XCircleIcon,
  PlusIcon,
  MinusIcon,
  NoSymbolIcon,
  SparklesIcon,
  BuildingStorefrontIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";

interface PlanOption {
  id: string;
  name: string;
  priceMonthly: number | null;
  currency: string;
  category: string | null;
}

interface TrialPolicy {
  trialEnabled: boolean;
  defaultTrialDays: number;
  defaultPlanId: string | null;
  updatedByEmail?: string | null;
  updatedAt?: string | null;
}

type StoreTrialState = "TRIALING" | "EXPIRED" | "ACTIVE" | "NO_TRIAL";

interface StoreTrialRow {
  id: string;
  name: string;
  slug: string;
  category: string;
  contactEmail: string;
  currency: string;
  createdAt: string;
  owner: {
    id: string;
    name: string | null;
    email: string;
  } | null;
  trialState: StoreTrialState;
  daysRemaining: number;
  trialEndsAt: string | null;
  subscriptionId: string | null;
  subscriptionStatus: string;
  planId: string | null;
  planName: string | null;
  billingCycle: string | null;
  isPaidActive: boolean;
}

interface TrialCounts {
  total: number;
  trialing: number;
  expired: number;
  noTrial: number;
  active: number;
}

type FilterTab = "all" | "trialing" | "expired" | "no_trial" | "active";

const STATE_BADGES: Record<StoreTrialState, { label: string; className: string }> = {
  TRIALING: {
    label: "Trialing",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-500/30",
  },
  EXPIRED: {
    label: "Trial Expired",
    className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30",
  },
  NO_TRIAL: {
    label: "No Trial",
    className: "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
  },
  ACTIVE: {
    label: "Paid Active",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30",
  },
};

export default function SuperAdminTrialsClient() {
  const [policy, setPolicy] = useState<TrialPolicy>({
    trialEnabled: true,
    defaultTrialDays: 2,
    defaultPlanId: null,
  });
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [savingPolicy, setSavingPolicy] = useState(false);

  const [stores, setStores] = useState<StoreTrialRow[]>([]);
  const [counts, setCounts] = useState<TrialCounts>({
    total: 0,
    trialing: 0,
    expired: 0,
    noTrial: 0,
    active: 0,
  });
  const [loadingStores, setLoadingStores] = useState(true);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [busyStoreId, setBusyStoreId] = useState<string | null>(null);
  const [customDaysByStore, setCustomDaysByStore] = useState<Record<string, string>>({});

  const loadPolicy = useCallback(async () => {
    try {
      const res = await fetch("/api/super-admin/trials/policy");
      const json = await res.json();
      if (json.success && json.data) {
        setPolicy(json.data.policy);
        setPlans(json.data.plans || []);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to load trial policy");
    }
  }, []);

  const loadStores = useCallback(async () => {
    setLoadingStores(true);
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("filter", filter);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/super-admin/trials/stores?${params.toString()}`);
      const json = await res.json();
      if (json.success && json.data) {
        setStores(json.data.stores || []);
        if (json.data.counts) setCounts(json.data.counts);
      } else {
        toast.error(json.message || "Failed to load stores");
      }
    } catch (err: any) {
      toast.error(err?.message || "Network error loading stores");
    } finally {
      setLoadingStores(false);
    }
  }, [filter, search]);

  useEffect(() => {
    loadPolicy();
  }, [loadPolicy]);

  useEffect(() => {
    loadStores();
  }, [loadStores]);

  const handleSavePolicy = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingPolicy(true);
    try {
      const res = await fetch("/api/super-admin/trials/policy", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trialEnabled: policy.trialEnabled,
          defaultTrialDays: Number(policy.defaultTrialDays) || 0,
          defaultPlanId: policy.defaultPlanId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to update trial policy");
      }
      setPolicy(json.data.policy);
      toast.success(json.message || "Store trial policy saved");
    } catch (err: any) {
      toast.error(err?.message || "Could not save policy");
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleStoreAction = async (
    store: StoreTrialRow,
    action: "GRANT_TRIAL" | "SET_DAYS" | "ADD_DAYS" | "REMOVE_DAYS" | "REMOVE_TRIAL",
    days?: number,
  ) => {
    setBusyStoreId(store.id);
    try {
      const res = await fetch(`/api/super-admin/trials/stores/${store.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(typeof days === "number" ? { days } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Action failed");
      }
      toast.success(json.message || "Store trial updated");
      await loadStores();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update store trial");
    } finally {
      setBusyStoreId(null);
    }
  };

  const getCustomDays = (storeId: string, fallback = 7) => {
    const raw = customDaysByStore[storeId];
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : fallback;
  };

  const effectiveDefaultDays = policy.trialEnabled ? policy.defaultTrialDays : 0;

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      <Toaster position="top-right" />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2.5 text-zinc-900 dark:text-white">
            <ClockIcon className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
            Store Trials &amp; Onboarding Policy
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Control default free-trial days for newly created stores, disable onboarding trials globally, or grant, adjust, and revoke trials per store.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadPolicy();
            loadStores();
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white text-sm font-semibold"
        >
          <ArrowPathIcon className={`w-4 h-4 ${loadingStores ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Global Store Creation Policy Card */}
      <form
        onSubmit={handleSavePolicy}
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 md:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <ShieldCheckIcon className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                Default Store Creation Trial Policy
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Applies immediately whenever a user creates or duplicates a store.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
              effectiveDefaultDays > 0
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30"
                : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/30"
            }`}
          >
            {effectiveDefaultDays > 0 ? (
              <>
                <CheckCircleIcon className="w-4 h-4" />
                Active: {effectiveDefaultDays}-Day Free Trial
              </>
            ) : (
              <>
                <NoSymbolIcon className="w-4 h-4" />
                Trials Disabled on Store Creation
              </>
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-end">
          {/* Enable / Disable Toggle */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Trial on Store Creation
            </label>
            <button
              type="button"
              onClick={() =>
                setPolicy((prev) => ({ ...prev, trialEnabled: !prev.trialEnabled }))
              }
              className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors ${
                policy.trialEnabled
                  ? "bg-indigo-50/70 border-indigo-300 text-indigo-800 dark:bg-indigo-500/10 dark:border-indigo-500/40 dark:text-indigo-200"
                  : "bg-zinc-50 border-zinc-200 text-zinc-700 dark:bg-zinc-800/60 dark:border-zinc-700 dark:text-zinc-300"
              }`}
            >
              <span>{policy.trialEnabled ? "Give Trial (Enabled)" : "No Trial at All (Disabled)"}</span>
              <span
                className={`w-10 h-5 rounded-full relative transition-colors ${
                  policy.trialEnabled ? "bg-indigo-600" : "bg-zinc-400 dark:bg-zinc-600"
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    policy.trialEnabled ? "left-5" : "left-0.5"
                  }`}
                />
              </span>
            </button>
          </div>

          {/* Default Trial Days */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Default Trial Days
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!policy.trialEnabled || policy.defaultTrialDays <= 0}
                onClick={() =>
                  setPolicy((prev) => ({
                    ...prev,
                    defaultTrialDays: Math.max(0, prev.defaultTrialDays - 1),
                  }))
                }
                className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                title="Remove 1 day"
              >
                <MinusIcon className="w-4 h-4" />
              </button>
              <input
                type="number"
                min={0}
                max={365}
                disabled={!policy.trialEnabled}
                value={policy.defaultTrialDays}
                onChange={(e) =>
                  setPolicy((prev) => ({
                    ...prev,
                    defaultTrialDays: Math.max(0, Math.min(365, Number(e.target.value) || 0)),
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-center font-bold text-sm disabled:opacity-50"
              />
              <button
                type="button"
                disabled={!policy.trialEnabled || policy.defaultTrialDays >= 365}
                onClick={() =>
                  setPolicy((prev) => ({
                    ...prev,
                    defaultTrialDays: Math.min(365, prev.defaultTrialDays + 1),
                  }))
                }
                className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                title="Add 1 day"
              >
                <PlusIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[0, 2, 7, 14, 30].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={!policy.trialEnabled}
                  onClick={() => setPolicy((prev) => ({ ...prev, defaultTrialDays: preset }))}
                  className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-zinc-100 dark:bg-zinc-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-zinc-700 dark:text-zinc-300 disabled:opacity-40"
                >
                  {preset === 0 ? "0d" : `${preset}d`}
                </button>
              ))}
            </div>
          </div>

          {/* Default Trial Plan */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Default Trial Plan
            </label>
            <select
              disabled={!policy.trialEnabled}
              value={policy.defaultPlanId || ""}
              onChange={(e) =>
                setPolicy((prev) => ({
                  ...prev,
                  defaultPlanId: e.target.value || null,
                }))
              }
              className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm disabled:opacity-50"
            >
              <option value="">Auto-resolve (Starter / Trial Plan)</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.currency} {p.priceMonthly ?? 0}/mo)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {policy.updatedByEmail
              ? `Last updated by ${policy.updatedByEmail}${policy.updatedAt ? ` on ${new Date(policy.updatedAt).toLocaleString()}` : ""}`
              : "Using default 2-day policy."}
          </p>
          <button
            type="submit"
            disabled={savingPolicy}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
          >
            {savingPolicy ? "Saving Policy..." : "Save Trial Policy"}
          </button>
        </div>
      </form>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: "Total Stores", value: counts.total, color: "text-zinc-900 dark:text-white" },
          { label: "Currently Trialing", value: counts.trialing, color: "text-indigo-600 dark:text-indigo-400" },
          { label: "Expired Trials", value: counts.expired, color: "text-amber-600 dark:text-amber-400" },
          { label: "No Trial", value: counts.noTrial, color: "text-zinc-600 dark:text-zinc-400" },
          { label: "Paid Active", value: counts.active, color: "text-emerald-600 dark:text-emerald-400" },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {kpi.label}
            </p>
            <p className={`text-2xl font-extrabold mt-1 tabular-nums ${kpi.color}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Store Filter & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: `All (${counts.total})` },
              { id: "trialing", label: `Trialing (${counts.trialing})` },
              { id: "expired", label: `Expired (${counts.expired})` },
              { id: "no_trial", label: `No Trial (${counts.noTrial})` },
              { id: "active", label: `Paid Active (${counts.active})` },
            ] as { id: FilterTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? "bg-indigo-600 text-white"
                  : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <MagnifyingGlassIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search store, slug, owner..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm"
          />
        </div>
      </div>

      {/* Per-Store Trial Management Table */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <th className="py-3 px-4">Store</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Plan</th>
                <th className="py-3 px-4">Trial Ends / Remaining</th>
                <th className="py-3 px-4 text-right">Trial Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
              {loadingStores && stores.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-zinc-500">
                    Loading stores...
                  </td>
                </tr>
              ) : stores.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-zinc-500">
                    No stores match your filter.
                  </td>
                </tr>
              ) : (
                stores.map((store) => {
                  const badge = STATE_BADGES[store.trialState];
                  const isBusy = busyStoreId === store.id;
                  const customDays = getCustomDays(store.id, policy.defaultTrialDays || 7);

                  return (
                    <tr key={store.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <BuildingStorefrontIcon className="w-5 h-5 text-zinc-400 shrink-0" />
                          <div>
                            <p className="font-bold text-zinc-900 dark:text-white">{store.name}</p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              /{store.slug} • {store.owner?.email || store.contactEmail || "No owner email"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-zinc-600 dark:text-zinc-300">
                        {store.planName || "—"}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {store.trialEndsAt ? (
                          <div>
                            <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                              {store.daysRemaining > 0
                                ? `${store.daysRemaining} day(s) left`
                                : "Expired"}
                            </p>
                            <p className="text-zinc-500 dark:text-zinc-400">
                              {new Date(store.trialEndsAt).toLocaleDateString()}
                            </p>
                          </div>
                        ) : (
                          <span className="text-zinc-400">No trial date</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {store.isPaidActive ? (
                            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                              Paid plan active
                            </span>
                          ) : (
                            <>
                              <input
                                type="number"
                                min={0}
                                max={365}
                                value={customDaysByStore[store.id] ?? String(policy.defaultTrialDays || 7)}
                                onChange={(e) =>
                                  setCustomDaysByStore((prev) => ({
                                    ...prev,
                                    [store.id]: e.target.value,
                                  }))
                                }
                                className="w-16 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-center font-semibold"
                                title="Days for Set / Add / Remove / Grant"
                              />

                              {store.trialState !== "TRIALING" && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleStoreAction(store, "GRANT_TRIAL", Math.max(1, customDays))
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                  <SparklesIcon className="w-3.5 h-3.5" />
                                  Give Trial
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleStoreAction(store, "ADD_DAYS", Math.max(1, customDays))
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 text-xs font-semibold disabled:opacity-50"
                                title="Add days to trial"
                              >
                                <PlusIcon className="w-3.5 h-3.5" />
                                Add
                              </button>

                              {store.trialEndsAt && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleStoreAction(store, "REMOVE_DAYS", Math.max(1, customDays))
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 text-xs font-semibold disabled:opacity-50"
                                  title="Subtract days from trial"
                                >
                                  <MinusIcon className="w-3.5 h-3.5" />
                                  Sub
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleStoreAction(store, "SET_DAYS", customDays)}
                                className="px-2 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold disabled:opacity-50"
                                title="Set exact days from today"
                              >
                                Set
                              </button>

                              {store.trialState !== "NO_TRIAL" && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleStoreAction(store, "REMOVE_TRIAL")}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300 text-xs font-semibold disabled:opacity-50"
                                  title="Remove trial completely (no trial at all)"
                                >
                                  <XCircleIcon className="w-3.5 h-3.5" />
                                  Remove
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
