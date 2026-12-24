'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { useStoreHref, useTravelHome } from '@/components/site/layouts/TravelLayout/shared';
import TravelPage from '@/components/site/travel/Page';

export default function TripTypesPage() {
  const { slug } = useParams() as { slug: string };
  const href = useStoreHref(slug);
  const { home, loading } = useTravelHome(slug);
  return (
    <TravelPage title="Types of trip">
      {loading ? <p>Loading…</p> : !home?.categories.length ? <p><a href={href('/travel/listings')} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">See all trips</a></p> : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {home.categories.map((c) => {
            const trips = home.packages.filter((p) => p.category?.trim() === c);
            return (
              <li key={c}>
                <a href={href(`/travel/listings?category=${encodeURIComponent(c)}`)} className="group relative flex h-64 items-end overflow-hidden rounded-[2rem] bg-slate-800 p-7 text-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {trips[0]?.images[0] && <img src={trips[0].images[0]} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                  <span className="relative"><span className="block font-serif text-2xl font-bold">{c}</span>{trips.length} {trips.length === 1 ? 'trip' : 'trips'}</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </TravelPage>
  );
}
