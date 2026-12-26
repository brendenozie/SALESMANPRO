'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronDownIcon, QuestionMarkCircleIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { bookingFaqs } from '@/components/site/services/bookingFaqs';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { Heading, WRAP } from '../../../parts';

/** The help desk: midnight blue in both light and dark mode, so it stands apart from the rest of the page. */
export default function FAQsSection({ faqs, sectionContent }: { faqs?: any[] | null; sectionContent?: any }) {
  const { info, store, page } = useBookingSite();
  const own = (faqs?.length ? faqs : store.faqs) || [];
  const items = own.length ? own : bookingFaqs(info);
  return (
    <section id="faq" className="relative scroll-mt-24 overflow-hidden bg-[#0b1329] py-14 sm:py-14 text-white [--accent-lg:var(--big-d)] [--accent:var(--text-d)] lg:py-28">
      <div aria-hidden className="pointer-events-none absolute -left-20 -top-20 h-[32rem] w-[32rem] rounded-full bg-[color:var(--brand)] opacity-15 blur-[150px]" />
      <div className={`relative grid items-start gap-12 lg:grid-cols-12 lg:gap-16 ${WRAP}`}>
        <div className="lg:sticky lg:top-32 lg:col-span-5"><Heading name="faqs" label="Questions" words={3} sectionContent={sectionContent} />
          <Link href={page('contact')} className="mt-9 flex max-w-sm items-center gap-4 rounded-2xl border border-white/15 bg-white/5 p-5 transition hover:bg-white/10"><QuestionMarkCircleIcon className="h-8 w-8 shrink-0 text-[color:var(--accent)]" aria-hidden /><span><b className="block">Need a person?</b><span className="text-white/75">Send us a message</span></span></Link></div>
        <div className="space-y-4 lg:col-span-7">
          {items.map((f: any, i: number) => (
            <details key={f.id || i} open={i === 0} className="group rounded-2xl border border-white/15 bg-white/[0.04] open:bg-white/[0.08]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-6 [&::-webkit-details-marker]:hidden"><EditableElement targetId={`bookings.home.faqs.item${i}.question`} label={`Question ${i + 1}`} defaultValue={f.question}>{(v) => <h3 className="text-lg font-bold sm:text-xl">{v}</h3>}</EditableElement><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/20"><ChevronDownIcon className="h-4 w-4 transition group-open:rotate-180" aria-hidden /></span></summary>
              <EditableElement targetId={`bookings.home.faqs.item${i}.answer`} label={`Answer ${i + 1}`} type="textarea" defaultValue={f.answer}>{(v) => <p className="whitespace-pre-line px-6 pb-7 leading-relaxed text-white/80">{v}</p>}</EditableElement>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
