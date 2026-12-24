'use client';

import React from 'react';
import { StarIcon } from '@heroicons/react/24/solid';
import { useEditableContent } from '@/components/site/EditableElement';
import { SectionHeading, SectionShell, type SectionTextProps } from '../../../shared';

const SAMPLE = [{ id: 'sample', quote: 'Reviews you approve appear here.', authorName: 'A viewer', rating: 5 }];

/** Approved reviews only. */
export default function TestimonialsSlider({ testimonials = [], title, subtitle }: SectionTextProps & { testimonials?: any[] }) {
  const { isEditorMode } = useEditableContent();
  const approved = testimonials.filter((t) => t?.quote && (!t.status || t.status === 'APPROVED'));
  const list = approved.length > 0 ? approved.slice(0, 9) : isEditorMode ? SAMPLE : [];
  if (list.length === 0) return null;
  return (
    <SectionShell tinted>
      <SectionHeading id="testimonials" component="TestimonialsSlider" title={title} subtitle={subtitle} defaults={{ title: 'What our audience says', subtitle: 'Reviews from people who watch, read and listen.' }} />
      <ul className="flex snap-x snap-mandatory gap-6 overflow-x-auto pb-4" tabIndex={0} aria-label="Reviews">
        {list.map((t, i) => (
          <li key={t.id || i} className="w-80 shrink-0 snap-start rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            {t.rating ? (
              <p className="flex" aria-label={`${t.rating} out of 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <StarIcon key={n} aria-hidden="true" className={`h-4 w-4 ${n <= t.rating ? 'text-amber-500' : 'text-slate-300 dark:text-slate-700'}`} />
                ))}
              </p>
            ) : null}
            <blockquote className="mt-3 text-slate-700 dark:text-slate-300">{t.quote}</blockquote>
            <p className="mt-4 text-sm font-semibold text-slate-900 dark:text-white">{t.authorName || t.author?.name || 'A viewer'}</p>
            {t.authorTitle && <p className="text-sm text-slate-500 dark:text-slate-400">{t.authorTitle}</p>}
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}
