'use client';

import React, { useState } from 'react';
import { CheckBadgeIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { quotesOf, Stars } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { CARD, Heading, LINE, MUTED, PLAIN, WRAP } from '../../../parts';

/** Notes from customers, two at a time, each with what they had cleaned. */
export default function TestimonialsSection({ testimonials, sectionContent }: { testimonials?: any[] | null; sectionContent?: any }) {
  const { info, store, editing } = useBookingSite();
  const quotes = quotesOf(info.reviews.latest, testimonials?.length ? testimonials : store.testimonials);
  const [at, setAt] = useState(0);
  if (!quotes.length && !editing) return null;
  const n = quotes.length;
  const shown = [...new Set([at % n, (at + 1) % n])].map((i) => quotes[i]).filter(Boolean);
  return (
    <section id="testimonials" className={`scroll-mt-24 py-14 sm:py-20 lg:py-28 ${PLAIN}`}>
      <div className={WRAP}>
        <div className="mb-12 flex flex-wrap items-end justify-between gap-8">
          <Heading name="testimonials" label="Reviews" sectionContent={sectionContent} />
          {n > 2 && <div className="flex gap-3">{([['Previous review', -1, ChevronLeftIcon], ['Next review', 1, ChevronRightIcon]] as const).map(([label, by, Icon]) => <button key={label} type="button" aria-label={label} onClick={() => setAt((at + by + n) % n)} className={`flex h-14 w-14 items-center justify-center rounded-2xl border ${by > 0 ? 'border-transparent bg-[color:var(--btn)] text-[color:var(--ink)]' : LINE}`}><Icon className="h-6 w-6" /></button>)}</div>}
        </div>
        {!n && <p className={`rounded-3xl border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Customer reviews appear here after completed orders.</p>}
        <div className="grid gap-6 lg:grid-cols-2" aria-live="polite">
          {shown.map((q) => {
            const own = q.own !== undefined ? `home.testimonials.items.${q.own}` : '';
            const words = 'mt-6 text-2xl font-semibold leading-snug tracking-tight';
            return (
              <figure key={q.id} className={`flex flex-col justify-between p-8 sm:p-10 ${CARD}`}>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">{q.rating ? <Stars value={q.rating} className="h-5 w-5" /> : <span />}{!own && <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-4 py-1.5 text-sm font-bold dark:bg-slate-800"><CheckBadgeIcon className="h-5 w-5 text-[color:var(--accent)]" aria-hidden />{q.note.replace(/^Booked /, '')}</span>}</div>
                  {own ? <EditableElement targetId={`${own}.quote`} label="Quote" type="textarea" defaultValue={q.quote}>{(v) => <blockquote className={words}>“{v}”</blockquote>}</EditableElement> : <blockquote className={words}>“{q.quote}”</blockquote>}
                </div>
                <figcaption className={`mt-8 flex items-center gap-4 border-t pt-6 ${LINE}`}>
                  {own ? <EditableElement targetId={`${own}.avatar`} label="Quote Photo" type="image" defaultValue={q.image || ''}>{(v) => (v ? <img src={v} alt="" loading="lazy" className="h-14 w-14 rounded-2xl object-cover" /> : null)}</EditableElement> : null}
                  <span>{own ? <EditableElement targetId={`${own}.authorName`} label="Quote Name" defaultValue={q.name}>{(v) => <b className="block text-lg">{v}</b>}</EditableElement> : <b className="block text-lg">{q.name}</b>}{own ? <EditableElement targetId={`${own}.role`} label="Quote Role" defaultValue={q.note}>{(v) => (v ? <span className={MUTED}>{v}</span> : null)}</EditableElement> : <span className={MUTED}>Verified order</span>}</span>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}
