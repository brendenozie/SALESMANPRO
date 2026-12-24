'use client';

import React from 'react';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { Stars } from '@/components/site/services/siteParts';
import { quotesOf } from '@/components/site/services/themeKit';
import { HUB_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

export default function TestimonialsSection({ testimonials, sectionContent }: { name?: string | null; testimonials?: any[] | null; themeSettings?: any; sectionContent?: any }) {
  const { info, store, editing } = useBookingSite();
  const quotes = quotesOf(info.reviews.latest, testimonials?.length ? testimonials : store.testimonials).slice(0, 6);
  if (!quotes.length && !editing) return null;
  return (
    <section id="testimonials" className="scroll-mt-24 border-b border-neutral-200 bg-neutral-50 py-16 dark:border-neutral-800 dark:bg-neutral-950 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHead target="bookings.home.testimonials" label="Testimonials" title={sectionText(sectionContent, 'title', undefined, '', HUB_COPY.testimonials.title)} description={sectionText(sectionContent, 'description', undefined, '', HUB_COPY.testimonials.description)} />
          {info.reviews.average && <p className="flex items-center gap-2 text-lg font-bold text-neutral-950 dark:text-white"><Stars value={info.reviews.average} className="h-5 w-5" /> {info.reviews.average} from {info.reviews.count}</p>}
        </div>
        {!quotes.length && <p className="mt-8 rounded-2xl border border-dashed border-neutral-300 p-10 text-center text-neutral-700 dark:border-neutral-700 dark:text-neutral-300">Customer reviews appear here after completed bookings.</p>}
        <div className="mt-10 columns-1 gap-5 sm:columns-2 lg:columns-3">
          {quotes.map((q, i) => (
            <figure key={q.id} className="mb-5 break-inside-avoid rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
              {q.rating ? <Stars value={q.rating} /> : null}
              <EditableElement targetId={`home.testimonials.items.${i}.quote`} label={`Quote ${i + 1}`} type="textarea" defaultValue={q.quote}>
                {(v) => <blockquote className="mt-3 leading-relaxed text-neutral-800 dark:text-neutral-200">{v}</blockquote>}
              </EditableElement>
              <figcaption className="mt-4 text-sm"><span className="font-bold text-neutral-950 dark:text-white">{q.name}</span>{q.note && <span className="block text-neutral-600 dark:text-neutral-400">{q.note}</span>}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
