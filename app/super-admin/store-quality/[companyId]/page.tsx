"use client";

import React, { useState, useEffect, useCallback, use } from "react";
import Link from "next/link";
import toast, { Toaster } from "react-hot-toast";
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  PlayIcon,
  BeakerIcon,
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  BuildingStorefrontIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";

type TabKey = "overview" | "features" | "issues" | "recommendations" | "history" | "tests";

function statusBadge(status: string) {
  switch (status) {
    case "VERIFIED_FUNCTIONAL":
      return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";
    case "FUNCTIONAL_WITH_LIMITATIONS":
      return "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20";
    case "PARTIALLY_IMPLEMENTED":
      return "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20";
    case "BROKEN":
    case "BLOCKED":
      return "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20";
    case "NOT_APPLICABLE":
      return "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700";
    default:
      return "bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20";
  }
}

export default function StoreQualityDetailPage({
  params,
}: {
  params: Promise<{ companyId: string }>;
}) {
  const { companyId } = use(params);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [runningAudit, setRunningAudit] = useState(false);
  const [runningTests, setRunningTests] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [featureSearch, setFeatureSearch] = useState("");
  const [featureStatusFilter, setFeatureStatusFilter] = useState("all");
  const [expandedFeatureId, setExpandedFeatureId] = useState<string | null>(null);
  const [issueStatusFilter, setIssueStatusFilter] = useState("all");

  const fetchDetail = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/super-admin/store-quality/${companyId}`);
      const json = await res.json();
      if (json.success) {
        setData(json);
      } else {
        toast.error(json.message || "Failed to load store details");
      }
    } catch (err: any) {
      toast.error(err?.message || "Network error");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleRunAudit = async () => {
    setRunningAudit(true);
    const tId = toast.loading("Running full store quality audit...");
    try {
      const res = await fetch("/api/super-admin/store-quality/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(`Audit complete: ${json.results?.[0]?.overallScore ?? ""}/100`, { id: tId });
        fetchDetail();
      } else {
        toast.error(json.message || "Audit failed", { id: tId });
      }
    } catch (err: any) {
      toast.error(err?.message || "Audit error", { id: tId });
    } finally {
      setRunningAudit(false);
    }
  };

  const handleRunTests = async (scope: "FULL" | "CATEGORY" = "FULL", targetCategory?: string) => {
    setRunningTests(true);
    const tId = toast.loading("Executing automated verification tests...");
    try {
      const res = await fetch(`/api/super-admin/store-quality/${companyId}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, targetCategory }),
      });
      const json = await res.json();
      if (json.success) {
        const tr = json.testRun;
        toast.success(`Tests finished: ${tr.passedTests}/${tr.totalTests} passed`, { id: tId });
        fetchDetail();
      } else {
        toast.error(json.message || "Test execution failed", { id: tId });
      }
    } catch (err: any) {
      toast.error(err?.message || "Test error", { id: tId });
    } finally {
      setRunningTests(false);
    }
  };

  const handleUpdateIssue = async (issueId: string, status: string, remediationNotes?: string) => {
    try {
      const res = await fetch(`/api/super-admin/store-quality/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, remediationNotes }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(`Issue marked ${status}`);
        fetchDetail();
      } else {
        toast.error(json.message || "Failed to update issue");
      }
    } catch (err: any) {
      toast.error(err?.message || "Update failed");
    }
  };

  if (loading && !data) {
    return (
      <div className="py-24 text-center text-slate-500 dark:text-slate-400">
        Loading Store Quality Dashboard...
      </div>
    );
  }

  if (!data?.store) {
    return (
      <div className="py-24 text-center text-rose-500">
        Store not found.{" "}
        <Link href="/super-admin/store-quality" className="underline">
          Back to Store Quality
        </Link>
      </div>
    );
  }

  const { store, latestAudit, auditHistory, issues, testRuns } = data;
  const categories = (latestAudit?.categoryScores as any[]) || [];
  const features = (latestAudit?.featureResults as any[]) || [];
  const recommendations = (latestAudit?.recommendations as any[]) || [];

  const filteredFeatures = features.filter((f) => {
    const matchesSearch =
      !featureSearch.trim() ||
      f.featureName.toLowerCase().includes(featureSearch.toLowerCase()) ||
      f.category.toLowerCase().includes(featureSearch.toLowerCase());
    const matchesStatus = featureStatusFilter === "all" || f.status === featureStatusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredIssues = (issues || []).filter(
    (i: any) => issueStatusFilter === "all" || i.status === issueStatusFilter
  );

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      {/* Back Link */}
      <div>
        <Link
          href="/super-admin/store-quality"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Store Quality Inventory</span>
        </Link>
      </div>

      {/* Store Header */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="h-14 w-14 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
            {store.logoUrl ? (
              <img src={store.logoUrl} alt={store.name} className="h-full w-full object-cover" />
            ) : (
              <BuildingStorefrontIcon className="h-7 w-7 text-slate-400" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black text-slate-900 dark:text-white">{store.name}</h1>
              <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold border border-amber-500/20">
                {store.verticalDisplayName}
              </span>
              {latestAudit && (
                <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-black">
                  {latestAudit.overallScore}/100 · {latestAudit.scoreBand}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              <span>ID: <code className="font-mono">{store.id}</code></span>
              <span>Slug: <code className="font-mono">{store.slug}</code></span>
              <span>Owner: {store.owner?.name || store.owner?.email || "Unassigned"}</span>
              <span>Domain: {store.domain}</span>
              <span>
                Last Audit:{" "}
                {latestAudit ? new Date(latestAudit.createdAt).toLocaleString() : "Never"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleRunAudit}
            disabled={runningAudit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-sm disabled:opacity-50"
          >
            <PlayIcon className="h-4 w-4" />
            <span>{runningAudit ? "Auditing..." : "Run Audit"}</span>
          </button>

          <button
            onClick={() => handleRunTests("FULL")}
            disabled={runningTests}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm disabled:opacity-50"
          >
            <BeakerIcon className="h-4 w-4" />
            <span>{runningTests ? "Testing..." : "Run Tests"}</span>
          </button>

          <Link
            href={`/admin/${store.slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            <span>Store Admin</span>
            <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
          </Link>

          <Link
            href={`/stores/${store.slug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            <span>Storefront</span>
            <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
          </Link>

          <a
            href={`/api/super-admin/store-quality/${store.id}/export?format=csv`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
            <span>CSV</span>
          </a>
        </div>
      </div>

      {/* Quality Sub-score Strip */}
      {latestAudit && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {[
            { label: "Overall", val: `${latestAudit.overallScore}/100` },
            { label: "Completion", val: `${latestAudit.functionalCompletion}%` },
            { label: "Verified", val: `${latestAudit.verificationCoverage}%` },
            { label: "Readiness", val: `${latestAudit.operationalReadiness}%` },
            { label: "Vertical", val: `${latestAudit.businessVerticalScore}/100` },
            { label: "Security", val: `${latestAudit.securityScore}/100` },
            { label: "Data Integrity", val: `${latestAudit.dataIntegrityScore}/100` },
            { label: "UX / Perf", val: `${latestAudit.uxScore}/100` },
          ].map((m) => (
            <div
              key={m.label}
              className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {m.label}
              </p>
              <p className="text-lg font-black text-slate-900 dark:text-white mt-1">{m.val}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { key: "overview", label: "Categories & Overview" },
          { key: "features", label: `Feature Matrix (${features.length})` },
          { key: "issues", label: `Issues (${issues?.length || 0})` },
          { key: "recommendations", label: `Recommendations (${recommendations.length})` },
          { key: "history", label: `Audit History (${auditHistory?.length || 0})` },
          { key: "tests", label: `Automated Tests (${testRuns?.length || 0})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key as TabKey)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === t.key
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {!latestAudit && activeTab !== "tests" ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
          <p className="text-slate-600 dark:text-slate-400 text-sm mb-4">
            This store has not been audited yet. Run an evidence-based audit to inspect all 13 categories and generate real findings.
          </p>
          <button
            onClick={handleRunAudit}
            disabled={runningAudit}
            className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
          >
            {runningAudit ? "Running Audit..." : "Run Initial Store Audit"}
          </button>
        </div>
      ) : null}

      {latestAudit && activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Category Score Breakdown (Weighted for {store.verticalDisplayName})
            </h2>
            {categories.map((cat) => (
              <div key={cat.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {cat.code}. {cat.label}{" "}
                    <span className="text-slate-400 font-normal">
                      ({cat.applicable ? `${cat.weight}% weight` : "N/A"})
                    </span>
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {cat.applicable ? `${cat.score}/100` : "N/A"}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  {cat.applicable && (
                    <div
                      style={{ width: `${cat.score || 0}%` }}
                      className={`h-full rounded-full ${
                        (cat.score || 0) >= 85
                          ? "bg-emerald-500"
                          : (cat.score || 0) >= 70
                          ? "bg-amber-500"
                          : "bg-rose-500"
                      }`}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Store Inventory & Metrics
            </h2>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Category / Variant</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">
                  {store.category || "—"} {store.variant ? `/ ${store.variant}` : ""}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Products</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">{store.counts?.Product ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Marketplace Listings</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">{store.counts?.marketplaceListings ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Service Bookings</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">{store.counts?.serviceBookings ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Payments</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">{store.counts?.Payment ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Website Pages</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">{store.counts?.websitePages ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Active Staff</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">{store.staffCount ?? 0}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {latestAudit && activeTab === "features" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={featureSearch}
              onChange={(e) => setFeatureSearch(e.target.value)}
              placeholder="Search features..."
              className="flex-1 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
            />
            <select
              value={featureStatusFilter}
              onChange={(e) => setFeatureStatusFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Statuses</option>
              <option value="VERIFIED_FUNCTIONAL">VERIFIED_FUNCTIONAL</option>
              <option value="FUNCTIONAL_WITH_LIMITATIONS">FUNCTIONAL_WITH_LIMITATIONS</option>
              <option value="PARTIALLY_IMPLEMENTED">PARTIALLY_IMPLEMENTED</option>
              <option value="NOT_IMPLEMENTED">NOT_IMPLEMENTED</option>
              <option value="BROKEN">BROKEN</option>
              <option value="NOT_APPLICABLE">NOT_APPLICABLE</option>
            </select>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Feature</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Evidence</th>
                  <th className="py-3 px-4">Last Verified</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredFeatures.map((f) => {
                  const isOpen = expandedFeatureId === f.id;
                  return (
                    <React.Fragment key={f.id}>
                      <tr
                        onClick={() => setExpandedFeatureId(isOpen ? null : f.id)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          {isOpen ? (
                            <ChevronDownIcon className="h-4 w-4 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronRightIcon className="h-4 w-4 text-slate-400 shrink-0" />
                          )}
                          <span>{f.featureName}</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${statusBadge(f.status)}`}>
                            {f.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200">
                          {f.score !== null && f.score !== undefined ? `${f.score}/100` : "N/A"}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400 font-mono truncate max-w-xs">
                          {f.evidence}
                        </td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400">
                          {new Date(f.lastVerified).toLocaleDateString()}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-slate-50/70 dark:bg-slate-950/60">
                          <td colSpan={5} className="p-4 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                            <p><strong>Expected:</strong> {f.expectedBehavior}</p>
                            <p><strong>Actual:</strong> {f.actualBehavior}</p>
                            <p><strong>Methods:</strong> {(f.verificationMethod || []).join(", ")}</p>
                            {f.route && <p><strong>Route:</strong> <code className="font-mono">{f.route}</code></p>}
                            {f.apiEndpoint && <p><strong>API:</strong> <code className="font-mono">{f.apiEndpoint}</code></p>}
                            {f.dbModel && <p><strong>DB Models:</strong> <code className="font-mono">{f.dbModel}</code></p>}
                            {f.recommendation && (
                              <p className="text-amber-700 dark:text-amber-400">
                                <strong>Recommendation:</strong> {f.recommendation}
                              </p>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "issues" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <select
              value={issueStatusFilter}
              onChange={(e) => setIssueStatusFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Issue Statuses</option>
              <option value="OPEN">OPEN</option>
              <option value="INVESTIGATING">INVESTIGATING</option>
              <option value="PLANNED">PLANNED</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="FIXED">FIXED</option>
              <option value="VERIFIED">VERIFIED</option>
              <option value="DEFERRED">DEFERRED</option>
              <option value="WONT_FIX">WONT_FIX</option>
            </select>
          </div>

          {filteredIssues.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
              No issues found for the selected filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredIssues.map((issue: any) => (
                <div
                  key={issue.id}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-500/10 text-rose-600 dark:text-rose-400">
                        {issue.severity}
                      </span>
                      <span className="font-bold text-sm text-slate-900 dark:text-white">{issue.title}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{issue.description}</p>
                    {issue.remediationNotes && (
                      <p className="text-xs text-amber-700 dark:text-amber-400">
                        Remediation: {issue.remediationNotes}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={issue.status}
                      onChange={(e) => handleUpdateIssue(issue.id, e.target.value)}
                      className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200"
                    >
                      {["OPEN", "INVESTIGATING", "PLANNED", "IN_PROGRESS", "FIXED", "VERIFIED", "DEFERRED", "WONT_FIX"].map(
                        (s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "recommendations" && (
        <div className="space-y-3">
          {recommendations.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
              No pending recommendations.
            </div>
          ) : (
            recommendations.map((rec: any) => (
              <div
                key={rec.id}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1"
              >
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                    {rec.category}
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{rec.title}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{rec.description}</p>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "history" && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Auditor</th>
                <th className="py-3 px-4">Overall Score</th>
                <th className="py-3 px-4">Delta</th>
                <th className="py-3 px-4">Completion</th>
                <th className="py-3 px-4">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(auditHistory || []).map((a: any) => (
                <tr key={a.id}>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{a.auditedByName || "Engine"}</td>
                  <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                    {a.overallScore}/100 ({a.scoreBand})
                  </td>
                  <td className="py-3 px-4 font-bold">
                    {a.scoreDelta !== null && a.scoreDelta !== undefined
                      ? a.scoreDelta > 0
                        ? `+${a.scoreDelta}`
                        : a.scoreDelta
                      : "—"}
                  </td>
                  <td className="py-3 px-4">{a.functionalCompletion}%</td>
                  <td className="py-3 px-4">{a.durationMs}ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "tests" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleRunTests("FULL")}
              disabled={runningTests}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
            >
              Run Full Suite
            </button>
            <button
              onClick={() => handleRunTests("CATEGORY", "vertical_functionality")}
              disabled={runningTests}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Test Vertical Dashboard
            </button>
            <button
              onClick={() => handleRunTests("CATEGORY", "payments_financials")}
              disabled={runningTests}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Test Financial Reconciliation
            </button>
          </div>

          {(testRuns || []).map((run: any) => (
            <div
              key={run.id}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900 dark:text-white">
                  {run.scope} Test Run — {run.status} ({run.passedTests}/{run.totalTests} passed)
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {new Date(run.createdAt).toLocaleString()} ({run.durationMs}ms)
                </span>
              </div>
              <div className="space-y-1">
                {((run.results as any[]) || []).map((r: any, idx: number) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950"
                  >
                    <span className={r.passed ? "text-emerald-600 dark:text-emerald-400 font-semibold" : "text-rose-600 dark:text-rose-400 font-semibold"}>
                      {r.passed ? "PASS" : "FAIL"} · {r.name}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">{r.message}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
