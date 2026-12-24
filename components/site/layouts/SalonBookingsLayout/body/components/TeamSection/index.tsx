'use client';

import React from 'react';
import Link from 'next/link';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import StaffPhoto from '@/components/site/services/StaffPhoto';
import { SALON_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

/** The people guests can ask for. Set under Staff Schedules in the dashboard. */
export default function TeamSection({ sectionContent }: { sectionContent?: any }) {
  const { look, info, page, services, editing } = useBookingSite();
  if (!info.team.length && !editing) return null;
  return (
    <section id="team" className="scroll-mt-24 bg-stone-50 py-20 dark:bg-stone-950 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead center target="salon.home.team" label="Team" title={sectionText(sectionContent, 'title', undefined, '', SALON_COPY.team.title)} description={sectionText(sectionContent, 'description', undefined, '', SALON_COPY.team.description)} />
        {!info.team.length && <p className="mt-10 rounded-3xl border border-dashed border-stone-300 p-10 text-center text-stone-700 dark:border-stone-700 dark:text-stone-300">Staff who take bookings appear here.</p>}
        <ul className="mt-14 flex flex-wrap justify-center gap-x-12 gap-y-12">
          {info.team.map((p) => {
            const only = p.serviceIds.length === 1 ? services.find((s) => s.id === p.serviceIds[0] && s.open) : null;
            return (
              <li key={p.id} className="w-56 text-center">
                <StaffPhoto name={p.name} image={p.image} color={look.primary} className="mx-auto h-40 w-40 font-serif text-4xl" />
                <h3 className="mt-5 font-serif text-2xl font-medium text-stone-900 dark:text-stone-50">{p.name}</h3>
                <p className="text-stone-600 dark:text-stone-400">{p.jobTitle}</p>
                {p.bio && <p className="mt-2 leading-relaxed text-stone-700 dark:text-stone-300">{p.bio}</p>}
                <Link href={only ? page('checkout', { listingId: only.id, staffId: p.id }) : page('services')} className="mt-3 inline-block font-semibold text-stone-900 underline dark:text-stone-50">Reserve with {p.name.split(' ')[0]}</Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
