'use client';

import React, { useState } from 'react';
import { MagnifyingGlassIcon, PlusIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { changeTerms, useBookingSite } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { CARD, Heading, LINE, MUTED, SOLID, TINT, WRAP } from '../../../parts';

/** The owner's questions, or answers that follow from the business's own prices and rules. */
export default function FAQsSection({ faqs, sectionContent }: { faqs?: any[] | null; sectionContent?: any }) {
  const { info, store, currency, page } = useBookingSite();
  const [search, setSearch] = useState('');
  const own = (faqs?.length ? faqs : store.faqs) || [];
  const t = info.terms;
  const items: { question: string; answer: string }[] = own.length ? own : [
    { question: 'How long does cleaning take?', answer: 'It depends on the garment. The time is shown beside each price, and an order is ready when its slowest piece is.' },
    { question: 'Do you collect and deliver?', answer: t.places.includes('CUSTOMER_LOCATION') ? `Yes. Choose collection when you order, and a time for us to bring your clothes back. ${t.areas.length ? `We come to ${t.areas.map((a) => `${a.name} (${a.fee ? formatMoney(a.fee, currency) : 'free'})`).join(', ')}.${t.freeAreaFeeOver ? ` Orders from ${formatMoney(t.freeAreaFeeOver, currency)} are collected free.` : ''}` : 'Give your address and we come to you.'}` : 'Please bring your clothes to the counter. You can choose a time when you order.' },
    { question: 'What about stains and delicate fabrics?', answer: 'Tell us in the notes when you order, or send a message first if you are not sure.' },
    { question: 'How do I pay?', answer: t.allowPayOnSite ? 'Pay online when you order, or when your clothes are handed over.' : 'You pay online when you place the order.' },
    { question: 'Can I change or cancel an order?', answer: changeTerms(t).replace('appointment', 'time slot').replace('a booking', 'an order') },
    { question: 'How do I know when it is ready?', answer: 'Use your order reference and phone number to see every step, or open the link we send you.' },
  ];
  const q = search.trim().toLowerCase();
  const shown = items.map((f, i) => ({ ...f, i })).filter((f) => !q || `${f.question} ${f.answer}`.toLowerCase().includes(q));
  return (
    <section id="faq" className={`scroll-mt-24 py-14 sm:py-20 lg:py-28 ${TINT}`}>
      <div className={`grid items-start gap-12 lg:grid-cols-12 lg:gap-14 ${WRAP}`}>
        <div className="lg:sticky lg:top-28 lg:col-span-5"><Heading name="faqs" label="Questions" words={2} sectionContent={sectionContent} /><a href={page('contact')} className={`mt-8 ${SOLID}`}>Ask us</a></div>
        <div className="space-y-4 lg:col-span-7">
          {items.length > 5 && <label className={`flex items-center gap-3 rounded-2xl border bg-white px-5 dark:bg-[#0e1420] ${LINE}`}><MagnifyingGlassIcon className="h-5 w-5" aria-hidden /><span className="sr-only">Search questions</span><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search questions" className="w-full bg-transparent py-4 text-base outline-none placeholder:text-slate-500" /></label>}
          {!shown.length && <p className={MUTED}>Nothing found. Send us your question instead.</p>}
          {shown.map((f) => (
            <details key={f.i} open={f.i === 0} className={`group open:border-[color:var(--accent)] ${CARD}`}>
              <summary className="flex cursor-pointer list-none items-center gap-4 p-5 [&::-webkit-details-marker]:hidden sm:p-7"><EditableElement targetId={`drycleaning.home.faqs.item${f.i}.question`} label={`Question ${f.i + 1}`} defaultValue={f.question} className="flex-1">{(v) => <h3 className="flex-1 text-lg font-extrabold sm:text-xl">{v}</h3>}</EditableElement><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 transition group-open:rotate-45 group-open:bg-[color:var(--btn)] group-open:text-[color:var(--ink)] dark:bg-slate-800"><PlusIcon className="h-5 w-5" aria-hidden /></span></summary>
              <EditableElement targetId={`drycleaning.home.faqs.item${f.i}.answer`} label={`Answer ${f.i + 1}`} type="textarea" defaultValue={f.answer}>{(v) => <p className={`whitespace-pre-line px-5 pb-6 leading-relaxed sm:px-7 sm:pb-7 ${MUTED}`}>{v}</p>}</EditableElement>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
