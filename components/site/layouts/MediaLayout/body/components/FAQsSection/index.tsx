'use client';

import React from 'react';
import { useEditableContent } from '@/components/site/EditableElement';
import { SectionHeading, SectionShell, type SectionTextProps } from '../../../shared';

const SAMPLE = [{ id: 'sample', question: 'Questions you add to your store appear here', answer: 'Add them under FAQs.' }];

export default function FAQsSection({ faqs = [], title, subtitle }: SectionTextProps & { faqs?: any[] }) {
  const { isEditorMode } = useEditableContent();
  const real = faqs.filter((f) => f?.question && f?.answer);
  const list = real.length > 0 ? real : isEditorMode ? SAMPLE : [];
  if (list.length === 0) return null;
  return (
    <SectionShell>
      <SectionHeading id="faq" component="FAQsSection" title={title} subtitle={subtitle} defaults={{ title: 'Questions and answers', subtitle: 'What people ask us most.' }} />
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {list.map((f, i) => (
          <details key={f.id || i} className="group p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900 dark:text-white">
              {f.question}
              <span aria-hidden="true" className="text-xl text-slate-400 group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 whitespace-pre-line text-slate-600 dark:text-slate-400">{f.answer}</p>
          </details>
        ))}
      </div>
    </SectionShell>
  );
}
