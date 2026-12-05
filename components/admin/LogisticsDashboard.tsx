'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import {
  ArrowPathIcon,
  BanknotesIcon,
  CheckCircleIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  MapIcon,
  TruckIcon,
} from '@heroicons/react/24/outline';

type LogisticsOperations = {
  pendingDispatch: number;
  inTransit: number;
  overdue: number;
  failed: number;
  activeDrivers: number;
  activeVehicles: number;
  collectedDeliveryFees: number;
  currency: string;
  driverAvailabilityTracked: boolean;
  exceptionQueue: {
    id: string;
    trackingNumber: string;
    status: string;
    reason: string;
    scheduledFor: Date | null;
    customerName: string | null;
    deliveryAddress: string | null;
    driverName: string | null;
  }[];
};

type LogisticsDashboardProps = {
  operations?: LogisticsOperations;
  isLastMileDelivery?: boolean;
  slug?: string;
  companyName?: string;
};

const metricCards = [
  {
    key: 'pendingDispatch',
    label: 'Needs dispatch',
    description: 'Awaiting driver assignment',
    icon: ClockIcon,
    color: 'text-amber-600 dark:text-amber-400',
  },
  {
    key: 'inTransit',
    label: 'In transit',
    description: 'Currently on active delivery',
    icon: TruckIcon,
    color: 'text-blue-600 dark:text-blue-400',
  },
  {
    key: 'overdue',
    label: 'Past scheduled time',
    description: 'Open deliveries past schedule',
    icon: ExclamationTriangleIcon,
    color: 'text-orange-600 dark:text-orange-400',
  },
  {
    key: 'failed',
    label: 'Failed',
    description: 'Failed pickup or delivery',
    icon: ExclamationTriangleIcon,
    color: 'text-rose-600 dark:text-rose-400',
  },
] as const;

export default function LogisticsDashboard({
  operations,
  isLastMileDelivery = false,
  slug = 'logistics',
  companyName,
}: LogisticsDashboardProps) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();

  if (!operations) {
    return (
      <div
        role="alert"
        className="m-6 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
      >
        Delivery operations data is unavailable.{' '}
        <button
          type="button"
          onClick={() => startRefresh(() => router.refresh())}
          disabled={isRefreshing}
          className="font-bold underline disabled:opacity-60"
        >
          {isRefreshing ? 'Refreshing...' : 'Try again'}
        </button>
      </div>
    );
  }

  const formatMoney = (amount: number) =>
    `${operations.currency} ${Number(amount).toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })}`;

  const actionLinks = [
    {
      label: 'Dispatch queue',
      href: `/admin/${slug}/deliveries-dispatch`,
    },
    {
      label: 'Track deliveries',
      href: `/admin/${slug}/logistics-tracking`,
    },
    {
      label: 'Drivers',
      href: `/admin/${slug}/logistics-drivers`,
    },
    {
      label: 'Fleet vehicles',
      href: `/admin/${slug}/logistics-vehicles`,
    },
    {
      label: 'Delivery billing',
      href: `/admin/${slug}/logistics-billing`,
    },
  ];

  return (
    <main className="min-h-screen bg-slate-50 p-4 font-sans text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:p-6 lg:p-8">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
            <MapIcon className="h-4 w-4" />
            Delivery operations control centre
          </p>
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
            {companyName || (isLastMileDelivery ? 'Delivery operations' : 'Logistics operations')}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Prioritize work waiting for dispatch, deliveries in progress, and
            exceptions.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => startRefresh(() => router.refresh())}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-wait disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowPathIcon className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Refreshing...' : 'Refresh operations'}
          </button>
          <Link
            href={`/admin/${slug}/deliveries-dispatch`}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-slate-950"
          >
            Open dispatch queue
          </Link>
        </div>
      </header>

      <section
        aria-label="Delivery status overview"
        className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {metricCards.map(({ key, label, description, icon: Icon, color }) => (
          <article
            key={key}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-600 dark:text-slate-300">
                  {label}
                </h2>
                <p className={`mt-2 text-3xl font-black ${color}`}>
                  {operations[key].toLocaleString()}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {description}
                </p>
              </div>
              <Icon className={`h-6 w-6 shrink-0 ${color}`} aria-hidden="true" />
            </div>
          </article>
        ))}
      </section>

      <section className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <BanknotesIcon className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-600 dark:text-slate-300">
                Collected delivery fees (all time)
              </h2>
              <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                {formatMoney(operations.collectedDeliveryFees)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Completed customer payments for linked deliveries
              </p>
            </div>
          </div>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <TruckIcon className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-600 dark:text-slate-300">
                Active driver roster
              </h2>
              <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                {operations.activeDrivers.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {operations.driverAvailabilityTracked
                  ? 'Availability is currently tracked'
                  : 'Live availability is not recorded for company drivers'}
              </p>
            </div>
          </div>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <CheckCircleIcon className="h-6 w-6 text-violet-600 dark:text-violet-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-600 dark:text-slate-300">
                Active fleet vehicles
              </h2>
              <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                {operations.activeVehicles.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Registered as active; this is not a live availability count
              </p>
            </div>
          </div>
        </article>
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 xl:col-span-2">
          <div className="border-b border-slate-200 p-5 dark:border-slate-800">
            <h2 className="text-lg font-black">Operational exceptions</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Failed, overdue, and unassigned deliveries requiring attention.
            </p>
          </div>
          {operations.exceptionQueue.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600 dark:text-slate-400">
              No dispatch exceptions need attention right now.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {operations.exceptionQueue.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-bold">
                      {item.reason}
                      <span className="ml-2 font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                        {item.trackingNumber}
                      </span>
                    </p>
                    <p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-400">
                      {item.customerName || 'Customer not recorded'}
                      {item.deliveryAddress ? ` - ${item.deliveryAddress}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Status: {item.status.replace(/_/g, ' ')}
                      {item.driverName ? ` - Driver: ${item.driverName}` : ''}
                    </p>
                  </div>
                  <Link
                    href={`/admin/${slug}/deliveries`}
                    className="shrink-0 text-sm font-bold text-blue-700 hover:underline dark:text-blue-300"
                  >
                    Manage delivery
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </article>

        <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-black">Operations</h2>
          <nav aria-label="Logistics administration" className="mt-4 grid gap-2">
            {actionLinks.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-blue-700 dark:hover:bg-slate-800"
              >
                {action.label}
              </Link>
            ))}
          </nav>
        </aside>
      </section>
    </main>
  );
}
