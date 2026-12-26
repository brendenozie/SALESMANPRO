'use client';

import React, { useState } from 'react';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import Reveal from '@/components/site/services/Reveal';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { Drawer, H3, Heading, LINE, MUTED, WRAP } from '../../../parts';

/** The people behind the chairs, taken from the staff who take bookings. */
export default function TeamSection({ sectionContent }: { sectionContent?: any }) {
  const { info, services, editing } = useBookingSite();
  const [picked, setPicked] = useState<(typeof info.team)[number] | null>(null);
  if (!info.team.length && !editing) return null;
  const does = (ids: string[]) => (ids.length ? services.filter((s) => ids.includes(s.id)) : services);
  return (
    <section id="team" className="scroll-mt-20 bg-zinc-950 py-14 sm:py-14 text-white lg:py-28 [--accent-lg:var(--big-d)] [--accent:var(--text-d)]">
      <div className={`${WRAP} dark`}>
        <Heading name="team" label="Behind the chair" sectionContent={sectionContent} />
        {!info.team.length && <p className={`mt-10 border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Staff who take bookings appear here.</p>}
        <ul className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {info.team.map((p) => (
            <li key={p.id}>
              <Reveal className="group flex h-full flex-col">
                <div className="relative aspect-[4/3] overflow-hidden sm:aspect-[4/5] rounded-2xl bg-zinc-900">
                  {p.image ? <img src={p.image} alt={p.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover grayscale transition duration-700 group-hover:grayscale-0" /> : <span aria-hidden className="absolute inset-0 flex items-center justify-center font-serif text-8xl sm:text-[9rem] italic leading-none text-[color:var(--accent-lg)] opacity-80">{p.name[0]}</span>}
                </div>
                <h3 className={`mt-6 ${H3}`}>{p.name}</h3>
                <p className="mt-2 font-serif text-lg italic text-[color:var(--accent)]">{p.jobTitle}</p>
                {p.bio && <p className="mt-3 leading-relaxed text-zinc-300">{p.bio}</p>}
                {services.length > 0 && <button type="button" onClick={() => setPicked(p)} className="mt-auto inline-flex items-center gap-2 self-start border-b-2 border-[color:var(--brand)] pb-1.5 pt-5 text-sm font-black uppercase tracking-widest transition-all hover:gap-4">Book {p.name.split(' ')[0]} <ArrowRightIcon className="h-4 w-4" aria-hidden /></button>}
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
      {picked && <Drawer services={does(picked.serviceIds)} person={picked} onClose={() => setPicked(null)} />}
    </section>
  );
}
