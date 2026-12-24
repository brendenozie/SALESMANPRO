'use client';

import React, { useState } from 'react';
import { FIELD, LABEL, PRIMARY, SECONDARY } from './ui';

export interface TripQuery { search?: string; category?: string; destination?: string; date?: string; guests?: string; maxPrice?: string; sort?: string }
export const tripQuery = (q: TripQuery) => {
  const params = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]).toString();
  return params ? `?${params}` : '';
};

/** Every filter is answered by the server from the store's own packages and departures. */
export default function TripFilters({ query = {}, categories, destinations, currency, onApply }: {
  query?: TripQuery; categories: string[]; destinations: Array<{ slug: string; name: string }>; currency?: string; onApply: (q: TripQuery) => void;
}) {
  const [q, setQ] = useState<TripQuery>(query);
  const set = (key: keyof TripQuery) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setQ((old) => ({ ...old, [key]: e.target.value }));
  return (
    <form onSubmit={(e) => { e.preventDefault(); onApply(q); }} className="grid grid-cols-1 gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-lg dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4">
      <label className="sm:col-span-2"><span className={LABEL}>Search</span><input type="search" value={q.search || ''} onChange={set('search')} placeholder="Trip, place or activity" className={FIELD} /></label>
      <label><span className={LABEL}>Destination</span>
        <select value={q.destination || ''} onChange={set('destination')} className={FIELD}><option value="">Anywhere</option>{destinations.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}</select>
      </label>
      <label><span className={LABEL}>Type of trip</span>
        <select value={q.category || ''} onChange={set('category')} className={FIELD}><option value="">Any</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>
      </label>
      <label><span className={LABEL}>Leaving on or after</span><input type="date" value={q.date || ''} onChange={set('date')} className={FIELD} /></label>
      <label><span className={LABEL}>Travellers</span><input type="number" min={1} max={500} value={q.guests || ''} onChange={set('guests')} placeholder="Any" className={FIELD} /></label>
      <label><span className={LABEL}>Highest price{currency ? ` (${currency})` : ''}</span><input type="number" min={0} value={q.maxPrice || ''} onChange={set('maxPrice')} placeholder="Any" className={FIELD} /></label>
      <label><span className={LABEL}>Order</span>
        <select value={q.sort || ''} onChange={set('sort')} className={FIELD}><option value="">Newest first</option><option value="priceAsc">Lowest price</option><option value="priceDesc">Highest price</option><option value="rating">Best rated</option></select>
      </label>
      <div className="flex gap-3 sm:col-span-2 lg:col-span-4">
        <button type="submit" className={PRIMARY}>Show trips</button>
        {Object.values(q).some(Boolean) && <button type="button" onClick={() => { setQ({}); onApply({}); }} className={SECONDARY}>Clear</button>}
      </div>
    </form>
  );
}
