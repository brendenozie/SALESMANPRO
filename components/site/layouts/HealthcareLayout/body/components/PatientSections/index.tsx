'use client';

import React from 'react';
import { StarIcon } from '@heroicons/react/24/solid';
import { SectionIntro } from '@/components/site/healthcare/clinic';

interface Testimonial {
  id?: string;
  author?: string;
  authorName?: string;
  quote: string;
  rating?: number;
  avatarUrl?: string;
}

/** Reviews the clinic has entered. The words and names are never editable here, so they stay what was said. */
export default function PatientSection({ testimonials, title }: { testimonials: Testimonial[]; title?: string }) {
  return (
    <section id="testimonials" className="bg-slate-50 py-16 dark:bg-slate-900/40 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionIntro
          target="healthcare.home.patient"
          component="PatientSection"
          badge="Patient reviews"
          title={title || 'What our patients say'}
          description=""
        />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {testimonials.slice(0, 6).map((t, i) => {
            const author = t.author || t.authorName;
            const rating = Math.round(Number(t.rating) || 0);
            return (
              <figure key={t.id || i} className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                {rating > 0 && (
                  <div className="mb-4 flex" role="img" aria-label={`${rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((n) => <StarIcon key={n} aria-hidden className={`h-5 w-5 ${n <= rating ? 'text-amber-500' : 'text-slate-200 dark:text-slate-700'}`} />)}
                  </div>
                )}
                <blockquote className="flex-1 leading-relaxed text-slate-700 dark:text-slate-200">{t.quote}</blockquote>
                {author && <figcaption className="mt-5 text-sm font-bold text-slate-900 dark:text-white">{author}</figcaption>}
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}
