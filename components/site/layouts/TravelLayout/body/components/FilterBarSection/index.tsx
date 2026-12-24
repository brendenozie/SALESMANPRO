'use client';

import React from 'react';
import TripFilters, { tripQuery } from '@/components/site/travel/TripFilters';
import { SectionHeading, SectionShell, useStoreHref, type SectionProps, type TravelHome } from '../../../shared';

export default function FilterBar({ home, title, subtitle }: SectionProps & { home?: TravelHome | null }) {
  const href = useStoreHref();
  return (
    <SectionShell>
      <SectionHeading id="filter" title={title} subtitle={subtitle} defaults={{ badge: 'Search', title: 'Find a trip that fits' }} />
      <TripFilters categories={home?.categories || []} destinations={home?.destinations || []} currency={home?.packages[0]?.currency || undefined} onApply={(q) => window.location.assign(href(`/travel/listings${tripQuery(q)}`))} />
    </SectionShell>
  );
}
