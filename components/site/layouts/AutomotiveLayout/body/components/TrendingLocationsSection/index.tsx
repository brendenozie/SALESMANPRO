'use client';

import React from 'react';
import Link from 'next/link';
import { MapPinIcon } from '@heroicons/react/24/outline';
import { useBranches } from '@/components/site/automotive/home';
import { listingsUrl } from '@/components/site/automotive/ui';
import { Section } from '../../../shared';

const WORDS = { id: 'home.trending-locations', badge: 'Visit us', title: 'Our locations' };

/** The dealership's own branches. Hidden until it adds one. */
export default function TrendingLocations({ title }: { title?: string }) {
  const branches = useBranches();
  if (!branches.length) return null;
  return (
    <Section words={WORDS} title={title}>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{branches.map((b) => (
        <li key={b.id}><Link href={listingsUrl({ location: b.name })} className="block h-full overflow-hidden rounded-3xl border border-gray-200 bg-white p-6 transition hover:-translate-y-1 hover:border-blue-500 hover:shadow-xl dark:border-gray-800 dark:bg-gray-900">
          {b.image && <img src={b.image} alt="" loading="lazy" className="-mx-6 -mt-6 mb-5 h-44 w-[calc(100%+3rem)] max-w-none object-cover" />}
          <span className="flex items-center gap-2 text-lg font-bold"><MapPinIcon className="h-5 w-5 shrink-0 text-blue-700 dark:text-blue-300" />{b.name}</span>
          <span className="mt-1 block text-sm text-gray-600 dark:text-gray-400">{[b.place, b.count ? `${b.count} ${b.count === 1 ? 'vehicle' : 'vehicles'}` : ''].filter(Boolean).join(' · ')}</span>
        </Link></li>
      ))}</ul>
    </Section>
  );
}
