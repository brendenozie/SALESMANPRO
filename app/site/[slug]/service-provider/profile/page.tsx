'use client';

import React from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { signIn, useSession } from 'next-auth/react';
import { useParams } from 'next/navigation';
import CustomerDownloadsPanel from '@/components/site/shared/CustomerDownloadsPanel';
import { apiError, formatDay, formatMoney, localDate, useStoreUrl } from '@/components/site/services/useServiceBooking';
import { useServiceLook } from '@/components/site/services/look';
import { useStoreContext } from '@/contexts/StoreContext';

const load = async (url: string) => {
  const res = await fetch(url);
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new Error(apiError(body, 'We could not load your bookings.'));
  return body.data as any[];
};
const OPEN = ['REQUESTED', 'PENDING_APPROVAL', 'AWAITING_DEPOSIT', 'CONFIRMED', 'RESCHEDULE_REQUESTED', 'CHECKED_IN', 'IN_PROGRESS'];
const words = (status: string) => status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, ' ');

export default function ProfilePage() {
  const slug = String(useParams()?.slug || '');
  const { data: session, status } = useSession();
  const { storeFormData } = useStoreContext();
  const storeUrl = useStoreUrl();
  const { data, error, isLoading, mutate } = useSWR(status === 'authenticated' && slug ? `/api/site/${encodeURIComponent(slug)}/me/bookings` : null, load);
  const look = useServiceLook();
  const primary = look.primary;

  const upcoming = (data || []).filter((b) => OPEN.includes(b.status) && b.date >= localDate(-1));
  const past = (data || []).filter((b) => !upcoming.includes(b));

  const list = (title: string, rows: any[]) =>
    rows.length > 0 && (
      <section className="mt-8">
        <h2 className="text-xl font-bold">{title}</h2>
        <ul className="mt-3 divide-y divide-gray-200 rounded-2xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
          {rows.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-semibold">{b.serviceName}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">{formatDay(b.date)}, {b.startTime}{b.staffName ? ` with ${b.staffName}` : ''}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {words(b.status)}{b.due > 0 && OPEN.includes(b.status) ? ` - ${formatMoney(b.due, storeFormData?.currency)} to pay` : ''}
                </p>
              </div>
              <div className="flex gap-4 text-sm font-semibold">
                {b.token && <Link className="underline" href={storeUrl(`${look.base}/trackorder`, { token: b.token })}>Open</Link>}
                {b.serviceId && !OPEN.includes(b.status) && <Link className="underline" href={storeUrl(`${look.base}/checkout`, { listingId: b.serviceId })}>Book again</Link>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <main className="mx-auto min-h-[60vh] max-w-4xl px-4 py-12 text-gray-900 dark:text-gray-100 sm:px-6">
      <h1 className={`text-3xl ${look.heading}`}>My bookings</h1>
      {status === 'unauthenticated' ? (
        <div className="mt-6 rounded-2xl border border-gray-200 p-6 dark:border-gray-800">
          <p>Sign in to see all your bookings with {storeFormData?.name || 'this business'}, or open one booking with its reference.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={() => signIn(undefined, { callbackUrl: window.location.href })} className="rounded-xl px-5 py-3 font-semibold text-white" style={{ backgroundColor: primary }}>Sign in</button>
            <Link href={storeUrl(`${look.base}/trackorder`)} className="rounded-xl border border-gray-300 px-5 py-3 font-semibold dark:border-gray-700">Find a booking</Link>
          </div>
        </div>
      ) : isLoading || status === 'loading' ? (
        <div className="mt-6 h-40 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
      ) : error ? (
        <p className="mt-6 rounded-xl bg-red-50 p-4 text-red-800 dark:bg-red-950 dark:text-red-200">
          {error.message} <button type="button" className="font-semibold underline" onClick={() => mutate()}>Try again</button>
        </p>
      ) : (
        <>
          <p className="mt-1 text-gray-600 dark:text-gray-400">{session?.user?.name}</p>
          {data?.length === 0 && (
            <p className="mt-6">You have no bookings here yet. <Link className="underline" href={storeUrl(`${look.base}/products`)}>See services</Link></p>
          )}
          {list('Upcoming', upcoming)}
          {list('Past', past)}
          {slug && <div className="mt-10"><CustomerDownloadsPanel slug={slug} /></div>}
        </>
      )}
    </main>
  );
}
