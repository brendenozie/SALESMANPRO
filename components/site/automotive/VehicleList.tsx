'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AdjustmentsHorizontalIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { isVehicleRental, readMileage, vehiclePrice, vehicleTitle } from '@/lib/automotive/vehicleStatus';
import type { PublicVehicle, VehicleFacets } from '@/lib/automotive/publicVehicles';
import { CARD, FIELD, formatPrice, LABEL, listingsUrl, PRIMARY, SECONDARY } from './ui';
import { useDealership } from './hooks';
import VehicleCard, { vehicleUrl } from './VehicleCard';

export type VehicleQuery = Record<string, string | undefined>;
const NAMES: Record<string, string> = {
  search: 'Search', make: 'Make', model: 'Model', vehicleType: 'Type', subcategory: 'Type', category: 'Category', fuelType: 'Fuel', transmission: 'Gearbox', condition: 'Condition', location: 'Location', minPrice: 'From', maxPrice: 'Up to',
  minYear: 'Year from', maxYear: 'Year to', maxMileage: 'Mileage up to', transactionType: '', featured: 'Featured', offers: 'Special offers', newArrivals: 'New arrivals', financing: 'Financing available', available: 'Available now',
};

/** The listings page: filters, sorting, paging and comparing. The server has already chosen the vehicles. */
export default function VehicleList({ items, total, page, pages, query, facets, categoryName }: { items: PublicVehicle[]; total: number; page: number; pages: number; query: VehicleQuery; facets: VehicleFacets; categoryName?: string }) {
  const router = useRouter();
  const { currency } = useDealership();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<VehicleQuery>(query);
  const [compare, setCompare] = useState<PublicVehicle[]>([]);
  const [comparing, setComparing] = useState(false);
  useEffect(() => { setDraft(query); }, [query]);

  const go = (change: VehicleQuery) => router.push(listingsUrl({ ...query, page: undefined, ...change }));
  const active = Object.entries(query).filter(([k, v]) => v && k in NAMES);
  const bind = (key: string) => ({ value: draft[key] || '', onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setDraft((d) => ({ ...d, [key]: e.target.value })) });
  const choice = (key: string, label: string, options: { name: string; count: number }[]) => options.length === 0 ? null : (
    <label className={LABEL}>{label}
      <select className={FIELD} {...bind(key)}>
        <option value="">Any</option>
        {draft[key] && !options.some((o) => o.name.toLowerCase() === draft[key]!.toLowerCase()) && <option value={draft[key]}>{draft[key]}</option>}
        {options.map((o) => <option key={o.name} value={o.name}>{o.name} ({o.count})</option>)}
      </select>
    </label>
  );
  const range = (from: string, to: string, label: string) => (
    <fieldset><legend className={LABEL}>{label}</legend>
      <div className="flex gap-2"><input aria-label={`${label} from`} type="number" inputMode="numeric" min={0} placeholder="From" className={FIELD} {...bind(from)} /><input aria-label={`${label} to`} type="number" inputMode="numeric" min={0} placeholder="To" className={FIELD} {...bind(to)} /></div>
    </fieldset>
  );
  const chip = (key: string, value: string) => {
    if (key === 'transactionType') return value === 'RENT' ? 'For rent' : 'For sale';
    if (value === 'true') return NAMES[key];
    if (key === 'category') return categoryName || value;
    const shown = /Price$/.test(key) ? formatPrice(Number(value), currency) : key === 'maxMileage' ? `${Number(value).toLocaleString('en-US')} km` : value;
    return `${NAMES[key]}: ${shown}`;
  };
  const near = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);

  return (
    <div className="lg:grid lg:grid-cols-[17rem_1fr] lg:items-start lg:gap-8">
      <div className="mb-4 flex gap-3 lg:hidden">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`${SECONDARY} flex-1`}><AdjustmentsHorizontalIcon className="h-5 w-5" /> Filters{active.length ? ` (${active.length})` : ''}</button>
      </div>
      <form className={`${CARD} mb-6 space-y-4 p-5 lg:mb-0 lg:block ${open ? 'block' : 'hidden'}`} onSubmit={(e) => { e.preventDefault(); setOpen(false); go(draft); }}>
        <label className={LABEL}>Search<input type="search" className={FIELD} placeholder="Make, model or year" {...bind('search')} /></label>
        {facets.hasRentals && facets.hasSales && <label className={LABEL}>For<select className={FIELD} {...bind('transactionType')}><option value="">Sale or rent</option><option value="SALE">Sale</option><option value="RENT">Rent</option></select></label>}
        {choice('make', 'Make', facets.makes)}
        {choice('vehicleType', 'Type', facets.bodyTypes)}
        {range('minPrice', 'maxPrice', `Price (${currency})`)}
        {range('minYear', 'maxYear', 'Year')}
        <label className={LABEL}>Mileage up to (km)<input type="number" inputMode="numeric" min={0} step={5000} className={FIELD} {...bind('maxMileage')} /></label>
        {choice('fuelType', 'Fuel', facets.fuelTypes)}
        {choice('transmission', 'Gearbox', facets.transmissions)}
        {choice('condition', 'Condition', facets.conditions)}
        {choice('location', 'Location', facets.locations)}
        <button type="submit" className={`${PRIMARY} w-full`}>Show vehicles</button>
      </form>

      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm font-semibold">{total} {total === 1 ? 'vehicle' : 'vehicles'}</p>
          <label className="flex items-center gap-2 whitespace-nowrap text-sm">Sort by
            <select className={`${FIELD} mt-0 w-auto`} value={query.sort || 'newest'} onChange={(e) => go({ sort: e.target.value })}>
              <option value="newest">Newest</option><option value="priceAsc">Price, low to high</option><option value="priceDesc">Price, high to low</option><option value="yearDesc">Year, newest</option><option value="mileage">Mileage, lowest</option>
            </select>
          </label>
        </div>
        {active.length > 0 && (
          <div className="mb-5 flex flex-wrap gap-2">
            {active.map(([k, v]) => <button key={k} type="button" onClick={() => go({ [k]: undefined })} aria-label={`Remove filter ${chip(k, v!)}`} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900">{chip(k, v!)}<XMarkIcon className="h-3.5 w-3.5" /></button>)}
            <Link href={listingsUrl()} className="px-2 py-1.5 text-xs font-semibold underline">Clear all</Link>
          </div>
        )}
        {items.length === 0 ? (
          <div className={`${CARD} px-6 py-16 text-center`}>
            <h2 className="text-lg font-bold">{active.length ? 'No vehicles match' : 'No vehicles are listed yet'}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">{active.length ? 'Try removing a filter, or tell us what you are looking for.' : 'Tell us what you are looking for and we will let you know.'}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">{active.length > 0 && <Link href={listingsUrl()} className={PRIMARY}>Show all vehicles</Link>}<Link href="/automotive/contact" className={SECONDARY}>Contact us</Link></div>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((v) => {
              const compared = compare.some((c) => c.id === v.id);
              return <VehicleCard key={v.id} vehicle={v} compared={compared} onCompare={() => setCompare(compared ? compare.filter((c) => c.id !== v.id) : [...compare.slice(-2), v])} />;
            })}
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Pages" className="mt-10 flex flex-wrap justify-center gap-2">
            {near.map((n, i) => (
              <React.Fragment key={n}>
                {i > 0 && n - near[i - 1] > 1 && <span className="px-1 py-2">…</span>}
                <Link href={listingsUrl({ ...query, page: n })} aria-current={n === page ? 'page' : undefined} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${n === page ? 'border-transparent bg-[color:var(--accent)] text-[color:var(--accent-ink)]' : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>{n}</Link>
              </React.Fragment>
            ))}
          </nav>
        )}
      </div>

      {compare.length > 0 && !comparing && (
        <div className="fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-slate-900 p-3 pl-5 text-sm font-semibold text-white shadow-2xl dark:bg-slate-800 lg:bottom-6">
          {compare.length === 1 ? 'Choose another to compare' : `${compare.length} vehicles`}
          <span className="flex gap-2"><button type="button" onClick={() => setCompare([])} className="rounded-xl px-3 py-2 hover:bg-white/10">Clear</button><button type="button" disabled={compare.length < 2} onClick={() => setComparing(true)} className="rounded-xl bg-white px-4 py-2 text-slate-900 disabled:opacity-50">Compare</button></span>
        </div>
      )}
      {comparing && <Comparison vehicles={compare} currency={currency} onClose={() => setComparing(false)} />}
    </div>
  );
}

