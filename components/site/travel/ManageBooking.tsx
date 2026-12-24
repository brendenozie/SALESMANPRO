'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatDay, formatMoney, useStoreHref } from '@/components/site/layouts/TravelLayout/shared';
import type { CustomerBooking } from '@/lib/travel/publicTravel';
import { CARD, ERROR, FIELD, LABEL, PRIMARY, SECONDARY, send } from './ui';

type Booking = CustomerBooking & Record<string, any>;
type Methods = { card: boolean; mpesa: boolean };

export function statusOf(b: Booking): { label: string; tone: string; text: string } {
  const amber = 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200';
  const green = 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200';
  if (b.status === 'CANCELLED') return { label: 'Cancelled', tone: 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200', text: b.refundPending > 0 ? `${formatMoney(b.currency, b.refundPending)} was paid. The business will contact you about the refund.` : b.cancellationReason || '' };
  if (b.status === 'COMPLETED') return { label: 'Completed', tone: green, text: 'Thank you for travelling with us.' };
  if (b.status === 'NO_SHOW') return { label: 'Missed', tone: amber, text: '' };
  if (b.status === 'CONFIRMED') {
    if (b.departure?.status === 'IN_PROGRESS') return { label: 'On the way', tone: green, text: 'Your trip has started.' };
    return { label: 'Confirmed', tone: green, text: b.balanceDue > 0 ? `${formatMoney(b.currency, b.balanceDue)} is still to be paid.` : 'Your places are booked and paid for.' };
  }
  if (b.payable) return { label: 'Waiting for payment', tone: amber, text: `Your places are kept until ${new Date(b.holdExpiresAt!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` };
  return { label: 'Waiting for confirmation', tone: amber, text: 'We are checking your request and will message you.' };
}

/** One booking, with everything its customer may do. Opened with its signed link. */
export default function ManageBooking({ slug, token, watch, problem }: { slug: string; token: string; watch?: boolean; problem?: string }) {
  const api = `/api/site/${encodeURIComponent(slug)}/travel/bookings/manage`;
  const href = useStoreHref(slug);
  const [b, setB] = useState<Booking | null>(null);
  const [methods, setMethods] = useState<Methods>({ card: false, mpesa: false });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(problem || '');
  const [busy, setBusy] = useState('');
  const [phone, setPhone] = useState('');
  const [option, setOption] = useState<'DEPOSIT' | 'BALANCE'>('BALANCE');
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const refresh = useCallback(() => send(`${api}?token=${encodeURIComponent(token)}`).then((r) => { setB(r.data); setMethods(r.methods); return r.data as Booking; }), [api, token]);
  useEffect(() => { refresh().catch((err) => setError(err.message)); }, [refresh]);

  // While a phone prompt is unanswered, look for the result.
  const prompt = b?.payments?.find((p: any) => p.status === 'PENDING' && Date.now() - new Date(p.at).getTime() < 120_000);
  const waiting = Boolean(prompt) || Boolean(watch && b?.payable && !problem && b.payments.length === 0);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => refresh().catch(() => {}), 4000);
    return () => clearInterval(timer);
  }, [waiting, refresh]);

  const act = async (name: string, body: Record<string, unknown>, done?: string) => {
    setBusy(name);
    setNotice('');
    setError('');
    try {
      const r = await send(api, { action: name, token, ...body });
      if (r.payment?.authorizationUrl) return void window.location.assign(r.payment.authorizationUrl);
      setB(r.data);
      setNotice(r.payment?.message || done || '');
      return true;
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  if (!b) return <div className={CARD}>{error ? <p role="alert" className={ERROR}>{error}</p> : <p className="text-slate-600 dark:text-slate-300">Loading your booking…</p>}</div>;
  const state = statusOf(b);
  const failed = !prompt && b.payments.some((p: any) => p.status === 'FAILED') && b.payable;
  const heading = 'font-serif text-xl font-bold text-slate-900 dark:text-white';
  const itinerary: any[] = Array.isArray(b.tourPackage?.itinerary) ? b.tourPackage!.itinerary as any[] : [];
  return (
    <div className="space-y-6">
      <section className={CARD}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-sm text-slate-500 dark:text-slate-400">{b.bookingRef}</p>
            <h2 className="font-serif text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">{b.title}</h2>
          </div>
          <span className={`rounded-full px-4 py-1.5 text-sm font-bold ${state.tone}`}>{state.label}</span>
        </div>
        {state.text && <p className="mt-3 text-slate-700 dark:text-slate-200">{state.text}</p>}
        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
          <Fact label="Dates" value={b.startDate ? `${formatDay(b.startDate)}${b.endDate && formatDay(b.endDate) !== formatDay(b.startDate) ? ` to ${formatDay(b.endDate)}` : ''}` : 'To be agreed'} />
          <Fact label="Travellers" value={`${b.adultsCount} ${b.adultsCount === 1 ? 'adult' : 'adults'}${b.childrenCount ? `, ${b.childrenCount} ${b.childrenCount === 1 ? 'child' : 'children'}` : ''}`} />
          {b.tourPackage?.departureLocation && <Fact label="Departure point" value={b.tourPackage.departureLocation} />}
          {b.departure?.guideName && <Fact label="Your guide" value={b.departure.guideName} />}
          <Fact label="Price" value={formatMoney(b.currency, b.totalPrice)} />
          <Fact label="Paid" value={`${formatMoney(b.currency, b.amountPaid)}${b.refundAmount > 0 ? `, ${formatMoney(b.currency, b.refundAmount)} refunded` : ''}`} />
        </dl>
        {notice && <p role="status" className="mt-5 rounded-xl bg-indigo-50 px-4 py-3 font-medium text-indigo-900 dark:bg-indigo-950 dark:text-indigo-100">{notice}</p>}
        {error && <p role="alert" className={`${ERROR} mt-5`}>{error}</p>}
        <button type="button" onClick={() => window.print()} className={`${SECONDARY} mt-6 print:hidden`}>Print or save</button>
      </section>

      {b.payable && (
        <section className={`${CARD} print:hidden`}>
          <h3 className={heading}>Pay</h3>
          {prompt ? (
            <p role="status" className="mt-3 text-slate-700 dark:text-slate-200">Check your phone and enter your M-Pesa PIN. This page updates by itself.</p>
          ) : !methods.card && !(methods.mpesa && b.currency === 'KES') ? (
            <p className="mt-3 text-slate-700 dark:text-slate-200">This business takes payment directly. Write to them below and they will tell you how to pay.</p>
          ) : (
            <div className="mt-4 space-y-4">
              {failed && <p className="text-slate-700 dark:text-slate-200">The last payment did not go through. You can try again.</p>}
              {b.payable.deposit && (
                <label className="block"><span className={LABEL}>Amount</span>
                  <select value={option} onChange={(e) => setOption(e.target.value as any)} className={FIELD}><option value="BALANCE">All of it, {formatMoney(b.currency, b.payable.balance)}</option><option value="DEPOSIT">Deposit, {formatMoney(b.currency, b.payable.deposit)}</option></select>
                </label>
              )}
              {methods.mpesa && b.currency === 'KES' && <label className="block"><span className={LABEL}>M-Pesa number (leave empty to use the one on the booking)</span><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" className={FIELD} /></label>}
              <div className="flex flex-wrap gap-3">
                {methods.mpesa && b.currency === 'KES' && <button type="button" disabled={Boolean(busy)} onClick={() => act('PAY', { method: 'MPESA', option, phone: phone || null })} className={PRIMARY}>{busy === 'PAY' ? 'One moment…' : `Pay ${formatMoney(b.currency, option === 'DEPOSIT' && b.payable.deposit ? b.payable.deposit : b.payable.balance)} with M-Pesa`}</button>}
                {methods.card && <button type="button" disabled={Boolean(busy)} onClick={() => act('PAY', { method: 'PAYSTACK', option })} className={methods.mpesa && b.currency === 'KES' ? SECONDARY : PRIMARY}>Pay by card</button>}
              </div>
            </div>
          )}
        </section>
      )}

      {b.canReview && <ReviewForm slug={slug} packageId={b.tourPackage?.id} />}

      {b.status !== 'CANCELLED' && itinerary.length > 0 && (
        <section className={CARD}>
          <h3 className={heading}>Your itinerary</h3>
          <ol className="mt-4 space-y-4">{itinerary.map((d, i) => <li key={i}><p className="font-semibold text-slate-900 dark:text-white">Day {d.day || i + 1}{d.title ? `: ${d.title}` : ''}</p>{d.description && <p className="text-slate-600 dark:text-slate-300">{d.description}</p>}</li>)}</ol>
        </section>
      )}

      <section className={`${CARD} print:hidden`}>
        <h3 className={heading}>Messages</h3>
        <ul className="mt-4 space-y-3">
          {b.messages.map((m: any, i: number) => (
            <li key={i} className={`rounded-2xl p-4 text-sm ${m.from === 'STORE' ? 'mr-6 bg-slate-100 dark:bg-slate-800' : 'ml-6 bg-indigo-100 dark:bg-indigo-950'}`}>
              <p className="whitespace-pre-line text-slate-900 dark:text-slate-100">{m.text}</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{m.from === 'STORE' ? 'From the business' : 'From you'}, {new Date(m.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</p>
            </li>
          ))}
        </ul>
        <form className="mt-4 space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await act('MESSAGE', { message }, 'Your message is with the business.')) setMessage(''); }}>
          <label className="block"><span className={LABEL}>Ask a question or request a change</span><textarea required minLength={2} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className={FIELD} /></label>
          <button type="submit" disabled={Boolean(busy)} className={SECONDARY}>{busy === 'MESSAGE' ? 'Sending…' : 'Send'}</button>
        </form>
      </section>

      {b.canCancel && (
        <section className={`${CARD} print:hidden`}>
          <h3 className={heading}>Cancel</h3>
          <p className="mt-2 whitespace-pre-line text-slate-600 dark:text-slate-300">{b.tourPackage?.cancellationPolicy || 'Ask the business about its refund policy before you cancel.'}</p>
          {cancelling ? (
            <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); act('CANCEL', { reason }, 'Your booking is cancelled.').then(() => setCancelling(false)); }}>
              <label className="block"><span className={LABEL}>Why are you cancelling? (optional)</span><input value={reason} onChange={(e) => setReason(e.target.value)} className={FIELD} /></label>
              <div className="flex flex-wrap gap-3">
                <button type="submit" disabled={Boolean(busy)} className="rounded-xl bg-rose-600 px-6 py-3 font-bold text-white hover:bg-rose-700 disabled:opacity-60">{busy === 'CANCEL' ? 'Cancelling…' : 'Cancel this booking'}</button>
                <button type="button" onClick={() => setCancelling(false)} className={SECONDARY}>Keep it</button>
              </div>
            </form>
          ) : <button type="button" onClick={() => setCancelling(true)} className={`${SECONDARY} mt-4`}>Cancel this booking</button>}
        </section>
      )}
      <p className="print:hidden"><a href={href('/travel/listings')} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">See more trips</a></p>
    </div>
  );
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div><dt className="text-slate-500 dark:text-slate-400">{label}</dt><dd className="font-semibold text-slate-900 dark:text-white">{value}</dd></div>
);

export function ReviewForm({ slug, packageId, onDone }: { slug: string; packageId?: string; onDone?: (review: any) => void }) {
  const [form, setForm] = useState({ rating: 5, title: '', body: '' });
  const [state, setState] = useState<{ busy?: boolean; done?: boolean; error?: string }>({});
  if (!packageId) return null;
  if (state.done) return <section className={CARD}><p role="status" className="font-semibold text-slate-900 dark:text-white">Thank you. Your review is published.</p></section>;
  return (
    <form
      className={`${CARD} space-y-4 print:hidden`}
      onSubmit={async (e) => {
        e.preventDefault();
        setState({ busy: true });
        try {
          const r = await send(`/api/site/${encodeURIComponent(slug)}/travel/reviews`, { tourPackageId: packageId, ...form });
          setState({ done: true });
          onDone?.(r.data);
        } catch (err: any) {
          setState({ error: err.message });
        }
      }}
    >
      <h3 className="font-serif text-xl font-bold text-slate-900 dark:text-white">How was your trip?</h3>
      <label className="block"><span className={LABEL}>Rating</span><select value={form.rating} onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })} className={FIELD}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'star' : 'stars'}</option>)}</select></label>
      <label className="block"><span className={LABEL}>Your review</span><textarea required minLength={5} rows={3} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className={FIELD} /></label>
      <p className="text-sm text-slate-600 dark:text-slate-300">Sign in with the account you booked with, so readers know the review is real.</p>
      {state.error && <p role="alert" className={ERROR}>{state.error}</p>}
      <button type="submit" disabled={state.busy} className={PRIMARY}>{state.busy ? 'Publishing…' : 'Publish review'}</button>
    </form>
  );
}
