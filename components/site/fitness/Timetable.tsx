'use client';

import React, { useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import type { PublicClass } from '@/lib/fitness/publicFitness';
import { Dialog, ERROR, FIELD, formatDay, formatMoney, formatTime, goToSignIn, LABEL, MUTED, PRIMARY, SECONDARY, send, useStoreHref } from './ui';
import { firstMethod, PayFields, PaymentProgress, type Method, type StartedPayment } from './Pay';

const places = (c: PublicClass) => (c.isFull ? 'Full, waiting list open' : c.spotsLeft <= 5 ? `${c.spotsLeft} ${c.spotsLeft === 1 ? 'place' : 'places'} left` : `${c.spotsLeft} places`);

function BookDialog({ slug, cls, methods, onClose, onBooked }: { slug: string; cls: PublicClass; methods: { card: boolean; mpesa: boolean }; onClose: () => void; onBooked: () => void }) {
  const { status } = useSession();
  const href = useStoreHref(slug);
  const [method, setMethod] = useState<Method | null>(firstMethod(methods));
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // First ask for the place: a member's plan may cover it, and then there is nothing to pay.
  const [result, setResult] = useState<any>(null);
  const [payment, setPayment] = useState<StartedPayment | null>(null);
  const book = async (withPayment: boolean) => {
    setBusy(true);
    setError('');
    try {
      const r = await send(`/api/site/${encodeURIComponent(slug)}/fitness/schedules`, { classScheduleId: cls.id, ...(withPayment ? { method, phone } : {}) });
      setResult(r);
      if (r.data.payment) setPayment(r.data.payment);
      else if (r.data.paymentProblem) setError(r.data.paymentProblem);
      onBooked();
    } catch (err: any) {
      if (err.status === 401) return goToSignIn();
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const settled = result && !result.data.needsPayment;
  return (
    <Dialog title={cls.title} onClose={onClose}>
      <p className={MUTED}>{formatDay(cls.startTime)}, {formatTime(cls.startTime)} to {formatTime(cls.endTime)}{cls.trainer ? `, with ${cls.trainer.name}` : ''}{cls.location ? `, ${cls.location.name}` : ''}</p>
      {cls.description && !result && <p className="mt-3">{cls.description}</p>}
      <div className="mt-5 space-y-4">
        {payment ? <PaymentProgress slug={slug} payment={payment} done="You are booked. We will remind you the day before." onRetry={() => setPayment(null)} />
          : settled ? <div role="status" className="space-y-4"><p className="text-lg font-bold">{result.message}</p><a href={href('/fitness/profile')} className={PRIMARY}>See my bookings</a></div>
            : result ? (
              <form onSubmit={(e) => { e.preventDefault(); void book(true); }} className="space-y-4">
                <p role="status">Your place is held for 30 minutes. Pay {formatMoney(cls.currency, cls.price)} to confirm it.</p>
                <PayFields methods={methods} method={method} setMethod={setMethod} phone={phone} setPhone={setPhone} />
                {error && <p role="alert" className={ERROR}>{error}</p>}
                <button type="submit" disabled={busy || !method} className={`${PRIMARY} w-full`}>{busy ? 'One moment…' : `Pay ${formatMoney(cls.currency, cls.price)}`}</button>
              </form>
            ) : (
              <>
                <p>{cls.price > 0 ? `${formatMoney(cls.currency, cls.price)}, or included in a membership with classes.` : 'Included in memberships with classes.'} {places(cls)}.</p>
                {error && <p role="alert" className={ERROR}>{error}</p>}
                <div className="flex flex-wrap gap-3">
                  {status === 'authenticated'
                    ? <button type="button" disabled={busy} onClick={() => void book(false)} className={PRIMARY}>{busy ? 'One moment…' : cls.isFull ? 'Join the waiting list' : 'Book my place'}</button>
                    : <button type="button" onClick={() => goToSignIn()} className={PRIMARY}>Sign in to book</button>}
                  <a href={href('/fitness/memberships')} className={SECONDARY}>See memberships</a>
                </div>
              </>
            )}
      </div>
    </Dialog>
  );
}

/** Classes by day. With `filters`, people can narrow them down. */
export default function Timetable({ slug, classes, methods, filters, limit, query = '', onBooked }: { slug: string; classes: PublicClass[]; methods: { card: boolean; mpesa: boolean }; filters?: boolean; limit?: number; query?: string; onBooked?: () => void }) {
  const [text, setText] = useState(query);
  const [trainer, setTrainer] = useState('');
  const [branch, setBranch] = useState('');
  const [chosen, setChosen] = useState<PublicClass | null>(null);
  const trainers = useMemo(() => [...new Map(classes.filter((c) => c.trainer).map((c) => [c.trainer!.id, c.trainer!.name])).entries()], [classes]);
  const branches = useMemo(() => [...new Map(classes.filter((c) => c.location).map((c) => [c.location!.id, c.location!.name])).entries()], [classes]);
  const days = useMemo(() => {
    const q = text.trim().toLowerCase();
    const shown = classes.filter((c) => (!q || `${c.title} ${c.description || ''} ${c.trainer?.name || ''}`.toLowerCase().includes(q)) && (!trainer || c.trainer?.id === trainer) && (!branch || c.location?.id === branch));
    const map = new Map<string, PublicClass[]>();
    for (const c of limit ? shown.slice(0, limit) : shown) map.set(formatDay(c.startTime), [...(map.get(formatDay(c.startTime)) || []), c]);
    return [...map.entries()];
  }, [classes, text, trainer, branch, limit]);
  return (
    <>
      {filters && (
        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <label><span className={LABEL}>Search</span><input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Class or trainer" className={FIELD} /></label>
          {trainers.length > 1 && <label><span className={LABEL}>Trainer</span><select value={trainer} onChange={(e) => setTrainer(e.target.value)} className={FIELD}><option value="">Everyone</option>{trainers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
          {branches.length > 1 && <label><span className={LABEL}>Branch</span><select value={branch} onChange={(e) => setBranch(e.target.value)} className={FIELD}><option value="">All branches</option>{branches.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
        </div>
      )}
      {days.length === 0 && <p className={`${MUTED} text-lg`}>{classes.length ? 'No classes match. Try another search.' : 'No classes are planned right now.'}</p>}
      <div className="space-y-10">
        {days.map(([day, list]) => (
          <div key={day}>
            <h3 className="mb-3 text-lg font-black uppercase italic tracking-tight">{day}</h3>
            <ul className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
              {list.map((c) => (
                <li key={c.id} className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-3 py-5 sm:grid-cols-[7rem_1fr_auto]">
                  <p className="text-lg font-black tabular-nums">{formatTime(c.startTime)}<span className="block text-sm font-medium text-neutral-500 dark:text-neutral-400">to {formatTime(c.endTime)}</span></p>
                  <div>
                    <p className="text-lg font-bold">{c.title}</p>
                    <p className={MUTED}>{[c.trainer?.name, c.location?.name, c.price > 0 ? formatMoney(c.currency, c.price) : null].filter(Boolean).join(', ')}</p>
                    <p className={`text-sm font-semibold ${c.isFull ? 'text-rose-700 dark:text-rose-300' : 'text-neutral-700 dark:text-neutral-200'}`}>{places(c)}</p>
                  </div>
                  <button type="button" onClick={() => setChosen(c)} aria-label={`${c.isFull ? 'Join the waiting list for' : 'Book'} ${c.title}, ${day} ${formatTime(c.startTime)}`} className={`${c.isFull ? SECONDARY : PRIMARY} col-span-2 sm:col-span-1`}>{c.isFull ? 'Waiting list' : 'Book'}</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {chosen && <BookDialog slug={slug} cls={chosen} methods={methods} onClose={() => setChosen(null)} onBooked={() => onBooked?.()} />}
    </>
  );
}
