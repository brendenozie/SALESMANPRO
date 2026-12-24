'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import type { StaffBooking } from '@/lib/travel/adminBookings';
import BookingDetails from './BookingDetails';
import Departures from './Departures';
import TravelBookingModal from './TravelBookingModal';
import { Abilities, api, Badge, BUTTON, day, INPUT, money, PANEL, PRIMARY, Team } from './kit';

const today = () => new Date().toISOString().slice(0, 10);
const VIEWS: Array<{ key: string; label: string; match: (b: StaffBooking) => boolean }> = [
  { key: 'todo', label: 'Needs action', match: (b) => (b.status === 'PENDING' && !b.awaitingPayment) || b.refundPending > 0 },
  { key: 'upcoming', label: 'Coming up', match: (b) => b.status === 'CONFIRMED' && b.endDate >= today() },
  { key: 'owing', label: 'Balance due', match: (b) => b.balanceDue > 0 && b.status !== 'PENDING' },
  { key: 'paying', label: 'Customer is paying', match: (b) => b.awaitingPayment },
  { key: 'done', label: 'Completed', match: (b) => b.status === 'COMPLETED' || b.status === 'NO_SHOW' },
  { key: 'cancelled', label: 'Cancelled', match: (b) => b.status === 'CANCELLED' },
  { key: 'all', label: 'All', match: () => true },
];

export default function TravelBookingsClient({ companyId }: { slug: string; companyId: string }) {
  const query = useSearchParams();
  const [tab, setTab] = useState<'bookings' | 'departures'>(query.get('departureId') || query.get('view') === 'departures' ? 'departures' : 'bookings');
  const [bookings, setBookings] = useState<StaffBooking[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [may, setMay] = useState<Abilities>({ manage: false, operate: false, takePayment: false, refund: false });
  const [team, setTeam] = useState<Team>([]);
  const [error, setError] = useState('');
  const [view, setView] = useState('all');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<StaffBooking | null>(null);
  const [form, setForm] = useState<{ booking: StaffBooking | null } | null>(null);

  const load = useCallback(async (term = '', after?: string) => {
    setError('');
    try {
      const { data } = await api(`travel-bookings?search=${encodeURIComponent(term)}${after ? `&cursor=${after}` : ''}`, companyId);
      setBookings((old) => (after && old ? [...old, ...data.bookings] : data.bookings));
      setCursor(data.nextCursor);
      setMay(data.abilities);
      setTeam(data.team);
    } catch (err: any) {
      setError(err.message);
    }
  }, [companyId]);
  useEffect(() => {
    const timer = setTimeout(() => load(search.trim()), search ? 350 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);
  // New bookings and payments appear without a refresh, but only while the page is looked at.
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === 'visible' && !search && (bookings?.length || 0) <= 200) load(); }, 60_000);
    return () => clearInterval(timer);
  }, [load, search, bookings?.length]);
  const wanted = query.get('bookingId');
  useEffect(() => {
    if (wanted) api<StaffBooking>(`travel-bookings/${wanted}`, companyId).then((r) => setOpen(r.data)).catch((err) => toast.error(err.message));
  }, [wanted, companyId]);

  const counts = useMemo(() => Object.fromEntries(VIEWS.map((v) => [v.key, (bookings || []).filter(v.match).length])), [bookings]);
  const shown = (bookings || []).filter(VIEWS.find((v) => v.key === view)!.match);
  const saved = (b: StaffBooking) => {
    setBookings((old) => (old?.some((x) => x.id === b.id) ? old.map((x) => (x.id === b.id ? b : x)) : [b, ...(old || [])]));
    setOpen(b);
  };
  const tabStyle = (on: boolean) => `border-b-2 px-1 pb-3 text-sm font-semibold ${on ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`;

  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-bold">Bookings and departures</h1>
          {may.manage && tab === 'bookings' && <button type="button" onClick={() => setForm({ booking: null })} className={PRIMARY}>New booking</button>}
        </header>
        <div role="tablist" className="flex gap-6 border-b border-slate-200 dark:border-slate-800">
          <button type="button" role="tab" aria-selected={tab === 'bookings'} onClick={() => setTab('bookings')} className={tabStyle(tab === 'bookings')}>Bookings</button>
          <button type="button" role="tab" aria-selected={tab === 'departures'} onClick={() => setTab('departures')} className={tabStyle(tab === 'departures')}>Departures</button>
        </div>

        {tab === 'departures' ? <Departures companyId={companyId} openId={query.get('departureId')} /> : (
          <>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-2">
                {VIEWS.map((v) => <button key={v.key} type="button" aria-pressed={view === v.key} onClick={() => setView(v.key)} className={view === v.key ? `${PRIMARY} !px-3` : BUTTON}>{v.label}{bookings ? ` (${counts[v.key]}${cursor ? '+' : ''})` : ''}</button>)}
              </div>
              <input type="search" aria-label="Search bookings" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, phone, email or reference" className={`${INPUT} lg:w-72`} />
            </div>
            {error ? <p role="alert" className="rounded-lg bg-rose-100 p-4 text-rose-900 dark:bg-rose-950 dark:text-rose-100">{error} <button type="button" onClick={() => load(search)} className="underline">Try again</button></p>
              : !bookings ? <p>Loading…</p>
                : shown.length === 0 ? <p className={`${PANEL} p-10 text-center`}>{bookings.length ? 'Nothing here.' : search ? 'No booking matches.' : 'No bookings yet. They appear here as soon as a customer books on your website.'}</p>
                  : (
                    <ul className="space-y-3">
                      {shown.map((b) => (
                        <li key={b.id}>
                          <button type="button" onClick={() => setOpen(b)} className={`${PANEL} grid w-full gap-2 p-4 text-left hover:border-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:grid-cols-[2fr_1.6fr_1.2fr_auto] sm:items-center`}>
                            <span><span className="block font-semibold">{b.title}</span><span className="text-sm text-slate-600 dark:text-slate-300">{b.customerName} · <span className="font-mono">{b.bookingRef}</span></span></span>
                            <span className="text-sm">{day(b.startDate)}<br />{b.adultsCount + b.childrenCount} travelling{b.assignedToName ? ` · ${b.assignedToName}` : ''}</span>
                            <span className="text-sm">{money(b.currency, b.totalPrice)}<br />{b.balanceDue > 0 ? <strong>{money(b.currency, b.balanceDue)} due</strong> : b.refundPending > 0 ? <strong>{money(b.currency, b.refundPending)} to settle</strong> : b.amountPaid > 0 ? 'Paid' : ''}</span>
                            <span><Badge status={b.status} label={b.awaitingPayment ? 'Customer is paying' : undefined} /></span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
            {cursor && !error && <button type="button" onClick={() => load(search.trim(), cursor)} className={BUTTON}>Load older bookings</button>}
          </>
        )}
      </div>
      {open && !form && <BookingDetails key={open.id} booking={open} companyId={companyId} may={may} team={team} onClose={() => setOpen(null)} onEdit={() => setForm({ booking: open })} onSaved={saved} onDeleted={(id) => { setOpen(null); setBookings((old) => old?.filter((x) => x.id !== id) || null); }} />}
      {form && <TravelBookingModal booking={form.booking} companyId={companyId} may={may} team={team} onClose={() => setForm(null)} onSaved={(b) => { setForm(null); saved(b); toast.success('Saved'); }} />}
    </div>
  );
}
