'use client';

import React from 'react';
import Link from 'next/link';
import { PlusIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { bookingFaqs } from '@/components/site/services/bookingFaqs';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { Heading, LINE, MUTED, PAGE, WRAP } from '../../../parts';

export default function FAQsSection({ faqs, sectionContent }: { faqs?: any[] | null; sectionContent?: any }) {
  const { info, store, page } = useBookingSite();
  const own = (faqs?.length ? faqs : store.faqs) || [];
  const items = own.length ? own : bookingFaqs(info);
  return (
    <section id="faq" className={`relative scroll-mt-20 py-14 sm:py-20 lg:py-28 ${PAGE}`}>
      <div className={`grid gap-14 lg:grid-cols-12 ${WRAP}`}>
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-28">
            <Heading name="faqs" label="Questions" sectionContent={sectionContent} />
            <div className={`mt-10 max-w-sm rounded-3xl border bg-zinc-50 p-7 dark:bg-white/[0.04] ${LINE}`}>
              <p className="font-bold">Still wondering about something?</p>
              <Link href={page('contact')} className="mt-3 inline-block border-b-2 border-[color:var(--brand)] pb-1 text-sm font-black uppercase tracking-widest">Ask the shop</Link>
            </div>
          </div>
        </div>
        <div className={`border-t lg:col-span-7 ${LINE}`}>
          {items.map((f: any, i: number) => (
            <details key={f.id || i} open={i === 0} className={`group border-b ${LINE}`}>
              <summary className="flex cursor-pointer list-none items-center gap-5 py-7 [&::-webkit-details-marker]:hidden sm:gap-8">
                <span aria-hidden className={`font-mono text-sm font-bold group-open:text-[color:var(--accent)] ${MUTED}`}>{String(i + 1).padStart(2, '0')}</span>
                <EditableElement targetId={`barbershop.home.faqs.faq${i}.question`} label={`Question ${i + 1}`} defaultValue={f.question} className="flex-1">{(v) => <h3 className="flex-1 text-xl font-bold tracking-tight sm:text-2xl">{v}</h3>}</EditableElement>
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition group-open:rotate-45 group-open:border-transparent group-open:bg-[color:var(--btn)] group-open:text-[color:var(--ink)] ${LINE}`}><PlusIcon className="h-5 w-5" aria-hidden /></span>
              </summary>
              <EditableElement targetId={`barbershop.home.faqs.faq${i}.answer`} label={`Answer ${i + 1}`} type="textarea" defaultValue={f.answer}>{(v) => <p className={`max-w-2xl whitespace-pre-line pb-8 text-lg leading-relaxed sm:pl-14 ${MUTED}`}>{v}</p>}</EditableElement>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
