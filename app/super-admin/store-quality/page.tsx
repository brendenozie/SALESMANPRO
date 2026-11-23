"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import toast, { Toaster } from "react-hot-toast";
import {
  ShieldCheckIcon,
  MagnifyingGlassIcon,
  ArrowPathIcon,
  PlayIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ChartBarIcon,
  BuildingStorefrontIcon,
  ArrowTopRightOnSquareIcon,
  FunnelIcon,
  SparklesIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@heroicons/react/24/outline";

interface StoreSummary {
  totalStores: number;
  auditedCount: number;
  unauditedCount: number;
  excellentCount: number;
  goodCount: number;
  needsImprovementCount: number;
  weakCount: number;
  criticalCount: number;
  brokenFunctionalityCount: number;
  unresolvedCriticalStoresCount: number;
  avgQualityScore: number;
  avgFunctionalCompletion: number;
  avgVerificationCoverage: number;
  recentAuditsCount: number;
}

interface StoreRow {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  category?: string | null;
  variant?: string | null;
  verticalKey: string;
  domain: string;
  hasWebsite: boolean;
  showOnGhuba: boolean;
  currency: string;
  ownerName: string;
  ownerEmail?: string | null;
  isPriority: boolean;
  counts: {
    Product: number;
    marketplaceListings: number;
    Payment: number;
    serviceBookings: number;
  };
  audit: {
    id: string;
    overallScore: number;
    scoreBand: string;
    functionalCompletion: number;
    verificationCoverage: number;
    criticalCount: number;
    scoreDelta?: number | null;
    lastAuditDate: string;
  } | null;
  openIssuesCount: number;
  openCriticalIssuesCount: number;
}

function getScoreBadgeClasses(score?: number | null) {
  if (score === undefined || score === null) {
    return "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700";
  }
  if (score >= 95) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20";
  }
  if (score >= 85) {
    return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20";
  }
  if (score >= 70) {
    return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20";
  }
  if (score >= 50) {
    return "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/10 dark:text-orange-400 dark:border-orange-500/20";
  }
  return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20";
}

