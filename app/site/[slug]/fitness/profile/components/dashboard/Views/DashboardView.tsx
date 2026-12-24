'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import JoinDialog from '@/components/site/fitness/JoinDialog';
import { firstMethod, PayFields, PaymentProgress, type Method, type StartedPayment } from '@/components/site/fitness/Pay';
import { CARD, Dialog, ERROR, FIELD, formatDate, formatDay, formatMoney, formatTime, LABEL, MUTED, PRIMARY, SECONDARY, send, useGym, useStoreHref } from '@/components/site/fitness/ui';

const MEMBERSHIP: Record<string, string> = { ACTIVE: 'Active', RENEWAL_DUE: 'Renewal due', PENDING: 'Waiting for payment', SUSPENDED: 'Paused', EXPIRED: 'Ended', CANCELLED: 'Cancelled' };
const BOOKING: Record<string, string> = { CONFIRMED: 'Booked', PENDING: 'Waiting for the gym', WAITLISTED: 'On the waiting list', ATTENDED: 'You came', COMPLETED: 'You came', NO_SHOW: 'Missed', CANCELLED: 'Cancelled' };
const tone = (s: string) => (['ACTIVE', 'CONFIRMED', 'ATTENDED', 'COMPLETED'].includes(s) ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' : ['EXPIRED', 'CANCELLED', 'NO_SHOW'].includes(s) ? 'bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200' : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200');
const Tag = ({ status, words }: { status: string; words: Record<string, string> }) => <span className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${tone(status)}`}>{words[status] || status}</span>;

/** The code a member shows at the desk or types at the kiosk. Drawn here, so it is never sent anywhere. */
function EntryPass({ code }: { code: string }) {
  const [image, setImage] = useState('');
  useEffect(() => { QRCode.toDataURL(code, { width: 220, margin: 2 }).then(setImage, () => {}); }, [code]);
  return (
    <div className={`${CARD} text-center`}>
      <h2 className="text-lg font-black uppercase italic">Entry code</h2>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image && <img src={image} alt="" width={180} height={180} className="mx-auto my-3 rounded-xl" />}
      <p className="text-3xl font-black tabular-nums tracking-widest">{code}</p>
      <p className={`mt-2 text-sm ${MUTED}`}>Show this at the desk or type it at the kiosk.</p>
    </div>
  );
}

function BookingDialog({ slug, booking, action, methods, onClose, onDone }: { slug: string; booking: any; action: 'MOVE' | 'CANCEL' | 'PAY'; methods: { card: boolean; mpesa: boolean }; onClose: () => void; onDone: (message: string) => void }) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [method, setMethod] = useState<Method | null>(firstMethod(methods));
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [payment, setPayment] = useState<StartedPayment | null>(null);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await send(`/api/site/${encodeURIComponent(slug)}/fitness/bookings`, { bookingId: booking.id, action, ...(action === 'MOVE' ? { startTime: `${date}T${time}:00+03:00` } : {}), ...(action === 'PAY' ? { method, phone } : {}) }, 'PATCH');
      if (action === 'PAY') setPayment(r.data.payment);
      else onDone(r.message);
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <Dialog title={action === 'MOVE' ? 'Ask for another time' : action === 'CANCEL' ? 'Cancel this booking?' : 'Pay'} onClose={onClose}>
      {payment ? <PaymentProgress slug={slug} payment={payment} done="Thank you. It is in your payments." onRetry={() => setPayment(null)} /> : (
        <form onSubmit={go} className="space-y-4">
          <p>{booking.title}, {formatDay(booking.startTime)} {formatTime(booking.startTime)}</p>
          {action === 'MOVE' && <div className="grid grid-cols-2 gap-4"><label><span className={LABEL}>Day</span><input required type="date" min={new Date().toISOString().slice(0, 10)} value={date} onChange={(e) => setDate(e.target.value)} className={FIELD} /></label><label><span className={LABEL}>Start</span><input required type="time" value={time} onChange={(e) => setTime(e.target.value)} className={FIELD} /></label></div>}
          {action === 'PAY' && <PayFields methods={methods} method={method} setMethod={setMethod} phone={phone} setPhone={setPhone} />}
          {action === 'CANCEL' && <p className={MUTED}>Your place goes to someone else. A class credit comes back to you. If you have paid, the gym will contact you about the refund.</p>}
          {error && <p role="alert" className={ERROR}>{error}</p>}
          <button type="submit" disabled={busy || (action === 'PAY' && !method)} className={`${PRIMARY} w-full`}>{busy ? 'One moment…' : action === 'MOVE' ? 'Send request' : action === 'CANCEL' ? 'Cancel booking' : `Pay ${formatMoney(booking.currency, booking.balanceDue)}`}</button>
        </form>
      )}
    </Dialog>
  );
}

export default function DashboardView({ data, slug, onRefresh, openMessages }: { data: any; slug: string; onRefresh: () => void; openMessages: () => void }) {
  const href = useStoreHref(slug);
  const { gym } = useGym(slug);
  const [renewing, setRenewing] = useState<any>(null);
  const [acting, setActing] = useState<{ booking: any; action: 'MOVE' | 'CANCEL' | 'PAY' } | null>(null);
  const [note, setNote] = useState('');
  const methods = data.methods || { card: false, mpesa: false };
  const memberships: any[] = data.memberships || [];
  const current = memberships.filter((m) => !['CANCELLED', 'EXPIRED'].includes(m.status));
  const past = memberships.filter((m) => ['CANCELLED', 'EXPIRED'].includes(m.status));
  const now = Date.now();
  const bookings: any[] = data.bookings || [];
  const upcoming = bookings.filter((b) => new Date(b.endTime).getTime() > now && b.status !== 'CANCELLED').sort((a, b) => a.startTime.localeCompare(b.startTime));
  const earlier = bookings.filter((b) => !upcoming.includes(b)).slice(0, 10);
  const planOf = (m: any) => gym?.plans.find((p) => p.id === m.plan.id);

  return (
    <div className="space-y-12">
      {note && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">{note}</p>}
      <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
        <section aria-labelledby="my-memberships" className="space-y-4">
          <h2 id="my-memberships" className="text-2xl font-black uppercase italic tracking-tight">Membership</h2>
          {current.length === 0 && <div className={CARD}><p className="text-lg">You do not have a running membership.</p><a href={href('/fitness/memberships')} className={`${PRIMARY} mt-4`}>See memberships</a></div>}
          {current.map((m) => (
            <div key={m.id} className={CARD}>
              <div className="flex flex-wrap items-start justify-between gap-3"><h3 className="text-2xl font-black">{m.plan.name}</h3><Tag status={m.status} words={MEMBERSHIP} /></div>
              {m.status !== 'PENDING' && <p className="mt-2">{m.status === 'RENEWAL_DUE' ? `Ended ${formatDate(m.endDate)}. Renew before ${formatDate(m.gracePeriodEndsAt)} to keep coming.` : `Until ${formatDate(m.endDate)}`}{m.remainingCredits !== null ? `. ${m.remainingCredits} classes left` : ''}</p>}
              {m.money?.balanceDue > 0 && <p className="mt-1 font-bold">{formatMoney(data.currency, m.money.balanceDue)} is still due. Pay at the desk.</p>}
              {m.autoRenew && <p className={`mt-1 text-sm ${MUTED}`}>We will ask you to renew by M-Pesa when it ends.</p>}
              <div className="mt-5 flex flex-wrap gap-3">
                {planOf(m) && m.status !== 'SUSPENDED' && planOf(m)!.price > 0 && <button type="button" onClick={() => setRenewing(planOf(m))} className={PRIMARY}>{m.status === 'PENDING' ? 'Pay and start' : 'Renew'}</button>}
                {m.status !== 'PENDING' && <button type="button" onClick={async () => { try { const r = await send(`/api/site/${encodeURIComponent(slug)}/me/fitness/membership`, { membershipId: m.id, autoRenew: !m.autoRenew }); setNote(r.message); onRefresh(); } catch (err: any) { setNote(err.message); } }} className={SECONDARY}>{m.autoRenew ? 'Stop renewal requests' : 'Remind me to renew by M-Pesa'}</button>}
                <button type="button" onClick={openMessages} className={SECONDARY}>Pause, change or cancel</button>
              </div>
            </div>
          ))}
          {past.length > 0 && <details><summary className="cursor-pointer font-bold">Earlier memberships ({past.length})</summary><ul className="mt-3 space-y-2">{past.map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 py-3 dark:border-neutral-800"><span>{m.plan.name}, {formatDate(m.startDate)} to {formatDate(m.endDate)}</span><span className="flex items-center gap-3"><Tag status={m.status} words={MEMBERSHIP} />{planOf(m) && <button type="button" onClick={() => setRenewing(planOf(m))} className="font-bold underline underline-offset-4">Start again</button>}</span></li>)}</ul></details>}
        </section>
        {data.consumer?.loginCode && <EntryPass code={data.consumer.loginCode} />}
      </div>

      <section aria-labelledby="my-bookings" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3"><h2 id="my-bookings" className="text-2xl font-black uppercase italic tracking-tight">Coming up</h2><div className="flex gap-3"><a href={href('/fitness/classes')} className="font-bold underline underline-offset-4">Book a class</a><a href={href('/fitness/trainers')} className="font-bold underline underline-offset-4">Book a trainer</a></div></div>
        {upcoming.length === 0 && <p className={MUTED}>Nothing is booked.</p>}
        <ul className="divide-y divide-neutral-200 border-y border-neutral-200 empty:hidden dark:divide-neutral-800 dark:border-neutral-800">
          {upcoming.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
              <div>
                <p className="text-lg font-bold">{b.title}</p>
                <p className={MUTED}>{[`${formatDay(b.startTime)} ${formatTime(b.startTime)}`, b.educator?.user?.name, b.location?.name].filter(Boolean).join(', ')}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2"><Tag status={b.status} words={b.awaitingPayment ? { ...BOOKING, PENDING: 'Waiting for payment' } : BOOKING} />{b.balanceDue > 0 && b.status !== 'WAITLISTED' && <span className="font-bold">{formatMoney(b.currency, b.balanceDue)} due{b.awaitingPayment ? ` by ${formatTime(b.holdExpiresAt)}` : ''}</span>}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                {b.balanceDue > 0 && (b.awaitingPayment || b.status === 'CONFIRMED') && <button type="button" onClick={() => setActing({ booking: b, action: 'PAY' })} className={PRIMARY}>Pay</button>}
                {!b.isClass && new Date(b.startTime).getTime() > now && <button type="button" onClick={() => setActing({ booking: b, action: 'MOVE' })} className={SECONDARY}>Move</button>}
                {new Date(b.startTime).getTime() > now && <button type="button" onClick={() => setActing({ booking: b, action: 'CANCEL' })} className={SECONDARY}>Cancel</button>}
              </div>
            </li>
          ))}
        </ul>
        {earlier.length > 0 && <details><summary className="cursor-pointer font-bold">Earlier bookings</summary><ul className="mt-3 space-y-2">{earlier.map((b) => <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 py-3 dark:border-neutral-800"><span>{b.title}, {formatDay(b.startTime)}</span><Tag status={b.status} words={BOOKING} /></li>)}</ul></details>}
      </section>

      {(data.checkIns || []).length > 0 && <section aria-labelledby="my-visits"><h2 id="my-visits" className="mb-3 text-2xl font-black uppercase italic tracking-tight">Last visits</h2><ul className="space-y-1">{data.checkIns.slice(0, 6).map((c: any) => <li key={c.id}>{formatDay(c.checkInTime)} {formatTime(c.checkInTime)}{c.location?.name ? `, ${c.location.name}` : ''}</li>)}</ul></section>}

      {renewing && <JoinDialog slug={slug} plan={renewing} methods={methods} onClose={() => { setRenewing(null); onRefresh(); }} />}
      {acting && <BookingDialog slug={slug} booking={acting.booking} action={acting.action} methods={methods} onClose={() => { setActing(null); onRefresh(); }} onDone={(message) => { setNote(message); setActing(null); onRefresh(); }} />}
    </div>
  );
}
