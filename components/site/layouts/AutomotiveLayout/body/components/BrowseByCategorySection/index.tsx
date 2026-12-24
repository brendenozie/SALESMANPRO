'use client';

import React from 'react';
import Link from 'next/link';
import { useShowroom } from '@/components/site/automotive/home';
import { listingsUrl } from '@/components/site/automotive/ui';
import { Section } from '../../../shared';

const WORDS = { id: 'home.browse-category', badge: 'What are you looking for?', title: 'Browse by type' };

/** The types of vehicle on sale now, with how many there are of each. */
export default function BrowseByCategory({ title }: { title?: string }) {
  const { facets } = useShowroom();
  const types = (facets?.bodyTypes || []).slice(0, 8);
  const makes = (facets?.makes || []).slice(0, 12);
  if (!types.length && !makes.length) return null;
  return (
    <Section words={WORDS} title={title}>
      {types.length > 0 && <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">{types.map((t) => (
        <li key={t.name}><Link href={listingsUrl({ vehicleType: t.name })} className="block h-full rounded-3xl border border-gray-200 bg-white p-6 transition hover:-translate-y-1 hover:border-blue-500 hover:shadow-xl dark:border-gray-800 dark:bg-gray-900"><span className="block text-lg font-bold">{t.name}</span><span className="text-sm text-gray-600 dark:text-gray-400">{t.count} {t.count === 1 ? 'vehicle' : 'vehicles'}</span></Link></li>
      ))}</ul>}
      {makes.length > 0 && <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-3 font-bold">{makes.map((m) => <li key={m.name}><Link href={listingsUrl({ make: m.name })} className="underline-offset-4 hover:underline text-blue-700 dark:text-blue-300">{m.name}</Link></li>)}</ul>}
    </Section>
  );
}
