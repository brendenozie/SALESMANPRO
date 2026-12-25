'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { signOut, useSession } from 'next-auth/react';
import CustomerDownloadsPanel from '@/components/site/shared/CustomerDownloadsPanel';
import { useStoreUrl } from '@/components/site/services/useServiceBooking';
import { card, field, Good, label, LogisticsPage, Problem, quiet, solid, useBrand } from '@/components/site/logistics/ui';
import { money, statusTone } from '@/lib/logistics/shipmentView';

const day = (v?: string | null) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export default function LogisticsProfilePage() {
  const { data: session, status } = useSession();
  const { slug, primary, store } = useBrand();
  const storeUrl = useStoreUrl();
  const [tab, setTab] = useState<'open' | 'past' | 'addresses'>('open');
  const [data, setData] = useState<any | null>(null);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: string; kind: 'date' | 'cancel' } | null>(null);
  const [value, setValue] = useState('');
  const [place, setPlace] = useState({ label: '', street: '', city: '' });

  const load = useCallback(async () => {
    if (!slug) return;
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/logistics`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error();
      setData(json);
    } catch { setError('Your shipments could not be loaded. Please refresh the page.'); }
    fetch('/api/site/addresses').then((r) => (r.ok ? r.json() : [])).then((x) => setAddresses(Array.isArray(x) ? x : [])).catch(() => {});
  }, [slug]);
  useEffect(() => { if (status === 'authenticated') load(); }, [status, load]);

  const act = async (id: string, body: object) => {
    setBusy(true); setError(null); setNotice(null);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/logistics/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'That did not work. Please try again.');
      setNotice(json.message); setEditing(null); setValue('');
      await load();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const receipt = async (d: any) => {
    const { default: JsPDF } = await import('jspdf');
    const doc = new JsPDF();
    doc.setFontSize(18); doc.text(String(store.name || 'Receipt'), 20, 24);
    doc.setFontSize(11);
    [`${d.paid ? 'Receipt' : 'Invoice'}: ${d.invoiceNumber || d.trackingNumber}`, `Tracking number: ${d.trackingNumber}`, `Status: ${d.statusLabel}`, `From: ${d.pickupAddress || ''}`, `To: ${d.deliveryAddress || ''}`, `Goods: ${d.packageDescription || ''}`, `Booked: ${day(d.createdAt)}${d.deliveredAt ? `   Delivered: ${day(d.deliveredAt)}` : ''}`]
      .flatMap((l) => doc.splitTextToSize(l, 170)).forEach((l: string, i: number) => doc.text(l, 20, 40 + i * 8));
    doc.setFontSize(14); doc.text(`${d.paid ? 'Paid' : 'Amount due'}: ${money(d.fee, data.currency)}`, 20, 130);
    doc.save(`${d.trackingNumber}.pdf`);
  };

  if (status === 'loading') return <LogisticsPage id="account" title="My shipments"><p className="text-sm">Loading…</p></LogisticsPage>;
  if (status === 'unauthenticated') {
    const back = typeof window === 'undefined' ? '' : window.location.href;
    return (
      <LogisticsPage id="account" title="My shipments">
        <div className={`${card} p-7`}>
          <p>Sign in to see everything you have sent with {store.name || 'us'}. To follow one shipment, its tracking number is enough.</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row"><Link href={`/auth/signin?callbackUrl=${encodeURIComponent(back)}`} className={solid} style={{ backgroundColor: primary }}>Sign in or register</Link><Link href={storeUrl('/logistics/trackorder')} className={quiet}>Track a shipment</Link></div>
        </div>
      </LogisticsPage>
    );
  }
  const rows: any[] = (tab === 'open' ? data?.activeDeliveries : data?.completedDeliveries) || [];

  return (
    <>
      <LogisticsPage id="account" title="My shipments" wide>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">{session?.user?.name} · {session?.user?.email}</p>
          <div className="flex gap-3"><Link href={storeUrl('/logistics/book')} className={solid} style={{ backgroundColor: primary }}>Book a delivery</Link><button type="button" onClick={() => signOut({ callbackUrl: storeUrl('/') })} className={quiet}>Sign out</button></div>
        </div>
        {data && <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">{([['Open', data.stats.activeCount], ['Delivered', data.stats.completedCount], ['All', data.stats.totalDeliveries], ['Paid so far', money(data.stats.totalSpent, data.currency)]] as const).map(([k, v]) => <div key={k} className={`${card} p-4`}><dd className="text-xl font-black tabular-nums">{v}</dd><dt className="text-sm text-slate-600 dark:text-slate-300">{k}</dt></div>)}</dl>}
        <div className="space-y-3" aria-live="polite"><Problem>{error}</Problem><Good>{notice}</Good></div>
        <div className="my-5 flex gap-2 overflow-x-auto" role="group" aria-label="Show">{([['open', 'Open'], ['past', 'Finished'], ['addresses', 'Saved addresses']] as const).map(([id, name]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`shrink-0 rounded-full border-2 px-4 py-2 text-sm font-bold ${tab === id ? '' : 'border-slate-200 dark:border-slate-700'}`} style={tab === id ? { borderColor: primary } : undefined}>{name}</button>)}</div>

        {tab !== 'addresses' && (rows.length === 0 ? <div className={`${card} p-10 text-center text-sm text-slate-600 dark:text-slate-300`}>{!data ? 'Loading…' : tab === 'open' ? 'Nothing on its way right now.' : 'Nothing finished yet.'}</div> : (
          <ul className="space-y-4">
            {rows.map((d) => (
              <li key={d.id} className={`${card} p-5 sm:p-6`}>
                <div className="flex flex-wrap items-center justify-between gap-2"><Link href={storeUrl('/logistics/trackorder', { tracking: d.trackingNumber, token: d.token })} className="font-mono text-lg font-black underline-offset-4 hover:underline">{d.trackingNumber}</Link><span className={`rounded-full border px-3 py-0.5 text-sm font-bold ${statusTone(d.status)}`}>{d.statusLabel}</span></div>
                <p className="mt-2 text-sm">{d.pickupAddress} → {d.deliveryAddress}</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{[d.packageDescription, d.fee !== null && `${money(d.fee, data.currency)}, ${d.paid ? 'paid' : d.paymentStatus === 'REFUNDED' ? 'refunded' : d.paymentOption === 'CASH_ON_DELIVERY' ? 'pay on delivery' : 'not paid'}`, d.deliveredAt ? `Delivered ${day(d.deliveredAt)}${d.proofRecipient ? ` to ${d.proofRecipient}` : ''}` : d.driver && `Driver: ${d.driver}`].filter(Boolean).join(' · ')}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={storeUrl('/logistics/trackorder', { tracking: d.trackingNumber, token: d.token })} className={quiet}>{d.status === 'QUOTED' ? 'See the price' : 'Details and messages'}</Link>
                  {d.fee !== null && d.bucket !== 'cancelled' && <button type="button" onClick={() => receipt(d)} className={quiet}>{d.paid ? 'Receipt' : 'Invoice'}</button>}
                  {d.canReschedule && <button type="button" onClick={() => setEditing({ id: d.id, kind: 'date' })} className={quiet}>Change date</button>}
                  {d.canCancel && <button type="button" onClick={() => setEditing({ id: d.id, kind: 'cancel' })} className={quiet}>Cancel</button>}
                </div>
                {editing?.id === d.id && (
                  <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); act(d.id, editing!.kind === 'date' ? { action: 'RESCHEDULE', scheduledFor: value } : { action: 'CANCEL', reason: value }); }}>
                    {editing!.kind === 'date' ? <input type="date" required aria-label="New date" min={new Date().toISOString().slice(0, 10)} value={value} onChange={(e) => setValue(e.target.value)} className={field} /> : <input aria-label="Reason" placeholder="Why are you cancelling? (optional)" value={value} onChange={(e) => setValue(e.target.value)} className={field} />}
                    <button disabled={busy} className={`${solid} shrink-0`} style={{ backgroundColor: primary }}>{editing!.kind === 'date' ? 'Save date' : 'Cancel this booking'}</button>
                    <button type="button" onClick={() => { setEditing(null); setValue(''); }} className={`${quiet} shrink-0`}>Keep it</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ))}

        {tab === 'addresses' && (
          <div className={`${card} p-5 sm:p-7`}>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {addresses.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 py-3 text-sm"><span><span className="block font-bold">{a.label || a.name || 'Address'}</span>{a.address || [a.street, a.city].filter(Boolean).join(', ')}</span><button type="button" disabled={busy} className="font-bold text-rose-700 underline dark:text-rose-400" onClick={async () => { setBusy(true); await fetch('/api/site/addresses', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: a.id }) }).catch(() => null); setBusy(false); load(); }}>Remove</button></li>)}
              {addresses.length === 0 && <li className="py-3 text-sm text-slate-600 dark:text-slate-300">No saved addresses. Add one to fill in bookings faster.</li>}
            </ul>
            <form className="mt-5 grid gap-3 sm:grid-cols-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const res = await fetch('/api/site/addresses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(place) }).catch(() => null); setBusy(false); if (res?.ok) { setPlace({ label: '', street: '', city: '' }); load(); } else setError('The address was not saved. Please try again.'); }}>
              {([['label', 'Name', 'Home'], ['street', 'Building and street', ''], ['city', 'Area and town', '']] as const).map(([k, name, hint]) => <div key={k}><label className={label} htmlFor={`a-${k}`}>{name}</label><input id={`a-${k}`} required placeholder={hint} value={place[k]} onChange={(e) => setPlace({ ...place, [k]: e.target.value })} className={field} /></div>)}
              <button disabled={busy} className={`${quiet} sm:col-span-3`}>Save address</button>
            </form>
          </div>
        )}
      </LogisticsPage>
      {slug && <div className="bg-slate-50 dark:bg-slate-950"><CustomerDownloadsPanel slug={slug} hideWhenEmpty className="mx-auto max-w-5xl px-4 pb-16 sm:px-6" /></div>}
    </>
  );
}
