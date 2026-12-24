'use client';

import React from 'react';
import TravelCard from '@/components/site/layouts/TravelLayout/body/components/TravelCard';
import { useStoreHref, type TravelPackage } from '@/components/site/layouts/TravelLayout/shared';
import { CARD, SECONDARY } from '@/components/site/travel/ui';

export default function DestinationView({ slug, place, trips }: {
  slug: string; trips: TravelPackage[];
  place: { name: string; country: string; description: string; longDescription: string | null; bannerImage: string; images: string[]; activities: string[]; bestTimeToVisit: string | null };
}) {
  const href = useStoreHref(slug);
  const cover = place.bannerImage || place.images[0];
  return (
    <main className="min-h-screen bg-slate-50 pb-20 text-slate-900 dark:bg-slate-950 dark:text-white">
      <header className="relative h-[55vh] min-h-[380px] overflow-hidden bg-slate-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {cover && <img src={cover} alt="" className="h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-black/40" />
        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-7xl px-4 pb-10 text-white sm:px-6">
          <p className="font-bold">{place.country}</p>
          <h1 className="font-serif text-4xl font-bold sm:text-6xl">{place.name}</h1>
          <p className="mt-3 max-w-2xl text-lg text-slate-100">{place.description}</p>
        </div>
      </header>
      <div className="mx-auto max-w-7xl space-y-12 px-4 pt-12 sm:px-6">
        {(place.longDescription || place.bestTimeToVisit || place.activities.length > 0) && (
          <section className={`${CARD} space-y-4`}>
            {place.longDescription && <p className="whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-200">{place.longDescription}</p>}
            {place.bestTimeToVisit && <p><strong>Best time to visit:</strong> {place.bestTimeToVisit}</p>}
            {place.activities.length > 0 && <p><strong>Things to do:</strong> {place.activities.join(', ')}</p>}
          </section>
        )}
        {place.images.length > 1 && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {place.images.slice(0, 9).map((src, i) => <img key={i} src={src} alt="" loading="lazy" className="h-48 w-full rounded-3xl object-cover" />)}
          </div>
        )}
        <section>
          <h2 className="font-serif text-3xl font-bold">Trips to {place.name}</h2>
          {trips.length ? (
            <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">{trips.map((p) => <TravelCard key={p.id} listing={p} />)}</div>
          ) : (
            <p className="mt-4">There is no trip on sale right now. <a href={href(`/travel/contact?about=${encodeURIComponent(`A trip to ${place.name}`)}`)} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">Ask us to plan one</a>.</p>
          )}
        </section>
        <a href={href('/travel/listings')} className={SECONDARY}>All trips</a>
      </div>
    </main>
  );
}
