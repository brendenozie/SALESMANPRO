'use client';

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import {
  TruckIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ArrowPathIcon,
  BanknotesIcon,
  UserGroupIcon,
  WrenchScrewdriverIcon,
  MapPinIcon,
  QueueListIcon,
  BoltIcon,
  ArrowTopRightOnSquareIcon,
  ArrowDownTrayIcon,
} from '@heroicons/react/24/outline';
import type { LogisticsDashboardPayload } from '@/lib/logistics/dashboardService';
import QuickActionDrawer, { type QuickActionTarget } from '@/components/admin/deliveries/QuickActionDrawer';

const ApexCharts = dynamic(() => import('react-apexcharts'), { ssr: false });

interface Props extends Partial<LogisticsDashboardPayload> {
  slug?: string;
  companyId?: string;
  companyName?: string;
  isLastMileDelivery?: boolean;
  loadError?: string;
}

const REASON_BADGE: Record<string, { label: string; cls: string }> = {
  failed: {
    label: 'Failed',
    cls: 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300',
  },
  attention: {
    label: 'On Hold / Disputed',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  },
  overdue_dispatch: {
    label: 'Overdue Dispatch',
    cls: 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300',
  },
  stale_transit: {
    label: 'Stale In-Transit',
    cls: 'bg-purple-100 text-purple-800 dark:bg-purple-500/15 dark:text-purple-300',
  },
};

function fmtMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'KES',
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency || 'KES'} ${Math.round(amount).toLocaleString()}`;
  }
}

function fmtRelative(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60_000);
  if (Math.abs(mins) < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (Math.abs(hrs) < 48) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

function KpiCard({
  title,
  value,
  sub,
  icon: Icon,
  tone = 'default',
  href,
}: {
  title: string;
  value: string | number;
  sub: string;
  icon: React.ElementType;
  tone?: 'default' | 'warn' | 'danger' | 'ok' | 'info';
  href?: string;
}) {
  const toneRing =
    tone === 'danger'
      ? 'border-rose-200 dark:border-rose-500/30'
      : tone === 'warn'
        ? 'border-amber-200 dark:border-amber-500/30'
        : tone === 'ok'
          ? 'border-emerald-200 dark:border-emerald-500/30'
          : tone === 'info'
            ? 'border-sky-200 dark:border-sky-500/30'
            : 'border-slate-200 dark:border-slate-800';

  const toneText =
    tone === 'danger'
      ? 'text-rose-600 dark:text-rose-400'
      : tone === 'warn'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'ok'
          ? 'text-emerald-600 dark:text-emerald-400'
          : tone === 'info'
            ? 'text-sky-600 dark:text-sky-400'
            : 'text-slate-900 dark:text-white';

  const body = (
    <div
      className={`rounded-2xl border bg-white p-4 shadow-sm transition-colors hover:border-sky-400 dark:bg-slate-900 dark:hover:border-sky-500 ${toneRing}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {title}
        </p>
        <Icon className={`h-5 w-5 shrink-0 ${toneText}`} />
      </div>
      <p className={`mt-2 text-2xl font-extrabold tabular-nums ${toneText}`}>{value}</p>
      <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{sub}</p>
    </div>
  );

  return href ? <Link href={href}>{body}</Link> : body;
}

