'use client';

import React, { useRef } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { quotesOf, Stars } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { CARD, Heading, LINE, MUTED, WRAP } from '../../../parts';

/** A row of review cards to swipe through. Real customers only. */
export default function TestimonialsSection({ testimonials, sectionContent }: { testimonials?: any[] | null; sectionContent?: any }) {
  const { info, store, editing } = useBookingSite();
  const rail = useRef<HTMLDivElement>(null);
  const quotes = quotesOf(info.reviews.latest, testimonials?.length ? testimonials : store.testimonials);
  if (!quotes.length && !editing) return null;
  const move = (by: number) => rail.current?.scrollBy({ left: by * rail.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <section id="testimonials" className={`relative scroll-mt-24 overflow-hidden border-t bg-white py-14 sm:py-14 text-neutral-950 dark:bg-neutral-900/40 dark:text-white lg:py-28 ${LINE}`}>
      <div className={WRAP}>
        <div className="flex flex-wrap items-end justify-between gap-6"><Heading name="testimonials" label="Reviews" sectionContent={sectionContent} />
          {quotes.length > 2 && <div className="flex gap-3">{([['Previous reviews', -1, ChevronLeftIcon], ['More reviews', 1, ChevronRightIcon]] as const).map(([label, by, Icon]) => <button key={label} type="button" onClick={() => move(by)} aria-label={label} className={`flex h-12 w-12 items-center justify-center rounded-full border ${LINE}`}><Icon className="h-6 w-6" /></button>)}</div>}</div>
        {!quotes.length && <p className={`mt-10 rounded-3xl border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Customer reviews appear here after completed bookings.</p>}
        <div ref={rail} tabIndex={0} aria-label="Customer reviews" className="-mx-4 mt-12 flex snap-x gap-6 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
          {quotes.map((q) => {
            const own = q.own !== undefined ? `home.testimonials.items.${q.own}` : '';
            return (
              <figure key={q.id} className={`relative flex w-[85%] shrink-0 snap-start flex-col justify-between overflow-hidden p-8 sm:w-[calc(50%-0.75rem)] ${CARD}`}>
                <span aria-hidden className="absolute right-6 top-2 font-serif text-9xl leading-none text-[color:var(--accent)] opacity-15">”</span>
                <div>{q.rating ? <Stars value={q.rating} className="h-5 w-5" /> : null}{own ? <EditableElement targetId={`${own}.quote`} label="Quote" type="textarea" defaultValue={q.quote}>{(v) => <blockquote className="mt-5 text-xl leading-relaxed">“{v}”</blockquote>}</EditableElement> : <blockquote className="mt-5 text-xl leading-relaxed">“{q.quote}”</blockquote>}</div>
                <figcaption className={`mt-8 flex items-center gap-4 border-t pt-6 ${LINE}`}>
                  {own ? <EditableElement targetId={`${own}.avatar`} label="Quote Photo" type="image" defaultValue={q.image || ''}>{(v) => <Avatar src={v} name={q.name} />}</EditableElement> : <Avatar name={q.name} />}
                  <span>{own ? <EditableElement targetId={`${own}.authorName`} label="Quote Name" defaultValue={q.name}>{(v) => <b className="block">{v}</b>}</EditableElement> : <b className="block">{q.name}</b>}{own ? <EditableElement targetId={`${own}.role`} label="Quote Role" defaultValue={q.note}>{(v) => (v ? <span className={`text-sm ${MUTED}`}>{v}</span> : null)}</EditableElement> : <span className={`text-sm ${MUTED}`}>{q.note}</span>}</span>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}
const Avatar = ({ src, name }: { src?: string; name: string }) => (src ? <img src={src} alt="" loading="lazy" className="h-12 w-12 rounded-full object-cover" /> : <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[color:var(--btn)] font-bold text-[color:var(--ink)]">{name.charAt(0)}</span>);
