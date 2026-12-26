'use client';

import React, { useState } from 'react';
import { ArrowLeftIcon, ArrowRightIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { Stars } from '@/components/site/services/siteParts';
import { SALON_COPY } from '@/lib/website-builder/registry/booking-copy';
import { quotesOf } from '@/components/site/services/siteParts';
import SectionHead from '../SectionHead';

/** One guest at a time, in large type. Real reviews and the salon's own quotes only. */
export default function GuestBookSection({ testimonials, sectionContent }: { name?: string | null; testimonials?: any[] | null; themeSettings?: any; sectionContent?: any }) {
  const { info, store, editing } = useBookingSite();
  const quotes = quotesOf(info.reviews.latest, testimonials?.length ? testimonials : store.testimonials).slice(0, 9);
  const [at, setAt] = useState(0);
  if (!quotes.length && !editing) return null;
  const i = quotes.length ? at % quotes.length : 0;
  const q = quotes[i];
  const arrow = 'rounded-full border border-stone-400 p-3 text-stone-900 dark:border-stone-600 dark:text-stone-50';
  return (
    <section id="testimonials" className="scroll-mt-24 bg-white py-20 dark:bg-stone-900 lg:py-28">
      <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
        <SectionHead center target="salon.home.testimonials" label="Guest Book" title={sectionText(sectionContent, 'title', undefined, '', SALON_COPY.testimonials.title)} description={sectionText(sectionContent, 'description', undefined, '', SALON_COPY.testimonials.description)} />
        {q ? (
          <figure className="mt-12" aria-live="polite">
            {q.rating ? <Stars value={q.rating} className="h-6 w-6" /> : null}
            <EditableElement targetId={`home.testimonials.items.${i}.quote`} label={`Quote ${i + 1}`} type="textarea" defaultValue={q.quote}>
              {(v) => <blockquote className="mt-5 text-balance font-serif text-2xl leading-relaxed text-stone-900 dark:text-stone-50 sm:text-3xl">{v}</blockquote>}
            </EditableElement>
            <figcaption className="mt-6 text-stone-700 dark:text-stone-300"><span className="font-semibold">{q.name}</span>{q.note && `, ${q.note.charAt(0).toLowerCase()}${q.note.slice(1)}`}</figcaption>
          </figure>
        ) : (
          <p className="mt-10 rounded-3xl border border-dashed border-stone-300 p-10 text-stone-700 dark:border-stone-700 dark:text-stone-300">Guest reviews appear here after completed visits.</p>
        )}
        {quotes.length > 1 && (
          <div className="mt-8 flex items-center justify-center gap-5 text-stone-700 dark:text-stone-300">
            <button type="button" onClick={() => setAt(i - 1 + quotes.length)} aria-label="Previous" className={arrow}><ArrowLeftIcon className="h-5 w-5" /></button>
            <span className="tabular-nums">{i + 1} of {quotes.length}</span>
            <button type="button" onClick={() => setAt(i + 1)} aria-label="Next" className={arrow}><ArrowRightIcon className="h-5 w-5" /></button>
          </div>
        )}
      </div>
    </section>
  );
}
