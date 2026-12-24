'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/contexts/EditableContentContext';
import { SectionIntro, useClinicUrl } from '@/components/site/healthcare/clinic';

interface FAQ {
  id?: string;
  question: string;
  answer: string;
}

export default function FAQsSection({ faqs, title, subtitle }: { faqs: FAQ[]; title?: string; subtitle?: string }) {
  const url = useClinicUrl();
  return (
    <section id="faqs" className="bg-white py-16 dark:bg-slate-950 sm:py-24">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <SectionIntro target="healthcare.home.faqs" component="FAQsSection" badge="Good to know" title={title || 'Questions patients ask'} description={subtitle || ''} />
        <div className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {faqs.map((f, i) => (
            <details key={f.id || i} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900 dark:text-white [&::-webkit-details-marker]:hidden">
                {f.question}
                <ChevronDownIcon aria-hidden className="h-5 w-5 shrink-0 transition group-open:rotate-180" />
              </summary>
              <p className="mt-3 whitespace-pre-line leading-relaxed text-slate-600 dark:text-slate-300">{f.answer}</p>
            </details>
          ))}
        </div>
        <Link href={url('/healthcare/contact')} className="mt-8 inline-block font-bold text-slate-900 underline underline-offset-4 dark:text-white">
          <EditableElement targetId="healthcare.home.faqs.ctaButton" componentKey="FAQsSection" elementKey="ctaButton" label="Ask Link Text" defaultValue="Ask us something else" inline>
            {(val) => <span>{val || 'Ask us something else'}</span>}
          </EditableElement>
        </Link>
      </div>
    </section>
  );
}
