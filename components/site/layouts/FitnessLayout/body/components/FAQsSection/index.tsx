'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, SectionHeading, SectionShell, type SectionProps } from '../../../shared';

/** The gym's own questions and answers. */
export default function FaqsSection({ faqs, title, subtitle }: SectionProps & { faqs?: any[] | null }) {
  const { isEditorMode, buildUrl } = useEditableContent();
  const shown = (faqs || []).filter((f) => f?.question && f?.answer);
  if (shown.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell id="faqs">
      <SectionHeading id="faqs" title={title} subtitle={subtitle} defaults={{ title: 'Questions' }}>
        <a href={buildUrl('/fitness/contact')} className="font-bold underline underline-offset-4">Ask us something else</a>
      </SectionHeading>
      {shown.length === 0 ? <EmptyInEditor>Questions and answers you add appear here</EmptyInEditor> : (
        <div className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {shown.map((f, i) => (
            <details key={f.id || i} className="group py-5">
              <summary className="cursor-pointer list-none text-lg font-bold marker:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--gym)]"><span aria-hidden className="mr-3 inline-block transition-transform group-open:rotate-45">+</span>{f.question}</summary>
              <p className="mt-3 max-w-3xl whitespace-pre-line pl-6 text-neutral-600 dark:text-neutral-300">{f.answer}</p>
            </details>
          ))}
        </div>
      )}
    </SectionShell>
  );
}
