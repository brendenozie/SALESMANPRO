'use client';

import React from 'react';
import TravelCard from '@/components/site/layouts/TravelLayout/body/components/TravelCard';
import { formatMoney, useStoreHref, type TravelPackage } from '@/components/site/layouts/TravelLayout/shared';
import TripFilters, { tripQuery, type TripQuery } from '@/components/site/travel/TripFilters';
import TravelPage from '@/components/site/travel/Page';

export interface Experience { id: string; name: string; description: string; price: number; image: string }

export default function TripList({ slug, name, trips, experiences, categories, destinations, currency, query, page, pages, total }: {
  slug: string; name: string; trips: TravelPackage[]; experiences: Experience[]; categories: string[]; destinations: Array<{ slug: string; name: string }>;
  currency: string; query: TripQuery; page: number; pages: number; total: number;
}) {
  const href = useStoreHref(slug);
  const at = (n: number) => { const q = tripQuery(query); return href(`/travel/listings${q}${n > 1 ? `${q ? '&' : '?'}page=${n}` : ''}`); };
  const pager = 'rounded-full border border-slate-300 px-5 py-2.5 font-semibold hover:bg-slate-200 dark:border-slate-700 dark:hover:bg-slate-800';
  return (
    <TravelPage title="Trips" intro={`Choose a trip with ${name}, pick a date and book online.`}>
      <TripFilters query={query} categories={categories} destinations={destinations} currency={currency} onApply={(q) => window.location.assign(href(`/travel/listings${tripQuery(q)}`))} />
      <p role="status" className="mb-6 mt-10 font-semibold text-slate-700 dark:text-slate-200">{total === 0 ? 'No trips match. Try fewer filters, or ask us for a trip made for you.' : `${total} ${total === 1 ? 'trip' : 'trips'}`}</p>
      {total === 0 && <a href={href('/travel/contact')} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">Contact us</a>}
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">{trips.map((p) => <TravelCard key={p.id} listing={p} />)}</div>
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-12 flex items-center justify-center gap-4">
          {page > 1 && <a href={at(page - 1)} className={pager}>Previous</a>}
          <span>Page {page} of {pages}</span>
          {page < pages && <a href={at(page + 1)} className={pager}>Next</a>}
        </nav>
      )}
      {experiences.length > 0 && (
        <section className="mt-20">
          <h2 className="font-serif text-3xl font-bold">More experiences</h2>
          <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
            {experiences.map((x) => (
              <a key={x.id} href={href(`/travel/listings/${x.id}`)} className="group overflow-hidden rounded-[2rem] border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className="h-52 bg-slate-200 dark:bg-slate-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {x.image && <img src={x.image} alt="" loading="lazy" className="h-full w-full object-cover" />}
                </div>
                <div className="p-6"><h3 className="font-serif text-xl font-bold">{x.name}</h3>{x.price > 0 && <p className="mt-1 font-semibold">{formatMoney(currency, x.price)}</p>}<p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{x.description}</p></div>
              </a>
            ))}
          </div>
        </section>
      )}
    </TravelPage>
  );
}
