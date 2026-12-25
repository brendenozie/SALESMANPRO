'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useStoreUrl } from '@/components/site/services/useServiceBooking';
import { card, field, Good, label, LogisticsPage, Problem, quiet, solid, useBrand } from '@/components/site/logistics/ui';
import { money } from '@/lib/logistics/shipmentView';

function CheckoutPage() {
  const query = useSearchParams();
  const { slug, primary } = useBrand();
  const storeUrl = useStoreUrl();
  const tracking = (query.get('tracking') || '').trim();
  const token = query.get('token') || '';
  const [d, setD] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(query.get('payment') === 'failed' ? 'The payment did not go through. Nothing was charged. You can try again.' : null);
  const [notice, setNotice] = useState<string | null>(null);
  const [method, setMethod] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const track = storeUrl('/logistics/trackorder', { tracking, ...(token ? { token } : {}) });

  const load = useCallback(async () => {
    if (!tracking || !slug) return;
    try {
      const res = await fetch(`/api/logistics/track/${encodeURIComponent(tracking)}?${new URLSearchParams({ companySlug: slug, ...(token ? { token } : {}) })}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setD(json.data);
      setMethod((m) => m || json.data.payment?.online?.[0] || (json.data.payment?.onDelivery ? 'CASH_ON_DELIVERY' : ''));
    } catch (e: any) { setError(e.message || 'We could not load your booking'); }
  }, [slug, tracking, token]);
  useEffect(() => { load(); }, [load]);

  // While the customer enters their PIN, the page asks the payment service, not the customer.
  useEffect(() => {
    if (!waiting) return;
    let tries = 0;
    const t = setInterval(async () => {
      tries++;
      const json = await fetch(`/api/logistics/pay/verify?provider=mpesa&reference=${encodeURIComponent(tracking)}`).then((r) => r.json()).catch(() => null);
      if (json?.paid) { setWaiting(false); setNotice('Payment received. Your booking is confirmed.'); load(); }
      else if (tries >= 24) { setWaiting(false); setError('We have not received your payment yet. If money left your account, your booking confirms itself as soon as M-Pesa tells us.'); }
    }, 5000);
    return () => clearInterval(t);
  }, [waiting, tracking, load]);

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    try {
      const res = await fetch('/api/logistics/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trackingNumber: tracking, method, phoneNumber: phone, email, token }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'The payment could not be started');
      if (json.authorizationUrl) { window.location.assign(json.authorizationUrl); return; }
      setNotice(json.message);
      if (json.method === 'MPESA') setWaiting(true); else load();
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  if (!tracking) return <LogisticsPage id="checkout" title="Payment"><div className={`${card} p-7`}><p>Book a delivery first, and you can pay for it here.</p><Link href={storeUrl('/logistics/book')} className={`${solid} mt-5`} style={{ backgroundColor: primary }}>Book a delivery</Link></div></LogisticsPage>;
  const price = d?.price;
  const open = price && !price.paid && !price.refunded && !['delivered', 'cancelled', 'returned'].includes(d.bucket);
  const options = [...(d?.payment?.online || []), ...(d?.payment?.onDelivery && d?.status === 'PENDING_PAYMENT' ? ['CASH_ON_DELIVERY'] : [])] as string[];

  return (
    <LogisticsPage id="checkout" title="Payment">
      <div className="space-y-4" aria-live="polite"><Problem>{error}</Problem><Good>{notice}</Good></div>
      {d && !d.isOwner && <div className={`${card} mt-4 p-7`}><p>To pay for {d.trackingNumber}, open the link in the message we sent you, or look it up with your phone number.</p><Link href={track} className={`${quiet} mt-5`}>Look up my booking</Link></div>}
      {price && (
        <div className={`${card} mt-4 p-6 sm:p-8`}>
          <p className="font-mono text-sm font-bold">{d.trackingNumber}</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{d.pickupAddress} to {d.deliveryAddress}</p>
          <dl className="mt-5 space-y-2 text-sm">{price.lines.map((l: any) => <div key={l.label} className="flex justify-between text-slate-600 dark:text-slate-300"><dt>{l.label}</dt><dd className="tabular-nums">{money(l.amount, price.currency)}</dd></div>)}</dl>
          <p className="mt-4 flex items-baseline justify-between border-t border-slate-200 pt-4 dark:border-slate-700"><span className="font-bold">Total</span><span className="text-3xl font-black tabular-nums">{money(price.total, price.currency)}</span></p>
          {price.paid ? <Good>Paid. Thank you.</Good> : open && options.length > 0 && d.status !== 'REQUESTED' && d.status !== 'QUOTED' ? (
            <form onSubmit={pay} className="mt-6 space-y-4">
              <fieldset disabled={waiting} className="grid gap-2 sm:grid-cols-3">
                <legend className={label}>How will you pay?</legend>
                {options.map((m) => <label key={m} className={`cursor-pointer rounded-2xl border-2 p-4 text-center text-sm font-bold ${method === m ? '' : 'border-slate-200 dark:border-slate-700'}`} style={method === m ? { borderColor: primary } : undefined}><input type="radio" name="method" className="sr-only" checked={method === m} onChange={() => setMethod(m)} />{m === 'MPESA' ? 'M-Pesa' : m === 'PAYSTACK' ? 'Card' : 'On delivery'}</label>)}
              </fieldset>
              {method === 'MPESA' && <div><label className={label} htmlFor="c-phone">M-Pesa phone number</label><input id="c-phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" className={field} /></div>}
              {method === 'PAYSTACK' && <div><label className={label} htmlFor="c-email">Email for your receipt</label><input id="c-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} /></div>}
              <button disabled={busy || waiting || !method} className={`${solid} w-full`} style={{ backgroundColor: primary }}>{waiting ? 'Waiting for your PIN…' : busy ? 'One moment…' : method === 'CASH_ON_DELIVERY' ? 'Confirm, pay on delivery' : `Pay ${money(price.total, price.currency)}`}</button>
            </form>
          ) : open ? <p className="mt-5 text-sm">There is nothing to pay online for this booking right now.</p> : null}
          <Link href={track} className={`${quiet} mt-4 w-full`}>Follow this shipment</Link>
        </div>
      )}
      {!d && !error && <p className="mt-6 text-sm text-slate-600 dark:text-slate-300">Loading your booking…</p>}
    </LogisticsPage>
  );
}

export default function Page() {
  return <Suspense fallback={null}><CheckoutPage /></Suspense>;
}
