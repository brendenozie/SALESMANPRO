'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDownTrayIcon, MagnifyingGlassIcon, PlusIcon } from '@heroicons/react/24/outline';
import ShipmentPanel from '@/components/admin/deliveries/ShipmentPanel';
import NewShipmentForm from '@/components/admin/deliveries/NewShipmentForm';
import type { ShipmentList } from '@/lib/logistics/shipmentList';
import { money, statusTone } from '@/lib/logistics/shipmentView';

const TABS = [
  { id: '', name: 'All' },
  { id: 'awaiting_assignment', name: 'To arrange' },
  { id: 'awaiting_pickup', name: 'To collect' },
  { id: 'in_transit', name: 'On the way' },
  { id: 'failed', name: 'Failed' },
  { id: 'attention', name: 'On hold' },
  { id: 'delivered', name: 'Delivered' },
  { id: 'returned', name: 'Returned' },
  { id: 'cancelled', name: 'Cancelled' },
] as const;

interface Props {
  slug: string; currency: string; canManage: boolean; initial: ShipmentList; initialBucket: string; initialSearch: string;
  openShipmentId: string | null; startNew: boolean; services: Array<{ id: string; name: string }>;
}
const day = (v: string | null) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—');

export default function ShipmentsClient(p: Props) {
  const [list, setList] = useState(p.initial);
  const [bucket, setBucket] = useState(p.initialBucket);
  const [search, setSearch] = useState(p.initialSearch);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(p.openShipmentId);
  const [creating, setCreating] = useState(p.startNew && p.canManage);
  const [error, setError] = useState<string | null>(null);
  const first = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/shipments?${new URLSearchParams({ bucket, search, page: String(page) })}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      setList(json);
      setError(null);
    } catch {
      setError('The list could not be refreshed. Check your connection and try again.');
    }
  }, [bucket, search, page]);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const total = Object.values(list.counts).reduce((a, b) => a + b, 0);
  const exportCsv = () => {
    const rows = [['Tracking', 'Status', 'Customer', 'Phone', 'From', 'To', 'Driver', 'Vehicle', 'Planned', 'Price', 'Paid'], ...list.rows.map((r) => [r.trackingNumber, r.statusLabel, r.customerName, r.customerContact, r.pickupAddress, r.deliveryAddress, r.driver, r.vehicle, r.scheduledFor?.slice(0, 10), r.total, r.paid ? 'Yes' : 'No'])];
    // A cell starting with = + - @ would run as a formula in a spreadsheet.
    const cell = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
    const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = `shipments-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Shipments</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Bookings from your website, by phone and at the counter.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportCsv} disabled={list.rows.length === 0} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"><ArrowDownTrayIcon className="h-4 w-4" /> Export this page</button>
            {p.canManage && <Link href={`/admin/${p.slug}/logistics-settings`} className="inline-flex items-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800">Services and rates</Link>}
            {p.canManage && <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700"><PlusIcon className="h-4 w-4" /> New shipment</button>}
          </div>
        </header>

        <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by status">
          {TABS.map((t) => {
            const on = bucket === t.id;
            const n = t.id ? list.counts[t.id] : total;
            return <button key={t.id} type="button" aria-pressed={on} onClick={() => { setBucket(t.id); setPage(1); }} className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium ${on ? 'border-sky-600 bg-sky-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}`}>{t.name} <span className="tabular-nums opacity-80">{n}</span></button>;
          })}
        </div>
        <div className="relative mb-4 max-w-md">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search shipments" placeholder="Tracking number, name, phone or address" className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900" />
        </div>
        {error && <p role="alert" className="mb-4 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {list.rows.length === 0 ? (
            <p className="p-12 text-center text-sm text-slate-600 dark:text-slate-300">{search || bucket ? 'No shipments match.' : 'No shipments yet. Bookings from your website appear here.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                  <tr>{['Shipment', 'Customer', 'Destination', 'Driver', 'Planned', 'Price'].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {list.rows.map((r) => (
                    <tr key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60">
                      <td className="px-4 py-3">
                        <button type="button" onClick={(e) => { e.stopPropagation(); setOpenId(r.id); }} className="font-mono font-semibold text-sky-700 hover:underline dark:text-sky-400">{r.trackingNumber}</button>
                        <div className="mt-1 flex items-center gap-2"><span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${statusTone(r.status)}`}>{r.statusLabel}</span>{r.unread > 0 && <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white">{r.unread} new</span>}</div>
                      </td>
                      <td className="px-4 py-3"><p className="font-medium">{r.customerName || '—'}</p><p className="text-slate-600 dark:text-slate-300">{r.customerContact}</p></td>
                      <td className="max-w-[240px] px-4 py-3"><p className="truncate" title={r.deliveryAddress || ''}>{r.deliveryAddress || '—'}</p><p className="truncate text-slate-600 dark:text-slate-300">{r.packageDescription}</p></td>
                      <td className="px-4 py-3">{r.driver || <span className="text-slate-500 dark:text-slate-400">Not assigned</span>}{r.vehicle && <p className="text-slate-600 dark:text-slate-300">{r.vehicle}</p>}</td>
                      <td className="whitespace-nowrap px-4 py-3">{day(r.scheduledFor)}</td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">{r.total === null ? <span className="font-medium text-amber-700 dark:text-amber-400">Needs a price</span> : <>{money(r.total, p.currency)}<p className={r.paid ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}>{r.paid ? 'Paid' : r.paymentOption === 'CASH_ON_DELIVERY' ? 'On delivery' : 'Not paid'}</p></>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {list.pages > 1 && (
          <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pages">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-xl border border-slate-300 px-4 py-2 font-semibold disabled:opacity-40 dark:border-slate-700">Previous</button>
            <span>Page {list.page} of {list.pages}</span>
            <button type="button" disabled={page >= list.pages} onClick={() => setPage(page + 1)} className="rounded-xl border border-slate-300 px-4 py-2 font-semibold disabled:opacity-40 dark:border-slate-700">Next</button>
          </nav>
        )}
      </div>
      <ShipmentPanel shipmentId={openId} currency={p.currency} canManage={p.canManage} onClose={() => setOpenId(null)} onChanged={load} />
      {creating && <NewShipmentForm slug={p.slug} currency={p.currency} services={p.services} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); setOpenId(id); load(); }} />}
    </div>
  );
}
