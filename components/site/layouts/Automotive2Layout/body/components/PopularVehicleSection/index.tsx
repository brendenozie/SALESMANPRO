'use client';

import React from 'react';
import Link from 'next/link';
import { EditableElement } from '@/contexts/EditableContentContext';
import { useShowroom } from '@/components/site/automotive/home';
import { useVehicles } from '@/components/site/automotive/hooks';
import { listingsUrl } from '@/components/site/automotive/ui';
import AutomotiveCard from '../AutomotiveCard';
import { Section } from '../../../shared';

const WORDS = { id: 'automotive2.home.popular', badge: 'Just in', title: 'Latest arrivals' };

/** The newest vehicles. Hidden while there are too few to differ from the featured ones. */
export default function PopularVehicles({ title, limit }: { title?: string; limit?: number }) {
  const { total } = useShowroom();
  const { vehicles } = useVehicles(total > 3 ? { limit: String(Math.min(12, Math.max(3, Number(limit) || 6))), sort: 'newest', available: 'true' } : null);
  if (total <= 3 || !vehicles.length) return null;
  return (
    <Section words={WORDS} title={title} aside={<Link href={listingsUrl({ sort: 'newest' })} className="font-bold underline underline-offset-4 text-amber-700 dark:text-amber-400"><EditableElement targetId="automotive2.home.popular.ctaText" label="Link text" defaultValue="See all vehicles" inline>{(val) => <span>{val}</span>}</EditableElement></Link>}>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{vehicles.map((v) => <AutomotiveCard key={v.id} item={v} />)}</div>
    </Section>
  );
}
