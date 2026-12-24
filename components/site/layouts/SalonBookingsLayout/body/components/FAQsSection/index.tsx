'use client';

import React from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { bookingFaqs } from '@/components/site/services/bookingFaqs';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { SALON_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

export default function FAQsSection({ faqs, sectionContent }: { faqs?: any[] | null; name?: string | null; themeSettings?: any; sectionContent?: any }) {
  const { info, store } = useBookingSite();
  const own = (faqs?.length ? faqs : store.faqs) || [];
  const items = own.length ? own : info.hours.length ? bookingFaqs(info) : [];
  return (
    <section id="faq" className="scroll-mt-24 bg-stone-50 py-20 dark:bg-stone-950 lg:py-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <SectionHead center target="salon.home.faqs" label="FAQ" title={sectionText(sectionContent, 'title', undefined, '', SALON_COPY.faqs.title)} description={sectionText(sectionContent, 'description', undefined, '', SALON_COPY.faqs.description)} />
        <div className="mt-12 space-y-3">
          {items.map((f: any, i: number) => (
            <details key={f.id || i} className="group rounded-3xl bg-white px-6 dark:bg-stone-900 sm:px-8">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-serif text-xl font-medium text-stone-900 dark:text-stone-50 [&::-webkit-details-marker]:hidden">
                <EditableElement targetId={`salon.home.faqs.item${i}.question`} label={`Question ${i + 1}`} defaultValue={f.question}>{(v) => <span>{v}</span>}</EditableElement>
                <PlusIcon className="h-5 w-5 shrink-0 transition-transform group-open:rotate-45" aria-hidden />
              </summary>
              <EditableElement targetId={`salon.home.faqs.item${i}.answer`} label={`Answer ${i + 1}`} type="textarea" defaultValue={f.answer}>{(v) => <p className="whitespace-pre-line pb-6 leading-relaxed text-stone-700 dark:text-stone-300">{v}</p>}</EditableElement>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
