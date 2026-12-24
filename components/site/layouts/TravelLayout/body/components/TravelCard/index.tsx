'use client';

import React from 'react';
import { ClockIcon, MapPinIcon, StarIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import { formatDay, formatMoney, useStoreHref, type TravelPackage } from '../../../shared';

/** One package: its real price, place, next departure and rating. Nothing is filled in when the store has not said it. */
export default function TravelCard({ listing: p }: { listing: TravelPackage }) {
  const href = useStoreHref();
  const place = p.destinations?.[0];
  const next = p.departures?.find((d: any) => d.remainingSeats > 0);
  const full = p.departures?.length > 0 && !next;
  return (
    <a
      href={href(`/travel/listings/${p.id}`)}
      className="group flex h-full flex-col overflow-hidden rounded-[2rem] border border-slate-100 bg-white shadow-sm transition-shadow duration-300 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="relative h-64 w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.images?.[0] && <img src={p.images[0]} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />}
        {p.category && <span className="absolute left-4 top-4 rounded-xl bg-black/65 px-3 py-1.5 text-xs font-bold text-white">{p.category}</span>}
        <span className="absolute bottom-4 right-4 rounded-2xl bg-slate-950/90 px-4 py-2 text-sm font-black text-white">
          {formatMoney(p.currency, p.price)}
          <span className="ml-1 text-xs font-medium text-slate-300">per adult</span>
        </span>
      </div>
      <div className="flex flex-1 flex-col p-6">
        <div className="mb-2 flex items-center justify-between gap-3 text-xs font-bold">
          <span className="flex min-w-0 items-center gap-1 text-indigo-600 dark:text-indigo-400">
            {place && <><MapPinIcon className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{place.name}, {place.country}</span></>}
          </span>
          {p.rating ? (
            <span className="flex shrink-0 items-center gap-1 text-slate-700 dark:text-slate-200">
              <StarIcon className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />{p.rating} ({p.reviewCount})
            </span>
          ) : null}
        </div>
        <h3 className="line-clamp-2 font-serif text-xl font-bold text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">{p.name}</h3>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{p.description}</p>
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-4 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="flex items-center gap-1"><ClockIcon className="h-4 w-4" aria-hidden="true" />{p.duration}</span>
          {next && <span className="flex items-center gap-1"><UserGroupIcon className="h-4 w-4" aria-hidden="true" />{formatDay(next.departureDate)}, {next.remainingSeats} left</span>}
          {full && <span className="font-bold text-rose-600 dark:text-rose-400">Fully booked</span>}
        </div>
      </div>
    </a>
  );
}
