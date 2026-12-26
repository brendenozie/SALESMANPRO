'use client';

import React from 'react';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import StaffPhoto from '@/components/site/services/StaffPhoto';
import { CARD, Heading, LINE, MUTED, TINT, WRAP } from '../../../parts';

/** Who handles the clothes. There is nobody to choose here: an order goes to the shop. */
export default function TeamSection({ sectionContent }: { sectionContent?: any }) {
  const { info, look, editing } = useBookingSite();
  if (!info.team.length && !editing) return null;
  return (
    <section id="team" className={`scroll-mt-24 py-14 sm:py-20 lg:py-24 ${TINT}`}>
      <div className={`grid items-center gap-12 lg:grid-cols-2 ${WRAP}`}>
        <Heading name="team" label="Our people" words={2} sectionContent={sectionContent} />
        {!info.team.length && <p className={`rounded-3xl border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Staff who take bookings appear here.</p>}
        <ul className="grid gap-4">
          {info.team.slice(0, 6).map((p) => <li key={p.id} className={`flex items-center gap-5 p-5 ${CARD}`}><StaffPhoto name={p.name} image={p.image} color={look.primary} className="h-16 w-16 !rounded-2xl text-xl" /><div><h3 className="text-xl font-extrabold">{p.name}</h3><p className={MUTED}>{p.jobTitle}</p>{p.bio && <p className={`mt-1 ${MUTED}`}>{p.bio}</p>}</div></li>)}
        </ul>
      </div>
    </section>
  );
}