function Comparison({ vehicles, currency, onClose }: { vehicles: PublicVehicle[]; currency: string; onClose: () => void }) {
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [onClose]);
  const rows: [string, (v: PublicVehicle) => React.ReactNode][] = [
    ['Price', (v) => `${formatPrice(vehiclePrice(v), currency)}${isVehicleRental(v) ? ' a day' : ''}`], ['Year', (v) => v.year], ['Mileage', (v) => { const km = readMileage(v.mileage); return km === null ? null : `${km.toLocaleString('en-US')} km`; }],
    ['Type', (v) => v.type], ['Condition', (v) => v.condition], ['Fuel', (v) => v.fuelType], ['Gearbox', (v) => v.transmission], ['Drive', (v) => v.drivetrain], ['Engine', (v) => (v.engineSize ? `${v.engineSize} L` : v.engineType)],
    ['Power', (v) => (v.horsepower ? `${v.horsepower} hp` : null)], ['Previous owners', (v) => v.previousOwners], ['Location', (v) => v.locationName], ['Availability', (v) => (v.stage === 'RESERVED' ? 'Reserved' : 'Available')],
  ];
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Compare vehicles" onClick={onClose}>
      <div className={`${CARD} max-h-[90vh] w-full max-w-4xl overflow-auto p-5`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-bold">Compare vehicles</h2><button type="button" autoFocus onClick={onClose} aria-label="Close" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><XMarkIcon className="h-5 w-5" /></button></div>
        <table className="w-full text-left text-sm">
          <thead><tr><th className="py-3 pr-4"><span className="sr-only">Detail</span></th>{vehicles.map((v) => <th key={v.id} className="min-w-[9rem] py-3 pr-4 align-top font-bold"><Link href={vehicleUrl(v)} className="underline">{vehicleTitle(v)}</Link></th>)}</tr></thead>
          <tbody>{rows.filter(([, get]) => vehicles.some((v) => get(v) !== null && get(v) !== undefined && get(v) !== '')).map(([label, get]) => (
            <tr key={label} className="border-t border-slate-200 dark:border-slate-800"><th scope="row" className="py-3 pr-4 font-medium text-slate-600 dark:text-slate-400">{label}</th>{vehicles.map((v) => <td key={v.id} className="py-3 pr-4 font-semibold">{get(v) ?? '–'}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
