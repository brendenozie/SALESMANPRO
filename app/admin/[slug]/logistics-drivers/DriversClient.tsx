'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  UsersIcon,
  MagnifyingGlassIcon,
  TruckIcon,
  IdentificationIcon,
  CheckBadgeIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  PencilSquareIcon,
  ArrowDownTrayIcon,
} from '@heroicons/react/24/outline';
import type { Driver } from './page';

type StatusFilter = 'ALL' | 'AVAILABLE' | 'ON_DELIVERY' | 'SUSPENDED' | 'INACTIVE';

const DAY_MS = 86_400_000;

function workloadState(d: Driver): Exclude<StatusFilter, 'ALL'> {
  if (d.status === 'SUSPENDED') return 'SUSPENDED';
  if (d.status !== 'ACTIVE') return 'INACTIVE';
  return d.activeDeliveries > 0 ? 'ON_DELIVERY' : 'AVAILABLE';
}

const STATE_STYLES: Record<Exclude<StatusFilter, 'ALL'>, string> = {
  AVAILABLE: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  ON_DELIVERY: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
  SUSPENDED: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
  INACTIVE: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
};

const STATE_LABEL: Record<Exclude<StatusFilter, 'ALL'>, string> = {
  AVAILABLE: 'Available (no active job)',
  ON_DELIVERY: 'On delivery',
  SUSPENDED: 'Suspended',
  INACTIVE: 'Inactive',
};

function Stat({ label, value, hint, icon: Icon }: { label: string; value: React.ReactNode; hint?: string; icon: any }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
        <Icon className="h-5 w-5 text-slate-400 dark:text-slate-500" />
      </div>
      <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
}

export default function DriversClient({
  slug,
  drivers,
  loadError,
}: {
  slug: string;
  drivers: Driver[];
  loadError: string | null;
}) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return drivers.filter((d) => {
      const matchesSearch =
        !q ||
        d.name.toLowerCase().includes(q) ||
        (d.email || '').toLowerCase().includes(q) ||
        d.licenseNo.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || workloadState(d) === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [drivers, searchTerm, statusFilter]);

  const summary = useMemo(() => {
    const active = drivers.filter((d) => d.status === 'ACTIVE');
    const onDelivery = active.filter((d) => d.activeDeliveries > 0).length;
    const done = drivers.reduce((s, d) => s + d.completedDeliveries, 0);
    const failed = drivers.reduce((s, d) => s + d.failedDeliveries, 0);
    const expiring = drivers.filter(
      (d) => d.licenseExpiry && new Date(d.licenseExpiry).getTime() - Date.now() < 30 * DAY_MS
    ).length;
    return {
      total: drivers.length,
      available: active.length - onDelivery,
      onDelivery,
      successRate: done + failed > 0 ? `${Math.round((done / (done + failed)) * 100)}%` : '—',
      expiring,
    };
  }, [drivers]);

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Drivers &amp; Workload</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Availability is derived from assigned deliveries — the system does not track live GPS presence for fleet drivers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const rows = [
                ['Driver', 'Email', 'Phone', 'Licence', 'State', 'Active', 'Delivered', 'Failed', 'Success Rate (%)'],
                ...filtered.map((d) => [
                  d.name,
                  d.email || '',
                  d.phone || '',
                  d.licenseNo,
                  STATE_LABEL[workloadState(d)],
                  String(d.activeDeliveries),
                  String(d.completedDeliveries),
                  String(d.failedDeliveries),
                  d.successRate === null ? '' : String(d.successRate),
                ]),
              ];
              const csv =
                'data:text/csv;charset=utf-8,' +
                rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
              const a = document.createElement('a');
              a.href = encodeURI(csv);
              a.download = `logistics-drivers-${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowDownTrayIcon className="h-4 w-4" /> Export CSV
          </button>
          <Link
            href={`/admin/${slug}/store-transport-drivers`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700"
          >
            <PencilSquareIcon className="h-4 w-4" /> Register / edit drivers
          </Link>
        </div>
      </div>

      {loadError && (
        <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <span className="flex items-center gap-2"><ExclamationTriangleIcon className="h-5 w-5" /> {loadError}</span>
          <button onClick={() => router.refresh()} className="inline-flex items-center gap-1 font-semibold underline">
            <ArrowPathIcon className="h-4 w-4" /> Retry
          </button>
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Registered" value={summary.total} icon={UsersIcon} />
        <Stat label="Available" value={summary.available} hint="Active, no open job" icon={CheckBadgeIcon} />
        <Stat label="On delivery" value={summary.onDelivery} icon={TruckIcon} />
        <Stat label="Success rate" value={summary.successRate} hint="Delivered ÷ (delivered + failed)" icon={CheckBadgeIcon} />
        <Stat label="Licences ≤30 days" value={summary.expiring} hint="Expired or expiring" icon={IdentificationIcon} />
      </div>

      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 md:flex-row">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search name, email or licence…"
            className="w-full rounded-xl border-0 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-sky-500 dark:bg-slate-800 dark:text-slate-100"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="rounded-xl border-0 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value="ALL">All statuses</option>
          <option value="AVAILABLE">Available</option>
          <option value="ON_DELIVERY">On delivery</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          {drivers.length === 0
            ? 'No drivers registered yet. Use “Register / edit drivers” to add your first driver.'
            : 'No drivers match the current filters.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3 text-right">Active</th>
                <th className="px-4 py-3 text-right">Delivered</th>
                <th className="px-4 py-3 text-right">Failed</th>
                <th className="px-4 py-3 text-right">Success</th>
                <th className="hidden px-4 py-3 md:table-cell">Licence</th>
                <th className="hidden px-4 py-3 lg:table-cell">Last job</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((d) => {
                const state = workloadState(d);
                const expiry = d.licenseExpiry ? new Date(d.licenseExpiry) : null;
                const expiringSoon = expiry && expiry.getTime() - Date.now() < 30 * DAY_MS;
                return (
                  <tr key={d.id} className="text-slate-700 dark:text-slate-200">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{d.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{d.email || d.phone || '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATE_STYLES[state]}`}>
                        {STATE_LABEL[state]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{d.activeDeliveries}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{d.completedDeliveries}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{d.failedDeliveries}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{d.successRate === null ? '—' : `${d.successRate}%`}</td>
                    <td className="hidden px-4 py-3 md:table-cell">
                      <span className="font-mono text-xs">{d.licenseNo}</span>
                      {expiry && (
                        <span className={`ml-2 text-xs ${expiringSoon ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>
                          exp. {expiry.toLocaleDateString()}
                        </span>
                      )}
                    </td>
                    <td className="hidden px-4 py-3 text-xs text-slate-500 dark:text-slate-400 lg:table-cell">
                      {d.lastDeliveryAt ? new Date(d.lastDeliveryAt).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
