'use client';

import React from 'react';
import Link from 'next/link';
import { useShowroom } from '@/components/site/automotive/home';
import { listingsUrl } from '@/components/site/automotive/ui';
import { Section } from '../../../shared';

const WORDS = { id: 'automotive2.home.categories', badge: 'What are you looking for?', title: 'Browse by type' };

/** The types of vehicle on sale now, with how many there are of each. */
export default function BrowseByCategory({ title }: { title?: string }) {
  const { facets } = useShowroom();
  const types = (facets?.bodyTypes || []).slice(0, 8);
  const makes = (facets?.makes || []).slice(0, 12);
  if (!types.length && !makes.length) return null;
  return (
    <Section words={WORDS} title={title}>
      {types.length > 0 && <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">{types.map((t) => (
        <li key={t.name}><Link href={listingsUrl({ vehicleType: t.name })} className="block h-full rounded-xl border border-slate-200 bg-white p-6 transition hover:border-amber-500 dark:border-slate-800 dark:bg-[#0F141C]"><span className="block text-lg font-bold">{t.name}</span><span className="text-sm text-slate-600 dark:text-slate-400">{t.count} {t.count === 1 ? 'vehicle' : 'vehicles'}</span></Link></li>
      ))}</ul>}
      {makes.length > 0 && <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-3 font-bold">{makes.map((m) => <li key={m.name}><Link href={listingsUrl({ make: m.name })} className="underline-offset-4 hover:underline text-amber-700 dark:text-amber-400">{m.name}</Link></li>)}</ul>}
    </Section>
  );
}
