'use client';

import React from 'react';
import { StarIcon } from '@heroicons/react/24/solid';
import { useReviews } from '@/components/site/automotive/home';
import { Section } from '../../../shared';

const WORDS = { id: 'automotive2.home.testimonials', badge: 'Reviews', title: 'What our customers say' };

/** Reviews the dealership approved. Hidden when there are none. */
export default function Testimonials({ testimonials, title, subtitle }: { testimonials?: any[]; title?: string; subtitle?: string }) {
  const reviews = useReviews(testimonials);
  if (!reviews.length) return null;
  return (
    <Section words={WORDS} title={title} subtitle={subtitle}>
      <ul className="grid gap-6 text-left md:grid-cols-2 lg:grid-cols-3">{reviews.slice(0, 6).map((t, i) => (
        <li key={t.id || i} className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 transition hover:border-amber-500 dark:border-slate-800 dark:bg-[#0F141C]">
          {t.rating > 0 && <span className="mb-3 flex" role="img" aria-label={`${t.rating} out of 5`}>{Array.from({ length: 5 }, (_, n) => <StarIcon key={n} className={`h-5 w-5 ${n < t.rating ? 'text-amber-500' : 'text-slate-300 dark:text-slate-700'}`} />)}</span>}
          <blockquote className="flex-1 leading-relaxed">“{t.quote}”</blockquote>
          <p className="mt-5 flex items-center gap-3">{t.avatarUrl && <img src={t.avatarUrl} alt="" loading="lazy" className="h-10 w-10 rounded-full object-cover" />}<span><strong className="block">{t.authorName}</strong>{t.authorTitle && <span className="text-sm text-slate-600 dark:text-slate-400">{t.authorTitle}</span>}</span></p>
        </li>
      ))}</ul>
    </Section>
  );
}
