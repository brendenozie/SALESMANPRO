'use client';

import React from 'react';
import { StarIcon } from '@heroicons/react/24/solid';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, SectionHeading, SectionShell, type SectionProps } from '../../../shared';

/** Reviews the store has approved. */
export default function Testimonials({ testimonials, title, subtitle }: SectionProps & { testimonials?: any[] | null }) {
  const { isEditorMode } = useEditableContent();
  const shown = (testimonials || []).filter((t) => t?.quote && (!t.status || t.status === 'APPROVED')).slice(0, 6);
  if (shown.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell tinted>
      <SectionHeading id="testimonials" centered title={title} subtitle={subtitle} defaults={{ badge: 'From our travellers', title: 'What people say' }} />
      {shown.length === 0 ? (
        <EmptyInEditor>Testimonials you approve appear here</EmptyInEditor>
      ) : (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((t, i) => (
            <figure key={t.id || i} className="flex flex-col rounded-[2rem] border border-slate-100 bg-white p-8 dark:border-slate-800 dark:bg-slate-950">
              {t.rating ? (
                <div className="mb-4 flex" role="img" aria-label={`${t.rating} out of 5`}>
                  {[1, 2, 3, 4, 5].map((n) => <StarIcon key={n} className={`h-5 w-5 ${n <= t.rating ? 'text-amber-400' : 'text-slate-300 dark:text-slate-700'}`} />)}
                </div>
              ) : null}
              <blockquote className="flex-1 leading-relaxed text-slate-700 dark:text-slate-200">{t.quote}</blockquote>
              <figcaption className="mt-6 flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {t.avatarUrl && <img src={t.avatarUrl} alt="" loading="lazy" className="h-11 w-11 rounded-full object-cover" />}
                <span>
                  <span className="block font-bold text-slate-900 dark:text-white">{t.authorName || 'A traveller'}</span>
                  {t.authorTitle && <span className="block text-sm text-slate-500 dark:text-slate-400">{t.authorTitle}</span>}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </SectionShell>
  );
}