export default function LogisticsDashboard(props: Props) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const effectiveSlug = props.slug || 'logistics';
  const companyName = props.companyName;
  const isLastMile = props.isLastMileDelivery ?? props.mode === 'delivery';

  const [payload, setPayload] = useState<Partial<LogisticsDashboardPayload>>({
    generatedAt: props.generatedAt,
    timeZone: props.timeZone,
    currency: props.currency || 'KES',
    mode: props.mode,
    unavailable: props.unavailable || [],
    operations: props.operations ?? null,
    performance30d: props.performance30d ?? null,
    exceptions: props.exceptions || [],
    dispatchQueue: props.dispatchQueue || [],
    fleet: props.fleet ?? null,
    marketplace: props.marketplace ?? null,
    finance30d: props.finance30d ?? null,
    trend14d: props.trend14d ?? null,
    routes: props.routes ?? null,
    zones: props.zones ?? null,
    activity: props.activity || [],
  });
  const [refreshing, setRefreshing] = useState(false);
  const [autoSync, setAutoSync] = useState(true);
  const [drawerTarget, setDrawerTarget] = useState<QuickActionTarget | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(props.loadError || null);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setFetchError(null);
    try {
      const res = await fetch(`/api/admin/dashboard/logistics/${encodeURIComponent(effectiveSlug)}`, {
        cache: 'no-store',
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error(`Refresh failed (${res.status})`);
      }
      const json = await res.json();
      if (!json?.success || !json?.data) {
        throw new Error(json?.message || 'Unable to refresh logistics metrics');
      }
      setPayload(json.data);
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to refresh dashboard data');
    } finally {
      setRefreshing(false);
    }
  }, [effectiveSlug]);

  // Live Auto-Sync every 30s when enabled and tab is visible
  useEffect(() => {
    if (!autoSync) return;
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        handleRefresh();
      }
    }, 30_000);
    return () => clearInterval(id);
  }, [autoSync, handleRefresh]);

  const handleExportSummaryCsv = useCallback(() => {
    const rows: string[][] = [
      ['Section', 'Metric', 'Value'],
      ['Operations', 'Awaiting Dispatch', String(payload.operations?.awaitingAssignment ?? '')],
      ['Operations', 'Awaiting Pickup', String(payload.operations?.awaitingPickup ?? '')],
      ['Operations', 'In Transit', String(payload.operations?.inTransit ?? '')],
      ['Operations', 'Delivered Today', String(payload.operations?.deliveredToday ?? '')],
      ['Operations', 'Failed Open', String(payload.operations?.failedOpen ?? '')],
      ['Operations', 'Overdue Dispatch', String(payload.operations?.overdueDispatch ?? '')],
      ['Performance 30d', 'Success Rate (%)', String(payload.performance30d?.successRate ?? '')],
      ['Finance 30d', 'Order Fees Collected', String(payload.finance30d?.orderFeesCollected ?? '')],
      ['Finance 30d', 'Order Fees Outstanding', String(payload.finance30d?.orderFeesOutstanding ?? '')],
      ['Finance 30d', 'Marketplace Rider Fees', String(payload.finance30d?.marketplaceRiderFees ?? '')],
      ['Finance 30d', 'Fuel Cost', String(payload.finance30d?.fuelCost ?? '')],
      ['Finance 30d', 'Maintenance Cost', String(payload.finance30d?.maintenanceCost ?? '')],
      ['Finance 30d', 'Net After Direct Costs', String(payload.finance30d?.netAfterDirectCosts ?? '')],
    ];
    const csv = 'data:text/csv;charset=utf-8,' + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `logistics-control-centre-${effectiveSlug}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, [payload, effectiveSlug]);

  const currency = payload.currency || 'KES';
  const ops = payload.operations;
  const perf = payload.performance30d;
  const fleet = payload.fleet;
  const fin = payload.finance30d;
  const exceptions = payload.exceptions || [];
  const queue = payload.dispatchQueue || [];
  const unavailable = new Set(payload.unavailable || []);

  const totalExceptions = ops
    ? ops.failedOpen + ops.needsAttention + ops.overdueDispatch + ops.staleInTransit
    : 0;

  const chartSeries = useMemo(() => {
    const days = payload.trend14d || [];
    return [
      { name: 'Booked', data: days.map((d) => d.booked) },
      { name: 'Delivered', data: days.map((d) => d.delivered) },
      { name: 'Failed', data: days.map((d) => d.failed) },
    ];
  }, [payload.trend14d]);

  const chartOptions: any = useMemo(
    () => ({
      chart: {
        type: 'bar',
        toolbar: { show: false },
        background: 'transparent',
        foreColor: isDark ? '#94a3b8' : '#475569',
      },
      theme: { mode: isDark ? 'dark' : 'light' },
      colors: ['#0284c7', '#10b981', '#f43f5e'],
      plotOptions: { bar: { borderRadius: 4, columnWidth: '60%' } },
      dataLabels: { enabled: false },
      stroke: { show: true, width: 2, colors: ['transparent'] },
      xaxis: {
        categories: (payload.trend14d || []).map((d) => d.date.slice(5)),
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: { labels: { formatter: (v: number) => `${Math.round(v)}` } },
      grid: { borderColor: isDark ? '#1e293b' : '#e2e8f0', strokeDashArray: 4 },
      legend: { position: 'top', horizontalAlign: 'right' },
      tooltip: { theme: isDark ? 'dark' : 'light' },
    }),
    [isDark, payload.trend14d]
  );

  const quickLinks = [
    { label: 'All Deliveries', href: `/admin/${effectiveSlug}/deliveries` },
    { label: 'Dispatch Center', href: `/admin/${effectiveSlug}/deliveries-dispatch` },
    { label: 'Shipments', href: `/admin/${effectiveSlug}/logistics-shipments` },
    { label: 'Live Tracking', href: `/admin/${effectiveSlug}/logistics-tracking` },
    { label: 'Drivers & Workload', href: `/admin/${effectiveSlug}/logistics-drivers` },
    { label: 'Fleet Vehicles', href: `/admin/${effectiveSlug}/store-transport-vehicles` },
    { label: 'Routes & Zones', href: `/admin/${effectiveSlug}/store-transport-routes` },
    { label: 'Billing & Payouts', href: `/admin/${effectiveSlug}/logistics-billing` },
    { label: 'Transport Reports', href: `/admin/${effectiveSlug}/logistics-reports` },
  ];

  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
            {isLastMile ? 'Express Courier & Last-Mile Operations' : 'Logistics & Fleet Control Centre'}
          </span>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-slate-900 dark:text-white lg:text-3xl">
            {companyName || (isLastMile ? 'Delivery Control Centre' : 'Logistics Control Centre')}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {payload.timeZone ? `Timezone: ${payload.timeZone}` : 'Live operational view'}
            {payload.generatedAt ? ` • Updated ${fmtRelative(payload.generatedAt)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoSync((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-sm transition-colors ${
              autoSync
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
            }`}
            title="Automatically refresh every 30 seconds while tab is visible"
          >
            <span className={`h-2 w-2 rounded-full ${autoSync ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
            {autoSync ? 'Live Sync (30s)' : 'Auto-Sync Off'}
          </button>
          <button
            type="button"
            onClick={handleExportSummaryCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowDownTrayIcon className="h-4 w-4" /> Export CSV
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-100 disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowPathIcon className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <Link
            href={`/admin/${effectiveSlug}/deliveries-dispatch`}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-700"
          >
            <BoltIcon className="h-4 w-4" /> Open Dispatch Queue
          </Link>
        </div>
      </div>

      {/* Error / Partial-Data Notice */}
      {(fetchError || unavailable.size > 0) && (
        <div className="mb-6 flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2">
            <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">
                {fetchError || `Some dashboard sections could not be loaded: ${Array.from(unavailable).join(', ')}`}
              </p>
              <p className="text-xs opacity-80">
                Missing sections are shown as unavailable rather than zero to avoid misleading figures.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="self-start rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 sm:self-auto"
          >
            Retry
          </button>
        </div>
      )}

      {/* 1. Operational Summary */}
      <section aria-label="Operational summary" className="mb-8">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <KpiCard
            title="Awaiting Dispatch"
            value={ops ? ops.awaitingAssignment : '—'}
            sub={ops ? `${ops.scheduledToday} scheduled today` : 'Unavailable'}
            icon={QueueListIcon}
            tone={ops && ops.awaitingAssignment > 0 ? 'warn' : 'default'}
            href={`/admin/${effectiveSlug}/deliveries-dispatch`}
          />
          <KpiCard
            title="Awaiting Pickup"
            value={ops ? ops.awaitingPickup : '—'}
            sub="Assigned, not yet collected"
            icon={ClockIcon}
            tone="info"
            href={`/admin/${effectiveSlug}/deliveries`}
          />
          <KpiCard
            title="In Transit"
            value={ops ? ops.inTransit : '—'}
            sub={ops ? `${ops.staleInTransit} stale (>24h)` : 'Unavailable'}
            icon={TruckIcon}
            tone={ops && ops.staleInTransit > 0 ? 'warn' : 'info'}
            href={`/admin/${effectiveSlug}/logistics-tracking`}
          />
          <KpiCard
            title="Delivered Today"
            value={ops ? ops.deliveredToday : '—'}
            sub={ops ? `${ops.totalAllTime.toLocaleString()} all-time` : 'Unavailable'}
            icon={CheckCircleIcon}
            tone="ok"
            href={`/admin/${effectiveSlug}/deliveries`}
          />
          <KpiCard
            title="Exceptions"
            value={ops ? totalExceptions : '—'}
            sub={ops ? `${ops.failedOpen} failed • ${ops.overdueDispatch} overdue` : 'Unavailable'}
            icon={ExclamationTriangleIcon}
            tone={totalExceptions > 0 ? 'danger' : 'ok'}
            href={`/admin/${effectiveSlug}/deliveries`}
          />
          <KpiCard
            title="30d Success Rate"
            value={perf && perf.successRate !== null ? `${perf.successRate}%` : '—'}
            sub={
              perf
                ? `${perf.delivered} delivered / ${perf.delivered + perf.failed} decided`
                : 'Unavailable'
            }
            icon={CheckCircleIcon}
            tone={
              perf && perf.successRate !== null && perf.successRate < 90
                ? 'warn'
                : 'ok'
            }
          />
        </div>
      </section>

      {/* 2. Exceptions & Dispatch Queue */}
      <section className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Operational Exceptions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <ExclamationTriangleIcon className="h-5 w-5 text-rose-500" />
                Operational Exceptions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Failed attempts, holds, overdue dispatches (&gt;60m), and stale transit (&gt;24h)
              </p>
            </div>
            <Link
              href={`/admin/${effectiveSlug}/deliveries`}
              className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              Manage all →
            </Link>
          </div>

          {unavailable.has('exceptions') ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              Exceptions feed is currently unavailable.
            </p>
          ) : exceptions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-emerald-200 bg-emerald-50/50 p-6 text-center text-xs text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/5 dark:text-emerald-300">
              No active delivery exceptions or overdue dispatches.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {exceptions.map((ex) => {
                const badge = REASON_BADGE[ex.reason] || REASON_BADGE.attention;
                return (
                  <div key={`${ex.reason}-${ex.id}`} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {ex.trackingNumber}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {ex.customerName || 'Customer'} • {ex.riderName ? `Driver: ${ex.riderName}` : 'Unassigned'} • {fmtRelative(ex.since)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setDrawerTarget({
                            id: ex.id,
                            trackingNumber: ex.trackingNumber,
                            customerName: ex.customerName,
                            status: ex.status,
                            riderName: ex.riderName,
                            mode: 'resolve',
                            reason: ex.reason,
                          })
                        }
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        Resolve
                      </button>
                      <Link
                        href={`/admin/${effectiveSlug}/deliveries?search=${encodeURIComponent(ex.trackingNumber)}`}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Details
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Unassigned Dispatch Queue */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <QueueListIcon className="h-5 w-5 text-amber-500" />
                Unassigned Dispatch Queue
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Deliveries awaiting driver or rider allocation
              </p>
            </div>
            <Link
              href={`/admin/${effectiveSlug}/deliveries-dispatch`}
              className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              Assign drivers →
            </Link>
          </div>

          {unavailable.has('queue') ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              Dispatch queue is currently unavailable.
            </p>
          ) : queue.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Dispatch queue is clear — no unassigned deliveries pending.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {queue.map((q) => (
                <div key={q.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {q.trackingNumber}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {q.status}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {q.customerName || 'Customer'} → {q.deliveryAddress || 'Address not set'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 text-right">
                    <div>
                      <p className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                        {q.deliveryFee !== null ? fmtMoney(q.deliveryFee, currency) : '—'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {q.scheduledFor ? new Date(q.scheduledFor).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : fmtRelative(q.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDrawerTarget({
                          id: q.id,
                          trackingNumber: q.trackingNumber,
                          customerName: q.customerName,
                          deliveryAddress: q.deliveryAddress,
                          status: q.status,
                          mode: 'assign',
                        })
                      }
                      className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      Assign
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. Fleet & Driver Operations + Financial Overview */}
      <section className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Fleet & Drivers */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <UserGroupIcon className="h-5 w-5 text-sky-500" />
                Fleet &amp; Driver Operations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Driver availability is derived from open assignments (not live GPS presence)
              </p>
            </div>
            <Link
              href={`/admin/${effectiveSlug}/logistics-drivers`}
              className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              All drivers →
            </Link>
          </div>

          {!fleet ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              Fleet &amp; driver data unavailable.
            </p>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Drivers Available</p>
                  <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">{fleet.driversAvailable}</p>
                  <p className="text-[11px] text-slate-400">{fleet.driversBusy} on delivery</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Vehicles Active</p>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{fleet.vehiclesActive}</p>
                  <p className="text-[11px] text-slate-400">{fleet.vehiclesMaintenance} in maintenance</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Maint. Overdue</p>
                  <p className={`mt-1 text-xl font-bold ${fleet.maintenanceOverdue > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                    {fleet.maintenanceOverdue}
                  </p>
                  <p className="text-[11px] text-slate-400">{fleet.vehiclesInactive} inactive/retired</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Licences ≤30d</p>
                  <p className={`mt-1 text-xl font-bold ${fleet.licencesExpiring30d > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'}`}>
                    {fleet.licencesExpiring30d}
                  </p>
                  <p className="text-[11px] text-slate-400">{fleet.driversSuspendedOrInactive} inactive drivers</p>
                </div>
              </div>

              {fleet.topDrivers.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead className="border-b border-slate-200 text-left uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">Driver (30d)</th>
                        <th className="px-3 py-2 text-right">Delivered</th>
                        <th className="px-3 py-2 text-right">Failed</th>
                        <th className="px-3 py-2 text-right">Open</th>
                        <th className="py-2 pl-3 text-right">Success</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {fleet.topDrivers.map((d) => (
                        <tr key={d.id}>
                          <td className="py-2 pr-3 font-semibold text-slate-800 dark:text-slate-100">{d.name}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{d.delivered}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-rose-600 dark:text-rose-400">{d.failed}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{d.open}</td>
                          <td className="py-2 pl-3 text-right font-semibold tabular-nums">
                            {d.successRate === null ? '—' : `${d.successRate}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">No driver delivery activity recorded in the last 30 days.</p>
              )}
            </>
          )}
        </div>

        {/* Financial Overview (30-Day) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <BanknotesIcon className="h-5 w-5 text-emerald-500" />
                Financial Summary (30 Days)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Collected vs billed delivery fees &amp; direct operating costs
              </p>
            </div>
            <Link
              href={`/admin/${effectiveSlug}/logistics-billing`}
              className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              Billing →
            </Link>
          </div>

          {!fin ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              Financial figures unavailable.
            </p>
          ) : (
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between rounded-xl bg-emerald-50/70 px-3 py-2.5 dark:bg-emerald-500/10">
                <dt className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  Order Delivery Fees Collected
                </dt>
                <dd className="font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {fmtMoney(fin.orderFeesCollected, currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <dt className="text-xs text-slate-500 dark:text-slate-400">Order Fees Billed (excl. cancelled)</dt>
                <dd className="text-xs font-semibold tabular-nums">{fmtMoney(fin.orderFeesBilled, currency)}</dd>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <dt className="text-xs text-slate-500 dark:text-slate-400">Outstanding Order Delivery Fees</dt>
                <dd className="text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {fmtMoney(fin.orderFeesOutstanding, currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <dt className="text-xs text-slate-500 dark:text-slate-400">Fees on Delivered Jobs (30d)</dt>
                <dd className="text-xs font-semibold tabular-nums">{fmtMoney(fin.deliveryFeesEarned, currency)}</dd>
              </div>
              <div className="my-2 border-t border-slate-100 dark:border-slate-800" />
              <div className="flex items-center justify-between px-3 py-1">
                <dt className="text-xs text-slate-500 dark:text-slate-400">Marketplace Rider Payouts</dt>
                <dd className="text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  −{fmtMoney(fin.marketplaceRiderFees, currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <dt className="text-xs text-slate-500 dark:text-slate-400">Fuel Logs (30d)</dt>
                <dd className="text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  −{fmtMoney(fin.fuelCost, currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-1">
                <dt className="text-xs text-slate-500 dark:text-slate-400">Completed Maintenance (30d)</dt>
                <dd className="text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  −{fmtMoney(fin.maintenanceCost, currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 dark:border-slate-800">
                <dt className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Net After Direct Costs
                </dt>
                <dd className={`text-sm font-extrabold tabular-nums ${fin.netAfterDirectCosts >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600 dark:text-rose-400'}`}>
                  {fmtMoney(fin.netAfterDirectCosts, currency)}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      {/* 4. 14-Day Trend + Route Performance + Recent Activity */}
      <section className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">14-Day Delivery Volume &amp; Outcomes</h2>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Daily deliveries booked vs completed vs failed (in {payload.timeZone || 'business timezone'})
          </p>
          {payload.trend14d ? (
            <ApexCharts options={chartOptions} series={chartSeries} type="bar" height={280} />
          ) : (
            <p className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              Trend data unavailable.
            </p>
          )}
        </div>

        <div className="space-y-6 lg:col-span-5">
          {/* Routes */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <MapPinIcon className="h-5 w-5 text-sky-500" /> Route Performance (30d)
              </h2>
              <Link
                href={`/admin/${effectiveSlug}/store-transport-routes`}
                className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
              >
                Routes →
              </Link>
            </div>
            {!payload.routes ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">Route metrics unavailable.</p>
            ) : payload.routes.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No route-assigned deliveries in the last 30 days.
              </p>
            ) : (
              <div className="space-y-2.5">
                {payload.routes.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{r.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {r.total} jobs • {r.open} open
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {r.successRate === null ? '—' : `${r.successRate}%`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Zone Demand & Bottlenecks (30d) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <MapPinIcon className="h-5 w-5 text-amber-500" /> Zone Demand &amp; Bottlenecks (30d)
            </h2>
            {!payload.zones || payload.zones.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No destination zone data recorded in the last 30 days.
              </p>
            ) : (
              <div className="space-y-2">
                {payload.zones.map((z) => (
                  <div
                    key={z.zone}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{z.zone}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {z.total} total • {z.open} open • {z.failed} failed
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {z.successRate === null ? '—' : `${z.successRate}%`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Tracking Activity */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <WrenchScrewdriverIcon className="h-5 w-5 text-slate-400" /> Recent Tracking Events
              </h2>
              <Link
                href={`/admin/${effectiveSlug}/logistics-tracking`}
                className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
              >
                Live tracking →
              </Link>
            </div>
            {(payload.activity || []).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No tracking events recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {(payload.activity || []).slice(0, 6).map((a) => (
                  <div key={a.id} className="flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">{a.trackingNumber}</span>{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        • {a.status || 'UPDATE'}
                      </span>
                      {a.note && (
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{a.note}</p>
                      )}
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">{fmtRelative(a.at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 5. Quick Operational Modules */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Delivery &amp; Logistics Modules
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {quickLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-500 hover:bg-sky-50/50 hover:text-sky-700 dark:border-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-sky-500/10 dark:hover:text-sky-300"
            >
              <span>{item.label}</span>
              <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5 opacity-60" />
            </Link>
          ))}
        </div>
      </section>

      <QuickActionDrawer
        target={drawerTarget}
        onClose={() => setDrawerTarget(null)}
        onCompleted={handleRefresh}
      />
    </div>
  );
}
