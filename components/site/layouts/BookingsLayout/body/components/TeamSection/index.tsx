'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import Reveal from '@/components/site/services/Reveal';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { CARD, Heading, LINE, MUTED, PAGE, Picture, WRAP } from '../../../parts';

/** Each professional, with what they do and a way to book them. */
export default function TeamSection({ sectionContent }: { sectionContent?: any }) {
  const { info, services, page, editing } = useBookingSite();
  if (!info.team.length && !editing) return null;
  return (
    <section id="team" className={`scroll-mt-24 py-14 sm:py-20 lg:py-28 ${PAGE}`}>
      <div className={WRAP}>
        <Heading name="team" label="Our people" sectionContent={sectionContent} />
        {!info.team.length && <p className={`mt-10 rounded-3xl border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Staff who take bookings appear here.</p>}
        <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {info.team.map((p) => {
            const does = services.filter((s) => s.open && (!p.serviceIds.length || p.serviceIds.includes(s.id)));
            return (
              <li key={p.id}><Reveal className={`flex h-full flex-col p-7 ${CARD}`}>
                <div className="flex items-center gap-5"><Picture src={p.image} name={p.name} className="h-20 w-20 shrink-0 rounded-2xl text-3xl" /><div><h3 className="text-xl font-extrabold tracking-tight">{p.name}</h3><p className="font-semibold text-[color:var(--accent)]">{p.jobTitle}</p></div></div>
                {p.bio && <p className={`mt-5 leading-relaxed ${MUTED}`}>{p.bio}</p>}
                {does.length > 0 && (
                  <div className={`mt-auto pt-6`}><p className={`mb-2 text-sm font-semibold ${MUTED}`}>Book {p.name.split(' ')[0]} for</p>
                    <ul className="space-y-1">{does.slice(0, 3).map((s) => <li key={s.id}><Link href={page('checkout', { listingId: s.id, staffId: p.id })} className={`flex items-center justify-between gap-3 border-t py-3 font-semibold hover:text-[color:var(--accent)] ${LINE}`}>{s.name}<ArrowRightIcon className="h-4 w-4 shrink-0" aria-hidden /></Link></li>)}</ul></div>
                )}
              </Reveal></li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
