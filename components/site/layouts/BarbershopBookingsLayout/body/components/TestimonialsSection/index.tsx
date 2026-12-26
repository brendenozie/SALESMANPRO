'use client';

import React, { useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { quotesOf, Stars } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { Heading, LINE, MUTED, PAGE, WRAP } from '../../../parts';

/** One large quote and the next one waiting beside it. Real customers only. */
export default function TestimonialsSection({ testimonials, sectionContent }: { testimonials?: any[] | null; sectionContent?: any }) {
  const { info, store, editing } = useBookingSite();
  const quotes = quotesOf(info.reviews.latest, testimonials?.length ? testimonials : store.testimonials);
  const [at, setAt] = useState(0);
  if (!quotes.length && !editing) return null;
  const n = quotes.length;
  const shown = [...new Set([at % n, (at + 1) % n])].map((i) => quotes[i]).filter(Boolean);
  const arrow = 'flex h-14 w-14 items-center justify-center rounded-full transition active:scale-95 sm:h-16 sm:w-16';
  return (
    <section id="testimonials" className={`relative scroll-mt-20 overflow-hidden py-14 sm:py-20 lg:py-28 ${PAGE}`}>
      <div aria-hidden className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-gradient-to-l from-[color:var(--brand)] to-transparent opacity-[0.07]" />
      <div className={`relative ${WRAP}`}>
        <div className="mb-14 flex flex-wrap items-end justify-between gap-8">
          <Heading name="testimonials" label="Reviews" sectionContent={sectionContent} />
          {n > 2 && (
            <div className="flex gap-4">
              <button type="button" onClick={() => setAt((at - 1 + n) % n)} aria-label="Previous review" className={`${arrow} border ${LINE}`}><ChevronLeftIcon className="h-6 w-6" /></button>
              <button type="button" onClick={() => setAt((at + 1) % n)} aria-label="Next review" className={`${arrow} bg-[color:var(--btn)] text-[color:var(--ink)]`}><ChevronRightIcon className="h-6 w-6" /></button>
            </div>
          )}
        </div>
        {!n && <p className={`border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Customer reviews appear here after completed bookings.</p>}
        <div className="grid gap-6 lg:grid-cols-[3fr_2fr]" aria-live="polite">
          {shown.map((q, i) => {
            const words = `font-light leading-snug tracking-tight ${i ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-4xl'}`;
            const own = q.own !== undefined ? `home.testimonials.items.${q.own}` : '';
            return (
              <figure key={q.id} className={`flex flex-col justify-between rounded-[2.5rem] border p-8 sm:p-12 ${LINE} ${i ? 'bg-transparent' : 'bg-zinc-50 dark:bg-white/[0.04]'}`}>
                <div>
                  {q.rating ? <Stars value={q.rating} className="h-5 w-5" /> : null}
                  {/* The owner can edit quotes the business added. What a customer wrote stays as written. */}
                  {own ? <EditableElement targetId={`${own}.quote`} label="Quote" type="textarea" defaultValue={q.quote}>{(v) => <blockquote className={`mt-6 ${words}`}>“{v}”</blockquote>}</EditableElement> : <blockquote className={`mt-6 ${words}`}>“{q.quote}”</blockquote>}
                </div>
                <figcaption className={`mt-10 flex items-center gap-5 border-t pt-7 ${LINE}`}>
                  {own ? <EditableElement targetId={`${own}.avatar`} label="Quote Photo" type="image" defaultValue={q.image || ''}>{(v) => (v ? <img src={v} alt="" loading="lazy" className="h-16 w-16 rounded-full object-cover grayscale" /> : null)}</EditableElement> : null}
                  <span>
                    {own ? <EditableElement targetId={`${own}.author`} label="Quote Name" defaultValue={q.name}>{(v) => <span className="block text-xl font-black tracking-tight">{v}</span>}</EditableElement> : <span className="block text-xl font-black tracking-tight">{q.name}</span>}
                    {own ? <EditableElement targetId={`${own}.role`} label="Quote Role" defaultValue={q.note}>{(v) => (v ? <span className={MUTED}>{v}</span> : null)}</EditableElement> : <span className={MUTED}>{q.note}</span>}
                  </span>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}