export default function StoreQualityDashboardPage() {
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [summary, setSummary] = useState<StoreSummary | null>(null);
  const [verticals, setVerticals] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [auditingId, setAuditingId] = useState<string | null>(null);
  const [batchAuditing, setBatchAuditing] = useState(false);

  // Filters & Pagination
  const [search, setSearch] = useState("");
  const [vertical, setVertical] = useState("all");
  const [auditStatus, setAuditStatus] = useState("all");
  const [scoreBand, setScoreBand] = useState("all");
  const [issueFilter, setIssueFilter] = useState("all");
  const [priorityOnly, setPriorityOnly] = useState(true);
  const [sortBy, setSortBy] = useState("updatedAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);

  const fetchInventory = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "25",
        vertical,
        auditStatus,
        scoreBand,
        issueFilter,
        priorityOnly: String(priorityOnly),
        sortBy,
        sortOrder,
      });
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/super-admin/store-quality?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setStores(data.stores || []);
        setSummary(data.summary || null);
        setVerticals(data.verticals || []);
        setTotalPages(data.pagination?.totalPages || 1);
        setTotalFiltered(data.pagination?.total || 0);
      } else {
        toast.error(data.message || "Failed to load store quality inventory");
      }
    } catch (err: any) {
      toast.error(err?.message || "Network error loading store quality inventory");
    } finally {
      setLoading(false);
    }
  }, [page, search, vertical, auditStatus, scoreBand, issueFilter, priorityOnly, sortBy, sortOrder]);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const handleRunAudit = async (companyId: string, name: string) => {
    setAuditingId(companyId);
    const toastId = toast.loading(`Auditing ${name}...`);
    try {
      const res = await fetch("/api/super-admin/store-quality/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId }),
      });
      const data = await res.json();
      if (data.success && data.auditedCount > 0) {
        const score = data.results?.[0]?.overallScore;
        toast.success(`Audited ${name}: ${score}/100`, { id: toastId });
        fetchInventory();
      } else {
        toast.error(data.message || "Audit failed", { id: toastId });
      }
    } catch (err: any) {
      toast.error(err?.message || "Audit request failed", { id: toastId });
    } finally {
      setAuditingId(null);
    }
  };

  const handleBatchPriorityAudit = async () => {
    setBatchAuditing(true);
    const toastId = toast.loading("Running evidence-based audit across priority stores...");
    try {
      const res = await fetch("/api/super-admin/store-quality/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priorityOnly: true }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(
          `Completed batch audit: ${data.auditedCount} stores audited (${data.failedCount} failed)`,
          { id: toastId }
        );
        fetchInventory();
      } else {
        toast.error(data.message || "Batch audit failed", { id: toastId });
      }
    } catch (err: any) {
      toast.error(err?.message || "Batch audit error", { id: toastId });
    } finally {
      setBatchAuditing(false);
    }
  };

  const totalDist = summary
    ? Math.max(
        1,
        summary.excellentCount +
          summary.goodCount +
          summary.needsImprovementCount +
          summary.weakCount +
          summary.criticalCount +
          summary.unauditedCount
      )
    : 1;

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-1">
            <ShieldCheckIcon className="h-4 w-4" />
            <span>Store Quality & Operations</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Store Quality & QA Command Center
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Evidence-based vertical auditing, functional verification, issue remediation, and operational readiness across SalesmanPro stores.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => {
              setPriorityOnly((p) => !p);
              setPage(1);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
              priorityOnly
                ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            }`}
          >
            {priorityOnly ? "Showing Priority Stores" : "Showing All Stores"}
          </button>

          <button
            onClick={handleBatchPriorityAudit}
            disabled={batchAuditing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-all"
          >
            <PlayIcon className="h-4 w-4" />
            <span>{batchAuditing ? "Auditing Priority Stores..." : "Audit All Priority Stores"}</span>
          </button>

          <button
            onClick={fetchInventory}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
          >
            <ArrowPathIcon className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Grid */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Stores
            </p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              {summary.totalStores}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {summary.auditedCount} audited · {summary.unauditedCount} pending
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Avg Quality Score
            </p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              {summary.avgQualityScore}
              <span className="text-sm font-semibold text-slate-400">/100</span>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {summary.excellentCount} excellent · {summary.goodCount} good
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Functional Completion
            </p>
            <p className="text-2xl font-black text-sky-600 dark:text-sky-400 mt-1">
              {summary.avgFunctionalCompletion}%
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Verification: {summary.avgVerificationCoverage}%
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Needs Improvement
            </p>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
              {summary.needsImprovementCount + summary.weakCount}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {summary.needsImprovementCount} fair · {summary.weakCount} weak
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Critical / Broken
            </p>
            <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
              {summary.criticalCount}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {summary.unresolvedCriticalStoresCount} with critical issues
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Audit Activity
            </p>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              {summary.recentAuditsCount}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Total persisted runs
            </p>
          </div>
        </div>
      )}

      {/* Health Distribution Bar */}
      {summary && (
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <ChartBarIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Store Health Distribution
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Excellent ({summary.excellentCount})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Good ({summary.goodCount})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Needs Work ({summary.needsImprovementCount})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> Weak ({summary.weakCount})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Critical ({summary.criticalCount})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" /> Unaudited ({summary.unauditedCount})
              </span>
            </div>
          </div>
          <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            <div style={{ width: `${(summary.excellentCount / totalDist) * 100}%` }} className="bg-emerald-500 transition-all" />
            <div style={{ width: `${(summary.goodCount / totalDist) * 100}%` }} className="bg-sky-500 transition-all" />
            <div style={{ width: `${(summary.needsImprovementCount / totalDist) * 100}%` }} className="bg-amber-500 transition-all" />
            <div style={{ width: `${(summary.weakCount / totalDist) * 100}%` }} className="bg-orange-500 transition-all" />
            <div style={{ width: `${(summary.criticalCount / totalDist) * 100}%` }} className="bg-rose-500 transition-all" />
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search store name, slug, category, or owner email..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={vertical}
            onChange={(e) => {
              setVertical(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Verticals</option>
            {verticals.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>

          <select
            value={auditStatus}
            onChange={(e) => {
              setAuditStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="all">Audit: All</option>
            <option value="audited">Audited</option>
            <option value="unaudited">Not Audited</option>
          </select>

          <select
            value={scoreBand}
            onChange={(e) => {
              setScoreBand(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="all">Score: All Bands</option>
            <option value="EXCELLENT">Excellent (95-100)</option>
            <option value="GOOD">Good (85-94)</option>
            <option value="NEEDS_IMPROVEMENT">Needs Work (70-84)</option>
            <option value="WEAK">Weak (50-69)</option>
            <option value="CRITICAL">Critical (30-49)</option>
            <option value="NON_FUNCTIONAL">Non-Functional (0-29)</option>
          </select>

          <select
            value={issueFilter}
            onChange={(e) => {
              setIssueFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="all">Issues: All</option>
            <option value="with_critical">With Critical Issues</option>
            <option value="with_open">With Open Issues</option>
          </select>

          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [sb, so] = e.target.value.split(":");
              setSortBy(sb);
              setSortOrder(so as "asc" | "desc");
            }}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="updatedAt:desc">Sort: Recently Active</option>
            <option value="score:desc">Sort: Highest Score</option>
            <option value="score:asc">Sort: Lowest Score</option>
            <option value="critical:desc">Sort: Most Critical Issues</option>
            <option value="name:asc">Sort: Name (A-Z)</option>
          </select>
        </div>
      </div>

      {/* Store Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-4">Store</th>
                <th className="py-3.5 px-4">Vertical</th>
                <th className="py-3.5 px-4">Owner</th>
                <th className="py-3.5 px-4">Quality Score</th>
                <th className="py-3.5 px-4">Completion / Verified</th>
                <th className="py-3.5 px-4">Open Issues</th>
                <th className="py-3.5 px-4">Last Audit</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    Loading store inventory...
                  </td>
                </tr>
              ) : stores.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    No stores match your current filters.
                  </td>
                </tr>
              ) : (
                stores.map((store) => (
                  <tr
                    key={store.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                          {store.logoUrl ? (
                            <img
                              src={store.logoUrl}
                              alt={store.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <BuildingStorefrontIcon className="h-5 w-5 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/super-admin/store-quality/${store.id}`}
                            className="font-bold text-slate-900 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 truncate block"
                          >
                            {store.name}
                          </Link>
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono">/admin/{store.slug}</span>
                            {store.hasWebsite && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                                WEB
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {store.verticalKey}
                      </span>
                      {store.variant && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {store.variant}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {store.ownerName}
                      </div>
                      {store.ownerEmail && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {store.ownerEmail}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {store.audit ? (
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-black ${getScoreBadgeClasses(
                              store.audit.overallScore
                            )}`}
                          >
                            {store.audit.overallScore}/100
                          </span>
                          {store.audit.scoreDelta !== null && store.audit.scoreDelta !== undefined && (
                            <span
                              className={`text-[11px] font-bold ${
                                store.audit.scoreDelta > 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : store.audit.scoreDelta < 0
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-slate-400"
                              }`}
                            >
                              {store.audit.scoreDelta > 0 ? `+${store.audit.scoreDelta}` : store.audit.scoreDelta}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700">
                          Not Audited
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {store.audit ? (
                        <div className="text-xs">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {store.audit.functionalCompletion}% complete
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {store.audit.verificationCoverage}% verified
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        {store.openCriticalIssuesCount > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold border border-rose-500/20">
                            {store.openCriticalIssuesCount} CRIT
                          </span>
                        )}
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {store.openIssuesCount} open
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                      {store.audit?.lastAuditDate
                        ? new Date(store.audit.lastAuditDate).toLocaleDateString()
                        : "Never"}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleRunAudit(store.id, store.name)}
                          disabled={auditingId === store.id}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold transition-all disabled:opacity-50"
                        >
                          {auditingId === store.id ? "Auditing..." : "Audit"}
                        </button>
                        <Link
                          href={`/super-admin/store-quality/${store.id}`}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition-all"
                        >
                          Inspect
                        </Link>
                        <Link
                          href={`/admin/${store.slug}`}
                          target="_blank"
                          title="Open Store Admin Dashboard"
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all"
                        >
                          <ArrowTopRightOnSquareIcon className="h-4 w-4" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span>
            Showing page {page} of {totalPages} ({totalFiltered} stores)
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
