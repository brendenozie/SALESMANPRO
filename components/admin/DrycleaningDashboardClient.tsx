"use client";

import React from "react";
import Link from "next/link";
import {
  SparklesIcon,
  TagIcon,
  TruckIcon,
  ClockIcon,
  CurrencyDollarIcon,
  CheckCircleIcon,
  ArrowRightIcon,
  PlusCircleIcon,
  QrCodeIcon,
  InboxArrowDownIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
  UserGroupIcon,
  ShieldCheckIcon,
  BanknotesIcon,
  ChartBarIcon,
} from "@heroicons/react/24/outline";

export interface DrycleaningDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  metrics?: {
    totalOrders?: number;
    newIntakeToday: number;
    inProcessing: number;
    awaitingQC?: number;
    readyForCollection: number;
    awaitingDelivery?: number;
    dispatchedOrDone: number;
    cancelledCount?: number;
    delayedAlerts: number;
    unassignedCount?: number;
    recleanCount?: number;
    unclaimedRackCount?: number;
    expressActiveCount?: number;
    revenueToday?: number;
    weekRevenue?: number;
    monthRevenue: number;
    outstandingPayments?: number;
    paidOrdersCount?: number;
    unpaidOrdersCount?: number;
    averageOrderValue?: number;
  };
  pipeline?: {
    step: string;
    stageKey?: string;
    count: number;
  }[];
  overdueOrders?: {
    id: string;
    ticket: string;
    customer: string;
    stage: string;
    promisedDate: string;
    amount: number;
  }[];
  recentOrders?: {
    id: string;
    ticket: string;
    customer: string;
    status: string;
    amount: number;
    isPaid?: boolean;
    isOverdue?: boolean;
    garmentsCount?: number | null;
    rackLocation?: string | null;
    staffName?: string | null;
    received: string;
  }[];
  staffWorkload?: {
    id: string;
    name: string;
    role: string;
    activeCount: number;
    completedToday: number;
  }[];
  customerInsights?: {
    uniqueCustomers: number;
    repeatCustomers: number;
    newCustomersThisMonth: number;
  };
  recentActivity?: {
    id: string;
    ticket: string;
    customer: string;
    stage: string;
    amount: number;
    time: string;
  }[];
  charts?: {
    volumeTrend?: { name: string; orders: number; revenue?: number }[];
  };
}

function getStageBadgeStyle(stage: string): string {
  switch (stage) {
    case "INTAKE":
      return "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300";
    case "WASHING":
    case "DRYING":
      return "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300";
    case "PRESSING":
      return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300";
    case "QUALITY_CONTROL":
    case "SUPERVISOR_REVIEW":
      return "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300";
    case "READY_FOR_COLLECTION":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300";
    case "DISPATCHED":
      return "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300";
    case "DELIVERED":
    case "COMPLETED":
      return "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300";
    case "CANCELLED":
      return "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300";
    default:
      return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  }
}

function getPipelineHref(slug: string, stageKey?: string): string {
  if (!stageKey) return `/admin/${slug}/job-cards`;
  if (stageKey === "INTAKE") return `/admin/${slug}/job-cards?tab=INTAKE`;
  if (stageKey === "IN_PROGRESS") return `/admin/${slug}/job-cards?tab=IN_PROGRESS`;
  if (stageKey === "QUALITY_CONTROL") return `/admin/${slug}/job-cards?stage=QUALITY_CONTROL`;
  if (stageKey === "READY") return `/admin/${slug}/job-cards?tab=READY`;
  return `/admin/${slug}/job-cards`;
}

