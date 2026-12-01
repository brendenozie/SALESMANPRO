import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BuildingStorefrontIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowRightIcon,
  WrenchScrewdriverIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";
import { useRuntime } from "../context/RuntimeContext";
import { CompanySummary, localFetch } from "../lib/localApi";

interface ProvisioningCollectionStatus {
  collection: string;
  expectedCount: number;
  localCount: number;
  isComplete: boolean;
  lastVerifiedAt: string;
}

interface ProvisioningSummary {
  companyId: string;
  storeId: string;
  totalCollections: number;
  completeCollections: number;
  totalExpectedRecords: number;
  totalLocalRecords: number;
  readinessPercent: number;
  isFullyProvisioned: boolean;
  offlineReady?: boolean;
  readinessStatus?: string;
  readinessReason?: string;
  missingMandatoryCollections?: string[];
  incompleteCollections?: string[];
  collections: ProvisioningCollectionStatus[];
}

interface SyncConflictItem {
  id: string;
  companyId: string;
  operationId: string;
  entityType: string;
  entityId?: string | null;
  conflictType: string;
  severity: string;
  status: string;
  localPayloadJson?: string | null;
  serverStateJson?: string | null;
  details?: string | null;
  createdAt: string;
}

export function OfflineStoresHubPage() {
  const { session, switchCompany, triggerSyncNow, notify } = useRuntime();
  const navigate = useNavigate();
  const [prov, setProv] = useState<ProvisioningSummary | null>(null);
  const [storeProvMap, setStoreProvMap] = useState<Record<string, ProvisioningSummary>>({});
  const [conflicts, setConflicts] = useState<SyncConflictItem[]>([]);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [repairing, setRepairing] = useState(false);

  const loadProvisioning = async () => {
    try {
      const [activeRes, allRes, confRes] = await Promise.all([
        localFetch<{ provisioning?: ProvisioningSummary }>("/api/local/provisioning/status").catch(() => null),
        localFetch<{ stores?: Record<string, ProvisioningSummary> }>("/api/local/provisioning/status-all").catch(() => null),
        localFetch<{ conflicts?: SyncConflictItem[] }>("/api/local/sync/conflicts").catch(() => null),
      ]);
      setProv(activeRes?.provisioning || null);
      if (allRes?.stores) setStoreProvMap(allRes.stores);
      if (confRes?.conflicts) setConflicts(confRes.conflicts.filter((c) => c.status === "OPEN"));
    } catch {
      setProv(null);
    }
  };

  const handleResolveConflict = async (conflictId: string, resolution: "KEEP_LOCAL" | "ACCEPT_CLOUD") => {
    setResolvingId(conflictId);
    try {
      await localFetch(`/api/local/sync/conflicts/${encodeURIComponent(conflictId)}/resolve`, {
        method: "POST",
        body: JSON.stringify({ resolution }),
      });
      notify(
        resolution === "KEEP_LOCAL"
          ? "Kept local edit and re-queued for sync."
          : "Accepted cloud state and dismissed conflict.",
        "success"
      );
      await loadProvisioning();
    } catch (err: any) {
      notify(`Failed to resolve conflict: ${err.message}`, "error");
    } finally {
      setResolvingId(null);
    }
  };

  useEffect(() => {
    loadProvisioning();
  }, [session?.company?.id]);

  const handleRepair = async () => {
    setRepairing(true);
    try {
      await localFetch("/api/local/provisioning/repair", { method: "POST" });
      notify("Store provisioning repair started (pending outbox preserved).", "success");
      setTimeout(loadProvisioning, 2500);
    } catch (err: any) {
      notify(`Repair failed: ${err.message}`, "error");
    } finally {
      setRepairing(false);
    }
  };

  const companies: CompanySummary[] =
    session?.companies && session.companies.length > 0
      ? session.companies
      : session?.company?.id
        ? [session.company]
        : [];

  const activeCompanyId = session?.company?.id;

  const handleOpenStore = async (comp: CompanySummary) => {
    if (comp.id !== activeCompanyId) {
      await switchCompany(comp.id);
    }
    const targetSlug = comp.slug || comp.id;
    navigate(`/admin/${targetSlug}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 md:p-10 text-slate-900 dark:text-slate-100">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-amber-500">
              Multi-Store Offline Hub
            </div>
            <h1 className="text-2xl md:text-3xl font-black mt-1">
              Your Cached Stores & Branches ({companies.length})
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Switch between your businesses offline with each store&apos;s category, operational status, and subscription state preserved.
            </p>
          </div>
          <button
            onClick={() => triggerSyncNow()}
            className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-black text-xs font-bold"
          >
            Sync All Now
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {companies.map((comp) => {
            const isCurrent = comp.id === activeCompanyId;
            const sub = comp.subscription;
            const isSubActive = Boolean(sub?.isActive || sub?.status === "ACTIVE" || sub?.status === "TRIALING");
            const planLabel = sub?.plan?.name || "No Active Plan";
            const storeStatus = (comp.status || "ACTIVE").toUpperCase();

            return (
              <div
                key={comp.id}
                className={`rounded-3xl border p-6 bg-white dark:bg-slate-900 flex flex-col justify-between space-y-5 transition-all ${isCurrent
                  ? "border-amber-500 ring-2 ring-amber-500/20 shadow-lg"
                  : "border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-700"
                  }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-amber-500">
                      <BuildingStorefrontIcon className="w-6 h-6" />
                    </div>
                    <div className="flex flex-wrap gap-1.5 justify-end">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${storeStatus === "ACTIVE"
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-rose-500/15 text-rose-500"
                          }`}
                      >
                        Store: {storeStatus}
                      </span>
                      {isCurrent && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/15 text-amber-500">
                          Active
                        </span>
                      )}
                      {(() => {
                        const sp = storeProvMap[comp.id] || (isCurrent ? prov : null);
                        const ready = Boolean(sp?.offlineReady ?? sp?.isFullyProvisioned);
                        const label = sp?.readinessStatus || (ready ? "OFFLINE_READY" : "NOT_PROVISIONED");
                        return (
                          <span
                            title={sp?.readinessReason || "Provisioning status"}
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${ready
                              ? "bg-emerald-500/15 text-emerald-500"
                              : sp && sp.totalLocalRecords > 0
                                ? "bg-amber-500/15 text-amber-500"
                                : "bg-slate-500/15 text-slate-400"
                              }`}
                          >
                            {label === "OFFLINE_READY" ? "Offline Ready" : label.replace(/_/g, " ")}
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  <div>
                    <h2 className="text-lg font-black truncate">{comp.name}</h2>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {comp.category || "e-commerce"} • {comp.currency || "KES"}
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {isSubActive ? (
                        <CheckCircleIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <ExclamationTriangleIcon className="w-4 h-4 text-amber-500 shrink-0" />
                      )}
                      <span className="text-xs font-bold truncate">{planLabel}</span>
                    </div>
                    <span
                      className={`text-[10px] font-extrabold uppercase ${isSubActive ? "text-emerald-500" : "text-rose-400"
                        }`}
                    >
                      {sub?.status || "INACTIVE"}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => handleOpenStore(comp)}
                  className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black flex items-center justify-center gap-2"
                >
                  <span>{isCurrent ? "Open Active Workspace" : "Switch & Open Store"}</span>
                  <ArrowRightIcon className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Store Data Health Monitor */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-amber-500">
                Store Data Health Monitor
              </div>
              <h2 className="text-xl font-black mt-0.5">
                {session?.company?.name || "Active Store"} — Offline Readiness
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Verified local vs. expected server dataset counts. Repairs never discard pending offline outbox operations.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={loadProvisioning}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ArrowPathIcon className="w-4 h-4" />
                Diagnose Missing Data
              </button>
              <button
                onClick={handleRepair}
                disabled={repairing}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <WrenchScrewdriverIcon className="w-4 h-4" />
                {repairing ? "Repairing..." : "Repair Store Provisioning"}
              </button>
            </div>
          </div>

          {prov ? (
            <>
              <div
                className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs ${prov.offlineReady ?? prov.isFullyProvisioned
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
                  }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {(prov.offlineReady ?? prov.isFullyProvisioned) ? (
                    <CheckCircleIcon className="w-4 h-4 shrink-0" />
                  ) : (
                    <ExclamationTriangleIcon className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {prov.readinessStatus || ((prov.offlineReady ?? prov.isFullyProvisioned) ? "OFFLINE_READY" : "INCOMPLETE")}
                  </span>
                </div>
                <span className="text-[11px] opacity-90">
                  {prov.readinessReason || ((prov.offlineReady ?? prov.isFullyProvisioned) ? "All mandatory datasets verified." : "Some datasets are missing or incomplete.")}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Data Completeness</div>
                  <div className="text-2xl font-black mt-1 text-amber-500">{prov.readinessPercent}%</div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Datasets Verified</div>
                  <div className="text-2xl font-black mt-1">
                    {prov.completeCollections} / {prov.totalCollections}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Records Persisted</div>
                  <div className="text-2xl font-black mt-1">
                    {prov.totalLocalRecords} / {prov.totalExpectedRecords}
                  </div>
                </div>
              </div>

              {prov.collections.length > 0 && (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase text-[10px]">
                      <tr>
                        <th className="p-3">Dataset</th>
                        <th className="p-3">Status</th>
                        <th className="p-3">Local / Expected</th>
                        <th className="p-3">Last Verified</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {prov.collections.map((c) => {
                        const statusLabel = c.isComplete
                          ? "Complete"
                          : c.localCount > 0
                            ? "Partial"
                            : "Missing";
                        return (
                          <tr key={c.collection}>
                            <td className="p-3 font-bold">{c.collection}</td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${c.isComplete
                                  ? "bg-emerald-500/15 text-emerald-500"
                                  : c.localCount > 0
                                    ? "bg-amber-500/15 text-amber-500"
                                    : "bg-rose-500/15 text-rose-500"
                                  }`}
                              >
                                {statusLabel}
                              </span>
                            </td>
                            <td className="p-3 font-mono">
                              {c.localCount} / {c.expectedCount}
                            </td>
                            <td className="p-3 text-slate-500">
                              {c.lastVerifiedAt ? new Date(c.lastVerifiedAt).toLocaleString() : "-"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <div className="text-xs text-slate-500">No provisioning manifest recorded yet for this store.</div>
          )}
        </div>

        {/* Interactive Sync Conflict Resolution */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-amber-500">
                Sync Conflict Reconciliation
              </div>
              <h2 className="text-xl font-black mt-0.5">
                Open Conflicts ({conflicts.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Review simultaneous cloud and offline edits side-by-side before choosing which version wins.
              </p>
            </div>
          </div>

          {conflicts.length === 0 ? (
            <div className="text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl px-4 py-3 font-medium">
              No open sync conflicts for this store.
            </div>
          ) : (
            <div className="space-y-4">
              {conflicts.map((c) => (
                <div key={c.id} className="rounded-2xl border border-amber-500/30 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-black">
                      {c.entityType} {c.entityId ? `(${c.entityId})` : ""} — <span className="text-amber-500">{c.conflictType}</span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        disabled={resolvingId === c.id}
                        onClick={() => handleResolveConflict(c.id, "KEEP_LOCAL")}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black disabled:opacity-50"
                      >
                        Keep Local (Retry Sync)
                      </button>
                      <button
                        disabled={resolvingId === c.id}
                        onClick={() => handleResolveConflict(c.id, "ACCEPT_CLOUD")}
                        className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-xs font-bold disabled:opacity-50"
                      >
                        Accept Cloud
                      </button>
                    </div>
                  </div>
                  {c.details && <div className="text-xs text-slate-500 dark:text-slate-400">{c.details}</div>}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] font-mono">
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-x-auto">
                      <div className="text-[10px] font-bold uppercase text-amber-500 mb-1">Local Payload</div>
                      <pre className="whitespace-pre-wrap break-all">{c.localPayloadJson || "{}"}</pre>
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-x-auto">
                      <div className="text-[10px] font-bold uppercase text-sky-500 mb-1">Cloud State</div>
                      <pre className="whitespace-pre-wrap break-all">{c.serverStateJson || "{}"}</pre>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
