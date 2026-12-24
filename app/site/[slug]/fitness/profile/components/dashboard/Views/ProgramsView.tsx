'use client';

import React from 'react';
import { CARD, MUTED, PRIMARY, useStoreHref } from '@/components/site/fitness/ui';

export default function ProgramsView({ programs = [], slug }: { programs?: any[]; slug: string }) {
  const href = useStoreHref(slug);
  const mine = programs.filter((p) => p.course && ['ENROLLED', 'COMPLETED'].includes(p.status));
  return (
    <section aria-labelledby="my-programmes" className="space-y-4">
      <h2 id="my-programmes" className="text-2xl font-black uppercase italic tracking-tight">Programmes</h2>
      {mine.length === 0 && <div className={CARD}><p>You have not started a programme. Some memberships include them all.</p><a href={href('/fitness/listings')} className={`${PRIMARY} mt-4`}>See programmes</a></div>}
      <ul className="grid gap-6 md:grid-cols-2">
        {mine.map((p) => (
          <li key={p.id} className={CARD}>
            <h3 className="text-xl font-black">{p.course.title}</h3>
            {p.course.description && <p className={`mt-1 line-clamp-2 ${MUTED}`}>{p.course.description}</p>}
            <div role="progressbar" aria-label={`${p.course.title} progress`} aria-valuenow={p.progress} aria-valuemin={0} aria-valuemax={100} className="mt-4 h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"><div className="h-full bg-[var(--gym)]" style={{ width: `${p.progress}%` }} /></div>
            <a href={href(`/fitness/listings/${p.course.id}`)} className="mt-4 inline-block font-bold underline underline-offset-4">Open</a>
          </li>
        ))}
      </ul>
    </section>
  );
}
