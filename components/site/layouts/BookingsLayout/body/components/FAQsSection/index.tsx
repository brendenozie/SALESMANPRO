'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { bookingFaqs } from '@/components/site/services/bookingFaqs';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { HUB_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

export default function FAQsSection({ faqs, sectionContent }: { faqs?: any[] | null; name?: string | null; themeSettings?: any; sectionContent?: any }) {
  const { info, store, page } = useBookingSite();
  const own = (faqs?.length ? faqs : store.faqs) || [];
  const items = own.length ? own : info.hours.length ? bookingFaqs(info) : [];
  return (
    <section id="faq" className="scroll-mt-24 border-b border-neutral-200 bg-white py-16 dark:border-neutral-800 dark:bg-neutral-900 lg:py-24">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[2fr_3fr] lg:gap-16 lg:px-8">
        <div>
          <SectionHead target="bookings.home.faqs" label="FAQ" title={sectionText(sectionContent, 'title', undefined, '', HUB_COPY.faqs.title)} description={sectionText(sectionContent, 'description', undefined, '', HUB_COPY.faqs.description)} />
          <Link href={page('contact')} className="mt-5 inline-block font-bold text-neutral-950 underline dark:text-white">Contact us</Link>
        </div>
        <div className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {items.map((f: any, i: number) => (
            <details key={f.id || i} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-bold text-neutral-950 dark:text-white [&::-webkit-details-marker]:hidden">
                <EditableElement targetId={`bookings.home.faqs.item${i}.question`} label={`Question ${i + 1}`} defaultValue={f.question}>{(v) => <span>{v}</span>}</EditableElement>
                <ChevronDownIcon className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <EditableElement targetId={`bookings.home.faqs.item${i}.answer`} label={`Answer ${i + 1}`} type="textarea" defaultValue={f.answer}>{(v) => <p className="max-w-[65ch] whitespace-pre-line pb-6 leading-relaxed text-neutral-700 dark:text-neutral-300">{v}</p>}</EditableElement>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
