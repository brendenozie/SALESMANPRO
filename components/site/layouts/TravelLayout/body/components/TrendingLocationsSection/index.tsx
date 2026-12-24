'use client';

import React, { useRef } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/solid';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, SectionHeading, SectionShell, type SectionProps, type TravelHome } from '../../../shared';

const DestinationCard = ({ d }: { d: TravelHome['destinations'][number] }) => {
  const { buildUrl } = useEditableContent();
  return (
    <a
      href={buildUrl(`/travel/destinations/${d.id}`)}
      className="group relative h-[400px] w-[290px] flex-shrink-0 snap-start overflow-hidden rounded-[2rem] bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {d.image && <img src={d.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" />}
      <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 p-7 text-white">
        <span className="text-sm font-bold">{d.country}</span>
        <span className="mt-1 block font-serif text-3xl font-bold">{d.name}</span>
        <span className="mt-2 block text-sm text-slate-200">{d.packages === 0 ? 'Ask us about this place' : `${d.packages} ${d.packages === 1 ? 'trip' : 'trips'}`}</span>
      </span>
    </a>
  );
};

export default function TrendingLocations({ destinations = [], title, subtitle }: SectionProps & { destinations?: TravelHome['destinations'] }) {
  const { isEditorMode, buildUrl } = useEditableContent();
  const row = useRef<HTMLDivElement>(null);
  if (destinations.length === 0 && !isEditorMode) return null;
  const scroll = (by: number) => row.current?.scrollBy({ left: by, behavior: 'smooth' });
  const arrow = 'rounded-full border border-slate-300 p-3 text-slate-900 hover:bg-slate-900 hover:text-white dark:border-slate-700 dark:text-white dark:hover:bg-white dark:hover:text-slate-900';
  return (
    <SectionShell id="destinations">
      <SectionHeading id="trendingLocations" title={title} subtitle={subtitle} defaults={{ badge: 'Where we go', title: 'Destinations' }}>
        <div className="flex items-center gap-4">
          <a href={buildUrl('/travel/listings')} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
            <EditableElement targetId="travel.home.trendingLocations.viewAll" label="View all link" defaultValue="See all trips" inline>{(val) => <>{val}</>}</EditableElement>
          </a>
          {destinations.length > 3 && (
          <div className="flex gap-3">
            <button type="button" onClick={() => scroll(-340)} aria-label="Previous destinations" className={arrow}><ChevronLeftIcon className="h-5 w-5" /></button>
            <button type="button" onClick={() => scroll(340)} aria-label="More destinations" className={arrow}><ChevronRightIcon className="h-5 w-5" /></button>
          </div>
          )}
        </div>
      </SectionHeading>
      {destinations.length === 0 ? (
        <EmptyInEditor>Destinations you publish appear here</EmptyInEditor>
      ) : (
        <div ref={row} className="flex snap-x gap-6 overflow-x-auto pb-4">
          {destinations.map((d) => <DestinationCard key={d.id} d={d} />)}
        </div>
      )}
    </SectionShell>
  );
}
