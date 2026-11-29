import React from "react";
import { useNavigate } from "react-router-dom";
import {
  BuildingStorefrontIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowRightIcon,
} from "@heroicons/react/24/outline";
import { useRuntime } from "../context/RuntimeContext";
import { CompanySummary } from "../lib/localApi";

export function OfflineStoresHubPage() {
  const { session, switchCompany, triggerSyncNow } = useRuntime();
  const navigate = useNavigate();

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
                className={`rounded-3xl border p-6 bg-white dark:bg-slate-900 flex flex-col justify-between space-y-5 transition-all ${
                  isCurrent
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
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          storeStatus === "ACTIVE"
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
                      className={`text-[10px] font-extrabold uppercase ${
                        isSubActive ? "text-emerald-500" : "text-rose-400"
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
      </div>
    </div>
  );
}
