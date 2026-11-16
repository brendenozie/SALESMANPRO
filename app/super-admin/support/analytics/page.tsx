"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  ChartBarIcon,
  ClockIcon,
  ShieldCheckIcon,
  StarIcon,
  BoltIcon,
} from "@heroicons/react/24/outline";

export default function SupportAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [environment, setEnvironment] = useState("ALL");
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [sweepResult, setSweepResult] = useState<string | null>(null);
  const [runningSweep, setRunningSweep] = useState(false);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ days: String(days) });
      if (environment !== "ALL") params.append("environment", environment);
      const res = await fetch(`/api/support/analytics?${params.toString()}`);
      const data = await res.json();
      if (data.success) setAnalytics(data.analytics);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [days, environment]);

  const handleRunSweep = async () => {
    setRunningSweep(true);
    setSweepResult(null);
    try {
      const res = await fetch("/api/support/automation/run", { method: "POST" });
      const data = await res.json();
      if (data.success && data.summary) {
        setSweepResult(
          `Sweep complete: ${data.summary.warningsSent} SLA warnings, ${data.summary.breachesEscalated} breaches escalated, ${data.summary.ticketsAutoClosed} stale tickets closed.`
        );
        loadAnalytics();
      } else {
        setSweepResult(data.error || "Sweep failed");
      }
    } catch (err: any) {
      setSweepResult(err?.message || "Sweep failed");
    } finally {
      setRunningSweep(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/super-admin/support"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-orange-600 mb-2"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            Back to Support Desk
          </Link>
          <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ChartBarIcon className="w-7 h-7 text-orange-600" />
            Support Operations Intelligence
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>

          <select
            value={environment}
            onChange={(e) => setEnvironment(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold"
          >
            <option value="ALL">All Environments</option>
            <option value="SALESMANPRO_PLATFORM">SalesmanPro</option>
            <option value="GHUBA_MARKETPLACE">Ghuba</option>
            <option value="SCHOOL_INSTITUTION">School</option>
            <option value="INTERNAL_OPS">Internal Ops</option>
          </select>

          <button
            onClick={handleRunSweep}
            disabled={runningSweep}
            className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 disabled:opacity-50 flex items-center gap-1.5"
          >
            <BoltIcon className="w-4 h-4" />
            {runningSweep ? "Running SLA Sweep..." : "Run SLA & Auto-Close Sweep"}
          </button>
        </div>
      </div>

      {sweepResult && (
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          {sweepResult}
        </div>
      )}

      {loading || !analytics ? (
        <div className="p-12 text-center text-xs text-slate-400">
          Aggregating support intelligence...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Total Volume</div>
              <div className="text-2xl font-black mt-1">{analytics.total}</div>
              <div className="text-[11px] text-slate-400 mt-1">{analytics.unassigned} unassigned</div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-bold text-emerald-600 uppercase flex items-center gap-1">
                <ShieldCheckIcon className="w-3.5 h-3.5" />
                SLA Compliance
              </div>
              <div className="text-2xl font-black text-emerald-600 mt-1">
                {analytics.slaCompliancePct}%
              </div>
              <div className="text-[11px] text-slate-400 mt-1">{analytics.slaBreached} breached</div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-bold text-blue-600 uppercase flex items-center gap-1">
                <ClockIcon className="w-3.5 h-3.5" />
                Avg First Response
              </div>
              <div className="text-2xl font-black mt-1">
                {analytics.avgFirstResponseMinutes !== null
                  ? `${analytics.avgFirstResponseMinutes}m`
                  : "—"}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-bold text-purple-600 uppercase">Avg Resolution</div>
              <div className="text-2xl font-black mt-1">
                {analytics.avgResolutionHours !== null
                  ? `${analytics.avgResolutionHours}h`
                  : "—"}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-bold text-amber-500 uppercase flex items-center gap-1">
                <StarIcon className="w-3.5 h-3.5" />
                CSAT Score
              </div>
              <div className="text-2xl font-black mt-1">
                {analytics.avgCsat !== null ? `${analytics.avgCsat} / 5` : "—"}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">{analytics.csatCount} ratings</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="font-bold text-sm">By Environment</h3>
              {Object.entries(analytics.byEnvironment).map(([env, count]: any) => (
                <div key={env} className="flex justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-300">{env.replace(/_/g, " ")}</span>
                  <span className="font-bold">{count}</span>
                </div>
              ))}
            </div>

            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="font-bold text-sm">Top Problem Modules</h3>
              {analytics.topModules.length === 0 ? (
                <p className="text-xs text-slate-400">No module tags recorded yet.</p>
              ) : (
                analytics.topModules.map((m: any) => (
                  <div key={m.module} className="flex justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300">{m.module}</span>
                    <span className="font-bold">{m.count}</span>
                  </div>
                ))
              )}
            </div>

            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="font-bold text-sm">Agent Workload</h3>
              {analytics.agents.length === 0 ? (
                <p className="text-xs text-slate-400">No assigned tickets in period.</p>
              ) : (
                analytics.agents.map((a: any, i: number) => (
                  <div key={i} className="flex justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300">{a.name}</span>
                    <span className="font-bold">
                      {a.resolved} / {a.assigned} resolved
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
