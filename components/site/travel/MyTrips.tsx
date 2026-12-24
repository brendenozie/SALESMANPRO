'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { formatDay, formatMoney, useStoreHref } from '@/components/site/layouts/TravelLayout/shared';
import ManageBooking, { statusOf } from './ManageBooking';
import FindBooking from './FindBooking';
import { CARD, ERROR, SECONDARY } from './ui';

/** The signed-in customer's bookings with this business. Guests can open one with its reference. */
export default function MyTrips({ slug }: { slug: string }) {
  const { status } = useSession();
  const href = useStoreHref(slug);
  const [trips, setTrips] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState('');
  const load = useCallback(() => {
    fetch(`/api/site/${encodeURIComponent(slug)}/me/travel?limit=100`)
      .then(async (r) => (r.ok ? setTrips((await r.json()).items) : Promise.reject(new Error())))
      .catch(() => setError('Your trips could not be loaded. Please refresh the page.'));
  }, [slug]);
  useEffect(() => { if (status === 'authenticated') load(); }, [status, load]);

  if (open) {
    return (
      <>
        <button type="button" onClick={() => { setOpen(''); if (status === 'authenticated') load(); }} className={`${SECONDARY} mb-6 print:hidden`}>← All my trips</button>
        <ManageBooking slug={slug} token={open} />
      </>
    );
  }
  if (status === 'loading' || (status === 'authenticated' && !trips && !error)) return <p>Loading your trips…</p>;
  if (error) return <p role="alert" className={ERROR}>{error}</p>;
  if (status === 'unauthenticated') {
    return (
      <>
        <p className="mb-6 text-lg text-slate-700 dark:text-slate-200">Sign in to see all your trips, or open one with its reference.</p>
        <FindBooking slug={slug} onFound={setOpen} />
      </>
    );
  }
  if (!trips?.length) {
    return (
      <div className={CARD}>
        <p className="text-lg">You have no trips with this account yet.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a href={href('/travel/listings')} className={SECONDARY}>See our trips</a>
          <a href={href('/travel/trackorder')} className={SECONDARY}>I booked without an account</a>
        </div>
      </div>
    );
  }
  return (
    <ul className="space-y-4">
      {trips.map((b) => {
        const state = statusOf(b);
        return (
          <li key={b.id} className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
            <div>
              <p className="font-mono text-sm text-slate-500 dark:text-slate-400">{b.bookingRef}</p>
              <h2 className="font-serif text-xl font-bold">{b.title}</h2>
              <p className="text-slate-600 dark:text-slate-300">{b.startDate ? formatDay(b.startDate) : 'Date to be agreed'}, {b.adultsCount + b.childrenCount} travelling. {formatMoney(b.currency, b.totalPrice)}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`rounded-full px-4 py-1.5 text-sm font-bold ${state.tone}`}>{state.label}</span>
              <button type="button" onClick={() => setOpen(b.token)} className={SECONDARY}>Open</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
