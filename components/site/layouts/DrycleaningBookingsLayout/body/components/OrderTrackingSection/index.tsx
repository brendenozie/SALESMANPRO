'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { garmentProgress, type Progress } from '@/components/site/services/garmentProgress';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { apiError, formatDay } from '@/components/site/services/useServiceBooking';
import { CARD, FIELD, Heading, LINE, MUTED, PLAIN, SOLID, WRAP } from '../../../parts';

/** Where an order has got to, from the garment ticket staff move along at the counter. */
export default function OrderTrackingSection({ sectionContent }: { sectionContent?: any }) {
  const { store, page } = useBookingSite();
  const [ref, setRef] = useState('');
  const [phone, setPhone] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string; data: any }>({ busy: false, error: '', data: null });
  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    setState({ busy: true, error: '', data: null });
    try {
      const res = await fetch(`/api/services/bookings/public?${new URLSearchParams({ ref: ref.trim(), phone: phone.trim(), companyId: store.id || '' })}`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) throw new Error(apiError(body, 'We could not look that up. Please try again.'));
      setState({ busy: false, error: '', data: body.data });
    } catch (err: any) {
      setState({ busy: false, error: err.message, data: null });
    }
  };
  const { data } = state;
  const p: Progress | null = data ? garmentProgress(data.booking, data.jobCard) : null;
  return (
    <section id="track" className={`scroll-mt-24 py-14 sm:py-20 lg:py-28 ${PLAIN}`}>
      <div className={`grid items-start gap-10 lg:grid-cols-12 lg:gap-14 ${WRAP}`}>
        <div className="lg:col-span-5"><Heading name="tracking" label="Track an order" sectionContent={sectionContent} /></div>
        <div className={`p-6 sm:p-9 lg:col-span-7 ${CARD}`}>
          <form onSubmit={find} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="text-sm font-bold">Order reference<input required value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} placeholder="BK-12345678" autoComplete="off" className={`mt-2 ${FIELD}`} /></label>
            <label className="text-sm font-bold">Phone number<input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" autoComplete="tel" className={`mt-2 ${FIELD}`} /></label>
            <button type="submit" disabled={state.busy} className={SOLID}><MagnifyingGlassIcon className="h-5 w-5" aria-hidden /><EditableElement targetId="drycleaning.home.tracking.button" label="Track Button" inline defaultValue="Track">{(v) => <span>{state.busy ? 'Looking…' : v}</span>}</EditableElement></button>
          </form>
          <div aria-live="polite">
            {state.error && <p className="mt-5 rounded-xl bg-red-50 p-4 text-red-800 dark:bg-red-950 dark:text-red-200">{state.error}</p>}
            {data && p && (
              <div className={`mt-8 border-t pt-7 ${LINE}`}>
                <p className="text-xl font-extrabold">{p.closed || p.steps[p.at]}</p>
                <p className={`mt-1 ${MUTED}`}>{data.booking?.items?.length ? data.booking.items.filter((i: any) => i.marketplaceListingId).map((i: any) => `${i.quantity} x ${i.title}`).join(', ') : data.booking?.serviceName || data.jobCard?.serviceName}{data.booking?.bookingDate ? `. Booked for ${formatDay(data.booking.bookingDate)}, ${data.booking.startTime}.` : ''}{!p.closed && data.booking?.returnVisit ? ` ${data.booking.returnVisit.method === 'DELIVER' ? 'We bring it back' : 'Pick up'} ${formatDay(data.booking.returnVisit.date)}, ${data.booking.returnVisit.startTime}.` : data.jobCard?.estimatedReadyDate ? ` Expected ready ${formatDay(data.jobCard.estimatedReadyDate.slice(0, 10))}.` : ''}</p>
                {!p.closed && (
                  <ol className="mt-7 grid gap-3">
                    {p.steps.map((s, i) => (
                      <li key={s} aria-current={i === p.at ? 'step' : undefined} className={`flex items-center gap-4 ${i > p.at ? MUTED : 'font-bold'}`}><span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm ${i <= p.at ? 'bg-[color:var(--btn)] text-[color:var(--ink)]' : `border ${LINE}`}`}>{i < p.at ? <CheckIcon className="h-4 w-4 stroke-[3]" aria-hidden /> : i + 1}</span>{s}</li>
                    ))}
                  </ol>
                )}
                {data.token && <Link href={page('trackorder', { token: data.token })} className="mt-7 inline-block font-bold underline underline-offset-4">Open the full order</Link>}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
