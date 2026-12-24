'use client';

import React from 'react';
import Link from 'next/link';
import { MapPinIcon } from '@heroicons/react/24/outline';
import { useBranches } from '@/components/site/automotive/home';
import { listingsUrl } from '@/components/site/automotive/ui';
import { Section } from '../../../shared';

const WORDS = { id: 'automotive2.home.locations', badge: 'Visit us', title: 'Our locations' };

/** The dealership's own branches. Hidden until it adds one. */
export default function TrendingLocations({ title }: { title?: string }) {
  const branches = useBranches();
  if (!branches.length) return null;
  return (
    <Section words={WORDS} title={title}>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{branches.map((b) => (
        <li key={b.id}><Link href={listingsUrl({ location: b.name })} className="block h-full overflow-hidden rounded-xl border border-slate-200 bg-white p-6 transition hover:border-amber-500 dark:border-slate-800 dark:bg-[#0F141C]">
          {b.image && <img src={b.image} alt="" loading="lazy" className="-mx-6 -mt-6 mb-5 h-44 w-[calc(100%+3rem)] max-w-none object-cover" />}
          <span className="flex items-center gap-2 text-lg font-bold"><MapPinIcon className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />{b.name}</span>
          <span className="mt-1 block text-sm text-slate-600 dark:text-slate-400">{[b.place, b.count ? `${b.count} ${b.count === 1 ? 'vehicle' : 'vehicles'}` : ''].filter(Boolean).join(' · ')}</span>
        </Link></li>
      ))}</ul>
    </Section>
  );
}
