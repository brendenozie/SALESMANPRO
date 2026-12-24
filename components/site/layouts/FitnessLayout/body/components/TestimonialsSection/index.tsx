'use client';

import React from 'react';
import { StarIcon } from '@heroicons/react/24/solid';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, SectionHeading, SectionShell, type SectionProps } from '../../../shared';

/** What members said, once the gym has approved it. */
export default function TestimonialsSection({ testimonials, title, subtitle }: SectionProps & { testimonials?: any[] | null }) {
  const { isEditorMode } = useEditableContent();
  const shown = (testimonials || []).filter((t) => t?.quote).slice(0, 6);
  if (shown.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell tinted>
      <SectionHeading id="testimonials" title={title} subtitle={subtitle} defaults={{ title: 'From our members' }} />
      {shown.length === 0 ? <EmptyInEditor>Feedback you approve under Reviews &amp; Feedback appears here</EmptyInEditor> : (
        <ul className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((t, i) => (
            <li key={t.id || i}>
              <figure className="flex h-full flex-col rounded-3xl bg-white p-8 dark:bg-neutral-950">
                {t.rating ? <div className="mb-4 flex" role="img" aria-label={`${t.rating} out of 5`}>{[1, 2, 3, 4, 5].map((n) => <StarIcon key={n} className={`h-5 w-5 ${n <= t.rating ? 'text-[color:var(--gym)]' : 'text-neutral-300 dark:text-neutral-700'}`} />)}</div> : null}
                <blockquote className="flex-1 text-lg">{t.quote}</blockquote>
                <figcaption className="mt-6 font-bold">{t.authorName || (typeof t.author === 'string' ? t.author : t.author?.name) || 'A member'}{t.authorTitle && <span className="block text-sm font-normal text-neutral-600 dark:text-neutral-300">{t.authorTitle}</span>}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}