export default function DrycleaningDashboardClient({
  slug,
  companyName,
  metrics = {
    totalOrders: 0,
    newIntakeToday: 0,
    inProcessing: 0,
    awaitingQC: 0,
    readyForCollection: 0,
    awaitingDelivery: 0,
    dispatchedOrDone: 0,
    cancelledCount: 0,
    delayedAlerts: 0,
    unassignedCount: 0,
    recleanCount: 0,
    unclaimedRackCount: 0,
    expressActiveCount: 0,
    revenueToday: 0,
    weekRevenue: 0,
    monthRevenue: 0,
    outstandingPayments: 0,
    paidOrdersCount: 0,
    unpaidOrdersCount: 0,
    averageOrderValue: 0,
  },
  pipeline = [
    { step: "Inspection & Tagging", stageKey: "INTAKE", count: 0 },
    { step: "Wash & Dry Clean", stageKey: "IN_PROGRESS", count: 0 },
    { step: "Steam Press & QC", stageKey: "QUALITY_CONTROL", count: 0 },
    { step: "Ready & Dispatch", stageKey: "READY", count: 0 },
  ],
  overdueOrders = [],
  recentOrders = [],
  staffWorkload = [],
  customerInsights = { uniqueCustomers: 0, repeatCustomers: 0, newCustomersThisMonth: 0 },
  recentActivity = [],
  charts = { volumeTrend: [] },
}: DrycleaningDashboardProps) {
  const effectiveSlug = slug || "drycleaning";
  const volumeTrend = charts?.volumeTrend || [];
  const maxTrendOrders = Math.max(1, ...volumeTrend.map((d) => d.orders || 0));

  const cards = [
    {
      title: "Today's Intake",
      value: metrics.newIntakeToday,
      subtitle: `${metrics.totalOrders ?? 0} total tickets on record`,
      icon: InboxArrowDownIcon,
      accent: "text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-900/30",
      href: `/admin/${effectiveSlug}/job-cards?tab=INTAKE`,
    },
    {
      title: "In Cleaning & Press",
      value: metrics.inProcessing,
      subtitle: `${metrics.awaitingQC ?? 0} awaiting quality inspection`,
      icon: ArrowPathIcon,
      accent: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30",
      href: `/admin/${effectiveSlug}/job-cards?tab=IN_PROGRESS`,
    },
    {
      title: "Ready for Collection",
      value: metrics.readyForCollection,
      subtitle: `${metrics.awaitingDelivery ?? 0} out for delivery · ${metrics.dispatchedOrDone} done today`,
      icon: SparklesIcon,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30",
      href: `/admin/${effectiveSlug}/job-cards?tab=READY`,
    },
    {
      title: "Monthly Revenue",
      value: `KES ${Number(metrics.monthRevenue || 0).toLocaleString()}`,
      subtitle: `Today: KES ${Number(metrics.revenueToday || 0).toLocaleString()} · Due: KES ${Number(metrics.outstandingPayments || 0).toLocaleString()}`,
      icon: CurrencyDollarIcon,
      accent: "text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/30",
      href: `/admin/${effectiveSlug}/service-pos`,
    },
  ];

  const quickActions = [
    {
      label: "New Garment Intake",
      href: `/admin/${effectiveSlug}/job-cards?new=1`,
      icon: PlusCircleIcon,
      color: "bg-cyan-600 hover:bg-cyan-700 text-white",
    },
    {
      label: "Laundry POS Register",
      href: `/admin/${effectiveSlug}/service-pos`,
      icon: TagIcon,
      color: "bg-emerald-600 hover:bg-emerald-700 text-white",
    },
    {
      label: "Ready for Pickup",
      href: `/admin/${effectiveSlug}/job-cards?tab=READY`,
      icon: SparklesIcon,
      color: "bg-amber-600 hover:bg-amber-700 text-white",
    },
    {
      label: "Dispatch Delivery",
      href: `/admin/${effectiveSlug}/deliveries`,
      icon: TruckIcon,
      color: "bg-purple-600 hover:bg-purple-700 text-white",
    },
    {
      label: "Overdue & QC Queue",
      href: `/admin/${effectiveSlug}/job-cards?overdueOnly=true`,
      icon: QrCodeIcon,
      color: "bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600",
    },
  ];

  const hasAttentionAlerts =
    metrics.delayedAlerts > 0 ||
    (metrics.awaitingQC ?? 0) > 0 ||
    (metrics.recleanCount ?? 0) > 0 ||
    (metrics.unassignedCount ?? 0) > 0 ||
    (metrics.unclaimedRackCount ?? 0) > 0 ||
    (metrics.expressActiveCount ?? 0) > 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 md:p-8 space-y-6 font-sans transition-colors">
      {/* Header Banner */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-teal-950 via-cyan-950 to-slate-950 text-white shadow-xl border border-teal-900/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                Garment Care &amp; Dry Cleaning Command Center
              </span>
              <span className="flex items-center gap-1.5 text-xs text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Operations Live
              </span>
            </div>
            <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight">
              {companyName || "Dry Cleaning & Garment Care"}
            </h1>
            <p className="text-cyan-200 text-sm md:text-base max-w-2xl">
              Garment-level intake, cleaning stages, quality inspection, rack tracking, POS settlement, and doorstep delivery.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/job-cards?new=1`}
              className="px-5 py-3 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold transition flex items-center gap-2 shadow-lg shadow-cyan-500/20"
            >
              <PlusCircleIcon className="w-5 h-5" />
              New Intake
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/service-pos`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium transition backdrop-blur-md border border-white/15 flex items-center gap-2"
            >
              <TagIcon className="w-5 h-5" />
              Laundry POS
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/deliveries`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium transition backdrop-blur-md border border-white/15 flex items-center gap-2"
            >
              <TruckIcon className="w-5 h-5" />
              Deliveries
            </Link>
          </div>
        </div>
      </header>

      {/* Immediate Attention & Operational Alerts Strip */}
      <section
        aria-label="Orders requiring attention"
        className={`rounded-2xl p-4 border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          metrics.delayedAlerts > 0 || (metrics.recleanCount ?? 0) > 0
            ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60"
            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
        }`}
      >
        <div className="flex items-start sm:items-center gap-3">
          <div
            className={`p-2.5 rounded-xl shrink-0 ${
              metrics.delayedAlerts > 0
                ? "bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-400"
                : "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {metrics.delayedAlerts > 0 ? (
              <ExclamationTriangleIcon className="w-5 h-5" />
            ) : (
              <CheckCircleIcon className="w-5 h-5" />
            )}
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {hasAttentionAlerts ? "Orders Requiring Attention Right Now" : "All Garment Tickets On Schedule"}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {metrics.delayedAlerts} overdue · {metrics.expressActiveCount ?? 0} express SLA · {metrics.awaitingQC ?? 0} awaiting QC · {metrics.recleanCount ?? 0} re-clean · {metrics.unclaimedRackCount ?? 0} unclaimed &gt;3d · {metrics.unassignedCount ?? 0} unassigned
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {metrics.delayedAlerts > 0 && (
            <Link
              href={`/admin/${effectiveSlug}/job-cards?overdueOnly=true`}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition"
            >
              View {metrics.delayedAlerts} Overdue
            </Link>
          )}
          {(metrics.awaitingQC ?? 0) > 0 && (
            <Link
              href={`/admin/${effectiveSlug}/job-cards?stage=QUALITY_CONTROL`}
              className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition"
            >
              Inspect {metrics.awaitingQC} QC
            </Link>
          )}
          {(metrics.unassignedCount ?? 0) > 0 && (
            <Link
              href={`/admin/${effectiveSlug}/job-cards?unassignedOnly=true`}
              className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition"
            >
              Assign {metrics.unassignedCount} Unassigned
            </Link>
          )}
          <Link
            href={`/admin/${effectiveSlug}/job-cards`}
            className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold transition"
          >
            All Garment Tickets &rarr;
          </Link>
        </div>
      </section>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:shadow-xl transition-all hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`p-2.5 rounded-xl ${card.accent} group-hover:scale-110 transition`}>
                <card.icon className="w-6 h-6" />
              </div>
              <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-cyan-500 group-hover:translate-x-1 transition" />
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{card.title}</p>
            <p className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">{card.value}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.subtitle}</p>
          </Link>
        ))}
      </section>

      {/* Financial Reconciliation Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Revenue Today</span>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
            KES {Number(metrics.revenueToday || 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">7-Day Revenue</span>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
            KES {Number(metrics.weekRevenue || 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Outstanding Balance</span>
          <p className="text-lg font-extrabold text-amber-600 dark:text-amber-400 mt-1">
            KES {Number(metrics.outstandingPayments || 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Paid vs Unpaid</span>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
            <span className="text-emerald-600 dark:text-emerald-400">{metrics.paidOrdersCount ?? 0}</span>
            {" / "}
            <span className="text-amber-600 dark:text-amber-400">{metrics.unpaidOrdersCount ?? 0}</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 col-span-2 sm:col-span-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Avg Order Value</span>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
            KES {Number(metrics.averageOrderValue || 0).toLocaleString()}
          </p>
        </div>
      </section>

      {/* Quick Action Matrix */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <SparklesIcon className="w-5 h-5 text-cyan-500" />
          Garment Operations Fast Actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {quickActions.map((action) => (
            <Link
              key={action.label}
              href={action.href}
              className={`p-4 rounded-2xl font-semibold text-sm transition flex flex-col items-center justify-center text-center gap-2 shadow-sm ${action.color}`}
            >
              <action.icon className="w-5 h-5" />
              <span>{action.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Operational Pipeline, Recent Tickets & Right Sidebar */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Pipeline + Recent Tickets + Volume Chart */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Active Garment Pipeline Stages</h2>
              <Link
                href={`/admin/${effectiveSlug}/job-cards`}
                className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                Manage All Tickets &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {pipeline.map((p, i) => (
                <Link
                  key={p.step}
                  href={getPipelineHref(effectiveSlug, p.stageKey)}
                  className="group p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-cyan-500 dark:hover:border-cyan-500 flex items-center justify-between transition"
                >
                  <div>
                    <span className="text-[10px] font-extrabold text-cyan-600 dark:text-cyan-400 uppercase tracking-widest block">
                      Stage {i + 1}
                    </span>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition">
                      {p.step}
                    </p>
                  </div>
                  <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 font-extrabold text-lg text-slate-900 dark:text-white shadow-sm border border-slate-200 dark:border-slate-800">
                    {p.count}
                  </span>
                </Link>
              ))}
            </div>

            {/* Recent Garment Intake Tickets */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent Garment Intake Tickets</h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Click any ticket to inspect or update stage</span>
              </div>
              {recentOrders && recentOrders.length > 0 ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentOrders.map((o) => (
                    <div
                      key={o.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <Link
                        href={`/admin/${effectiveSlug}/job-cards?jobId=${encodeURIComponent(o.id)}`}
                        className="flex flex-wrap items-center gap-2 hover:opacity-80 transition"
                      >
                        <span className="font-mono font-extrabold text-cyan-600 dark:text-cyan-400">{o.ticket}</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{o.customer}</span>
                        {o.garmentsCount ? (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
                            {o.garmentsCount} pcs
                          </span>
                        ) : null}
                        {o.rackLocation ? (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 text-[10px] font-medium">
                            {o.rackLocation}
                          </span>
                        ) : null}
                        {o.isOverdue ? (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                            OVERDUE
                          </span>
                        ) : null}
                      </Link>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-slate-500 dark:text-slate-400">{o.received}</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          KES {Number(o.amount || 0).toLocaleString()}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            o.isPaid
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                          }`}
                        >
                          {o.isPaid ? "Paid" : "Balance Due"}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${getStageBadgeStyle(o.status)}`}>
                          {o.status.replace(/_/g, " ")}
                        </span>
                        {!o.isPaid && o.status !== "CANCELLED" && (
                          <Link
                            href={`/admin/${effectiveSlug}/service-pos?jobCardId=${encodeURIComponent(o.id)}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold"
                          >
                            <BanknotesIcon className="w-3 h-3" />
                            Pay
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No dry-cleaning intake tickets yet. Click &quot;New Garment Intake&quot; to log your first customer drop-off.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 7-Day Garment Volume & Revenue Chart */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ChartBarIcon className="w-5 h-5 text-cyan-500" />
                7-Day Garment Intake Trend
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">Orders per day</span>
            </div>
            {volumeTrend.length > 0 ? (
              <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
                {volumeTrend.map((day, idx) => {
                  const pct = Math.max(8, Math.round(((day.orders || 0) / maxTrendOrders) * 100));
                  return (
                    <div key={`${day.name}-${idx}`} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">{day.orders}</span>
                      <div className="w-full max-w-[36px] bg-slate-100 dark:bg-slate-800 rounded-t-lg h-24 flex items-end overflow-hidden">
                        <div
                          className="w-full bg-gradient-to-t from-cyan-600 to-teal-400 rounded-t-lg transition-all"
                          style={{ height: `${day.orders === 0 ? 4 : pct}%` }}
                          title={`${day.name}: ${day.orders} orders (KES ${Number(day.revenue || 0).toLocaleString()})`}
                        />
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{day.name}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">7-day volume trend will appear as orders are logged.</p>
            )}
          </div>
        </div>

        {/* Right Column: Overdue Alerts, Staff Workload, Customer Insights, Dispatch */}
        <div className="space-y-6">
          {/* Overdue Orders List */}
          {overdueOrders.length > 0 && (
            <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                  <ClockIcon className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  Overdue Garment Tickets
                </h3>
                <Link
                  href={`/admin/${effectiveSlug}/job-cards?overdueOnly=true`}
                  className="text-xs font-semibold text-rose-700 dark:text-rose-300 hover:underline"
                >
                  View all
                </Link>
              </div>
              <div className="space-y-2">
                {overdueOrders.map((ord) => (
                  <Link
                    key={ord.id}
                    href={`/admin/${effectiveSlug}/job-cards?jobId=${encodeURIComponent(ord.id)}`}
                    className="block p-3 rounded-xl bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-900/50 hover:border-rose-400 transition text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                      <span className="font-mono text-rose-600 dark:text-rose-400">{ord.ticket}</span>
                      <span>Promised {ord.promisedDate}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 mt-1">
                      <span>{ord.customer}</span>
                      <span>{ord.stage.replace(/_/g, " ")}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Dispatch & Delivery Banner */}
          <div className="bg-gradient-to-br from-cyan-600 to-teal-800 rounded-3xl p-6 text-white shadow-lg space-y-4">
            <h3 className="font-extrabold text-xl">Doorstep Laundry Dispatch</h3>
            <p className="text-xs text-cyan-100 leading-relaxed">
              Track courier routes, delivery bags, and completed collections directly from the deliveries manager.
            </p>
            <Link
              href={`/admin/${effectiveSlug}/deliveries`}
              className="inline-block px-5 py-2.5 bg-white text-slate-950 font-bold rounded-xl text-xs hover:bg-cyan-50 transition shadow-md"
            >
              Open Dispatch Manager &rarr;
            </Link>
          </div>

          {/* Staff Workload */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <UserGroupIcon className="w-4 h-4 text-cyan-500" />
                Staff Workload
              </h3>
              <Link href={`/admin/${effectiveSlug}/staff-members`} className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline">
                Staff
              </Link>
            </div>
            {staffWorkload.length > 0 ? (
              <div className="space-y-2">
                {staffWorkload.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{st.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{st.role}</p>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-cyan-600 dark:text-cyan-400">{st.activeCount} active</span>
                      <p className="text-[10px] text-emerald-600 dark:text-emerald-400">{st.completedToday} done today</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">Assign staff on garment tickets to track operator workload.</p>
            )}
          </div>

          {/* Customer Insights */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Customer Insights</h3>
              <Link href={`/admin/${effectiveSlug}/consumers`} className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline">
                Clients
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-lg font-extrabold text-slate-900 dark:text-white">{customerInsights.uniqueCustomers}</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Total</p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">{customerInsights.repeatCustomers}</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Repeat</p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-lg font-extrabold text-cyan-600 dark:text-cyan-400">{customerInsights.newCustomersThisMonth}</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">New (Mo)</p>
              </div>
            </div>
          </div>

          {/* Recent Activity Feed */}
          {recentActivity.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent Activity</h3>
              <div className="space-y-2.5">
                {recentActivity.map((act) => (
                  <Link
                    key={act.id}
                    href={`/admin/${effectiveSlug}/job-cards?jobId=${encodeURIComponent(act.id)}`}
                    className="flex items-center justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50 p-1.5 rounded-lg transition"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        <span className="font-mono text-cyan-600 dark:text-cyan-400 mr-1.5">{act.ticket}</span>
                        {act.customer}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">{act.time}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${getStageBadgeStyle(act.stage)}`}>
                      {act.stage.replace(/_/g, " ")}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* B2B, Hotel & Recurring Accounts */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">B2B, Hotel &amp; Recurring Accounts</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage corporate/hotel credit accounts, prepaid garment bundles, and recurring weekly pickups.
            </p>
            <div className="grid grid-cols-1 gap-2 text-xs">
              <Link
                href={`/admin/${effectiveSlug}/credit-accounts`}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-800 dark:text-slate-200 transition"
              >
                <span>Customer Credit Accounts</span>
                <ArrowRightIcon className="w-3.5 h-3.5 text-cyan-500" />
              </Link>
              <Link
                href={`/admin/${effectiveSlug}/packages`}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-800 dark:text-slate-200 transition"
              >
                <span>Laundry Packages &amp; Bundles</span>
                <ArrowRightIcon className="w-3.5 h-3.5 text-cyan-500" />
              </Link>
              <Link
                href={`/admin/${effectiveSlug}/appointments`}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-800 dark:text-slate-200 transition"
              >
                <span>Scheduled &amp; Recurring Pickups</span>
                <ArrowRightIcon className="w-3.5 h-3.5 text-cyan-500" />
              </Link>
            </div>
          </div>

          {/* Quality Guarantee Standards */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 text-xs space-y-3">
            <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <ShieldCheckIcon className="w-4 h-4 text-emerald-500" />
              Quality Control Standards
            </h4>
            <ul className="space-y-2 text-slate-600 dark:text-slate-400">
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                Button protection &amp; cuff/collar stain check
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                Fabric-safe solvent &amp; temperature tagging
              </li>
              <li className="flex items-center gap-2">
                <CheckCircleIcon className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                Antistatic dust-proof hanger rack packaging
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
