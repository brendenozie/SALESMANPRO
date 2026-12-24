'use client';

import React from 'react';
import Link from 'next/link';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import StaffPhoto from '@/components/site/services/StaffPhoto';
import { HUB_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

/** The people customers can book. Set under Staff Schedules in the dashboard. */
export default function TeamSection({ sectionContent }: { sectionContent?: any }) {
  const { look, info, page, services, editing } = useBookingSite();
  if (!info.team.length && !editing) return null;
  return (
    <section id="team" className="scroll-mt-24 border-b border-neutral-200 bg-neutral-50 py-16 dark:border-neutral-800 dark:bg-neutral-950 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHead target="bookings.home.team" label="Team" title={sectionText(sectionContent, 'title', undefined, '', HUB_COPY.team.title)} description={sectionText(sectionContent, 'description', undefined, '', HUB_COPY.team.description)} />
        {!info.team.length && <p className="mt-8 rounded-2xl border border-dashed border-neutral-300 p-10 text-center text-neutral-700 dark:border-neutral-700 dark:text-neutral-300">Staff who take bookings appear here.</p>}
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {info.team.map((p) => {
            const only = p.serviceIds.length === 1 ? services.find((s) => s.id === p.serviceIds[0] && s.open) : null;
            return (
              <li key={p.id} className="flex gap-4 rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
                <StaffPhoto name={p.name} image={p.image} color={look.primary} className="h-16 w-16 text-lg" />
                <div className="min-w-0">
                  <h3 className="font-bold text-neutral-950 dark:text-white">{p.name}</h3>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">{p.jobTitle}</p>
                  {p.bio && <p className="mt-2 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">{p.bio}</p>}
                  <Link href={only ? page('checkout', { listingId: only.id, staffId: p.id }) : page('services')} className="mt-2 inline-block text-sm font-semibold underline">Book {p.name.split(' ')[0]}</Link>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
