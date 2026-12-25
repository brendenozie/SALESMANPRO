'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { MapPinIcon, PhoneIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import { useStoreUrl } from '@/components/site/services/useServiceBooking';
import { card, field, Good, label, LogisticsPage, Problem, quiet, solid, useBrand } from '@/components/site/logistics/ui';
import { money, statusTone } from '@/lib/logistics/shipmentView';

const when = (v?: string | null) => (v ? new Date(v).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const PROGRESS = [['awaiting_assignment', 'Booked'], ['awaiting_pickup', 'Driver assigned'], ['in_transit', 'On the way'], ['delivered', 'Delivered']] as const;

function TrackPage() {
  const query = useSearchParams();
  const { slug, primary, store } = useBrand();
  const storeUrl = useStoreUrl();
  const [number, setNumber] = useState(query.get('tracking') || query.get('order') || '');
  const [proof, setProof] = useState<{ token?: string; phone?: string }>({ token: query.get('token') || undefined });
  const [phone, setPhone] = useState('');
  const [d, setD] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(query.get('payment') === 'received' ? 'Thank you. We have received your payment.' : null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<'' | 'date' | 'cancel'>('');
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState({ kind: 'MESSAGE', text: '' });

  const load = useCallback(async (code: string, by: { token?: string; phone?: string }, quietly = false) => {
    if (!code.trim() || !slug) return;
    if (!quietly) { setLoading(true); setError(null); }
    try {
      const res = await fetch(`/api/logistics/track/${encodeURIComponent(code.trim())}?${new URLSearchParams({ companySlug: slug, ...(by.token ? { token: by.token } : {}) })}`, { cache: 'no-store', headers: by.phone ? { 'x-customer-phone': by.phone } : {} });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'We could not load this shipment');
      if (by.phone && !json.data.isOwner && !quietly) setError('That phone number does not match the booking.');
      setD(json.data);
      if (json.data.token && !by.token) setProof({ ...by, token: json.data.token });
    } catch (e: any) {
      if (!quietly) { setError(e.message); setD(null); }
    } finally {
      setLoading(false);
    }
  }, [slug]);

  // Runs once for the number in the address. Later lookups come from the form.
  useEffect(() => { if (number) load(number, proof); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [slug]);
  const live = d && !['delivered', 'cancelled', 'returned'].includes(d.bucket);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => document.visibilityState === 'visible' && load(d.trackingNumber, proof, true), 30_000);
    return () => clearInterval(t);
  }, [live, d?.trackingNumber, proof, load]);

  const act = async (body: Record<string, unknown>): Promise<boolean> => {
    setBusy(true); setError(null); setNotice(null);
    try {
      const res = await fetch(`/api/logistics/track/${encodeURIComponent(d.trackingNumber)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, ...proof, companySlug: slug }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'That did not work. Please try again.');
      setNotice(json.message); setPanel('');
      await load(d.trackingNumber, proof, true);
      return true;
    } catch (e: any) { setError(e.message); return false; } finally { setBusy(false); }
  };

  const at = d ? PROGRESS.findIndex(([k]) => k === d.bucket) : -1;
  const checkout = d && storeUrl('/logistics/checkout', { tracking: d.trackingNumber, ...(proof.token ? { token: proof.token } : {}) });
  const box = `${card} p-5 sm:p-7`;

  return (
    <LogisticsPage id="track" title="Track a shipment" intro="Enter your tracking number to see where your shipment is.">
      <form onSubmit={(e) => { e.preventDefault(); setNotice(null); setProof({}); load(number, {}); }} className="flex flex-col gap-3 sm:flex-row">
        <input aria-label="Tracking number" required value={number} onChange={(e) => setNumber(e.target.value)} placeholder="TRK-" className={`${field} font-mono uppercase placeholder:normal-case`} />
        <button disabled={loading} className={`${solid} shrink-0`} style={{ backgroundColor: primary }}>{loading ? 'Looking…' : 'Track'}</button>
      </form>
      <div className="mt-5 space-y-3" aria-live="polite"><Problem>{error}</Problem><Good>{notice}</Good></div>

      {d && (
        <div className="mt-5 space-y-5">
          <section className={box}>
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-mono text-xl font-black sm:text-2xl">{d.trackingNumber}</h2><span className={`rounded-full border px-3 py-1 text-sm font-bold ${statusTone(d.status)}`}>{d.statusLabel}</span></div>
            {at >= 0 && <ol className="mt-6 grid grid-cols-4 gap-2 text-xs sm:text-sm">{PROGRESS.map(([k, name], i) => <li key={k} aria-current={i === at ? 'step' : undefined} className={`border-t-4 pt-2 font-bold ${i <= at ? '' : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'}`} style={i <= at ? { borderColor: primary } : undefined}>{name}</li>)}</ol>}
            <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
              {d.pickupAddress && <div><dt className="text-slate-600 dark:text-slate-300">From</dt><dd className="font-semibold">{d.pickupAddress}</dd></div>}
              {d.deliveryAddress && <div><dt className="text-slate-600 dark:text-slate-300">To</dt><dd className="font-semibold">{d.deliveryAddress}</dd></div>}
              {live && d.scheduledFor && <div><dt className="text-slate-600 dark:text-slate-300">Planned for</dt><dd className="font-semibold">{new Date(d.scheduledFor).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</dd></div>}
              {d.driver && <div><dt className="text-slate-600 dark:text-slate-300">Driver</dt><dd className="font-semibold">{d.driver.name}{d.driver.vehicle ? `, ${d.driver.vehicle}` : ''}{d.driver.phone && <a href={`tel:${d.driver.phone}`} className="ml-2 inline-flex items-center gap-1 underline"><PhoneIcon className="h-4 w-4" />Call</a>}</dd></div>}
            </dl>
            {d.lastPosition && <p className="mt-4 text-sm"><a href={`https://www.google.com/maps/search/?api=1&query=${d.lastPosition.lat},${d.lastPosition.lng}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-bold underline"><MapPinIcon className="h-4 w-4" />Last position the driver reported</a> <span className="text-slate-600 dark:text-slate-300">{when(d.lastPosition.at)}. This is not live.</span></p>}
          </section>

          {d.can?.answerQuote && d.price && (
            <section className={box} style={{ borderColor: primary }}>
              <h2 className="text-lg font-black">Our price: {money(d.price.total, d.price.currency)}</h2>
              {d.price.note && <p className="mt-2 text-sm">{d.price.note}</p>}
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                {d.payment?.onDelivery && <button disabled={busy} onClick={() => act({ action: 'ACCEPT_QUOTE', paymentMethod: 'CASH_ON_DELIVERY' })} className={solid} style={{ backgroundColor: primary }}>Accept, pay on delivery</button>}
                {d.payment?.online?.length > 0 && <button disabled={busy} onClick={async () => { if (await act({ action: 'ACCEPT_QUOTE', paymentMethod: 'ONLINE' })) window.location.assign(checkout!); }} className={d.payment?.onDelivery ? quiet : solid} style={d.payment?.onDelivery ? undefined : { backgroundColor: primary }}>Accept and pay online</button>}
                <button disabled={busy} onClick={() => act({ action: 'DECLINE_QUOTE' })} className={quiet}>Decline</button>
              </div>
            </section>
          )}

          {d.price && !d.can?.answerQuote && (
            <section className={box}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p><span className="text-2xl font-black tabular-nums">{money(d.price.total, d.price.currency)}</span><span className="ml-2 text-sm text-slate-600 dark:text-slate-300">{d.price.refunded ? 'Refunded' : d.price.paid ? 'Paid' : d.price.paymentOption === 'CASH_ON_DELIVERY' ? 'Pay on delivery' : 'Not paid yet'}</span></p>
                {!d.price.paid && !d.price.refunded && live && d.payment?.online?.length > 0 && d.status !== 'REQUESTED' && <Link href={checkout!} className={solid} style={{ backgroundColor: primary }}>Pay online</Link>}
              </div>
            </section>
          )}

          {d.handoverPin && (
            <section className={box}>
              <h2 className="flex items-center gap-2 font-black"><ShieldCheckIcon className="h-5 w-5" /> Handover PIN</h2>
              <p className="mt-2 font-mono text-3xl font-black tracking-[0.4em]">{d.handoverPin}</p>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Give it to the driver only when the parcel is in your hands.</p>
            </section>
          )}

          {d.proofOfDelivery && (
            <section className={box}>
              <h2 className="font-black">Delivered</h2>
              <p className="mt-2 text-sm">Received by {d.proofOfDelivery.recipientName}, {when(d.proofOfDelivery.timestamp)}.{d.proofOfDelivery.verifiedByPin ? ' Confirmed with the PIN.' : ''}</p>
              <div className="mt-3 flex flex-wrap gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {d.proofOfDelivery.signatureUrl && <img src={d.proofOfDelivery.signatureUrl} alt="Signature of the recipient" className="h-24 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700" />}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {d.proofOfDelivery.imageUrl && <img src={d.proofOfDelivery.imageUrl} alt="Photo of the delivery" className="h-24 rounded-xl object-cover" />}
              </div>
            </section>
          )}

          <section className={box}>
            <h2 className="font-black">History</h2>
            <ol className="mt-4 space-y-4 border-l-2 border-slate-200 pl-5 dark:border-slate-700">
              {[...d.timeline].reverse().map((t: any) => <li key={t.id} className="text-sm"><p className="font-bold">{t.label}</p><p className="text-slate-600 dark:text-slate-300">{when(t.timestamp)}{t.note ? `. ${t.note}` : ''}</p></li>)}
            </ol>
          </section>

          {!d.isOwner ? (
            <section className={box}>
              <h2 className="font-black">Is this your booking?</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Enter the phone number you booked with to see the details, change the date or write to us.</p>
              <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); setProof({ phone }); load(d.trackingNumber, { phone }); }}><input type="tel" required aria-label="Phone number used for the booking" placeholder="0712 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} className={field} /><button className={`${quiet} shrink-0`}>Show my booking</button></form>
            </section>
          ) : (
            <>
              <section className={box}>
                <h2 className="font-black">Messages</h2>
                {d.deliveryInstructions && <p className="mt-3 whitespace-pre-line rounded-2xl bg-slate-100 p-4 text-sm dark:bg-slate-800"><span className="font-bold">Your instructions: </span>{d.deliveryInstructions}</p>}
                <ul className="mt-4 space-y-3">{d.messages.map((m: any) => <li key={m.id} className={`rounded-2xl p-4 text-sm ${m.from === 'CUSTOMER' ? 'ml-6 bg-slate-100 dark:bg-slate-800' : 'mr-6 border border-slate-200 dark:border-slate-700'}`}><p className="text-xs text-slate-600 dark:text-slate-300">{m.from === 'CUSTOMER' ? 'You' : m.from === 'DRIVER' ? `${m.name}, your driver` : m.name} · {when(m.at)}{m.from === 'CUSTOMER' && m.seen ? ' · Seen' : ''}</p><p className="mt-1 whitespace-pre-line">{m.text}</p></li>)}</ul>
                {d.can?.message && (
                  <form className="mt-4 space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: message.kind, text: message.text })) setMessage({ kind: 'MESSAGE', text: '' }); }}>
                    <div><label htmlFor="t-kind" className={label}>Write to {store.name || 'us'}</label><select id="t-kind" value={message.kind} onChange={(e) => setMessage({ ...message, kind: e.target.value })} className={field}><option value="MESSAGE">A question</option>{live && <option value="INSTRUCTION">An instruction for the driver</option>}<option value="COMPLAINT">A complaint</option></select></div>
                    <textarea required rows={3} maxLength={1000} aria-label="Your message" value={message.text} onChange={(e) => setMessage({ ...message, text: e.target.value })} className={field} />
                    <button disabled={busy} className={quiet}>Send</button>
                  </form>
                )}
              </section>
              {(d.can?.reschedule || d.can?.cancel) && (
                <section className={box}>
                  <h2 className="font-black">Change this booking</h2>
                  <div className="mt-4 flex flex-wrap gap-3">{d.can.reschedule && <button onClick={() => setPanel(panel === 'date' ? '' : 'date')} className={quiet}>Change the date</button>}{d.can.cancel && <button onClick={() => setPanel(panel === 'cancel' ? '' : 'cancel')} className={quiet}>Cancel it</button>}</div>
                  {panel === 'date' && <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); act({ action: 'RESCHEDULE', scheduledFor: date }); }}><input type="date" required aria-label="New date" min={new Date().toISOString().slice(0, 10)} value={date} onChange={(e) => setDate(e.target.value)} className={field} /><button disabled={busy} className={`${solid} shrink-0`} style={{ backgroundColor: primary }}>Save date</button></form>}
                  {panel === 'cancel' && <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); act({ action: 'CANCEL', reason }); }}><input aria-label="Reason" placeholder="Why are you cancelling? (optional)" value={reason} onChange={(e) => setReason(e.target.value)} className={field} />{d.price?.paid && <p className="text-sm">You have paid for this shipment. We will contact you about your refund.</p>}<button disabled={busy} className="rounded-2xl bg-rose-600 px-6 py-3.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50">Cancel this booking</button></form>}
                </section>
              )}
            </>
          )}
          {(d.company?.phone || d.company?.email) && <p className="text-sm text-slate-600 dark:text-slate-300">Need help? {[d.company.phone, d.company.email].filter(Boolean).join(' or ')}</p>}
        </div>
      )}
    </LogisticsPage>
  );
}

export default function Page() {
  return <Suspense fallback={null}><TrackPage /></Suspense>;
}
