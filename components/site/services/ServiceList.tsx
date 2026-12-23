'use client';

import React from 'react';
import Link from 'next/link';
import { useStoreContext } from '@/contexts/StoreContext';
import ServiceCard from './ServiceCard';
import { useStoreUrl } from './useServiceBooking';

interface Props {
  services: any[];
  categories: string[];
  filters: { search: string; category: string; sort: string };
  page: number;
  pages: number;
  total: number;
  currency: string;
}

export default function ServiceList({ services, categories, filters, page, pages, total, currency }: Props) {
  const { storeFormData } = useStoreContext();
  const storeUrl = useStoreUrl();
  const primary = storeFormData?.themeSettings?.primaryColor || '#4F46E5';
  const here = '/service-provider/products';
  const query = (extra: Record<string, any>) => {
    const q: Record<string, any> = { ...filters, sort: filters.sort === 'newest' ? '' : filters.sort, ...extra };
    return Object.fromEntries(Object.entries(q).filter(([, v]) => v !== '' && v != null));
  };
  const field = 'rounded-xl border border-gray-300 bg-white px-3.5 py-3 text-base text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100';
  const filtered = Boolean(filters.search || filters.category);

  return (
    <div className="min-h-[60vh] bg-gray-50 dark:bg-gray-950">
      <div className="mx-auto max-w-6xl px-4 py-10 text-gray-900 dark:text-gray-100 sm:px-6">
        <h1 className="text-3xl font-bold">Services</h1>
        <form action={storeUrl(here)} className="mt-6 flex flex-col gap-3 sm:flex-row">
          <label className="flex-1">
            <span className="sr-only">Search services</span>
            <input type="search" name="search" defaultValue={filters.search} placeholder="Search services" className={`${field} w-full`} />
          </label>
          {categories.length > 1 && (
            <label>
              <span className="sr-only">Category</span>
              <select name="category" defaultValue={filters.category} className={`${field} w-full`}>
                <option value="">All categories</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          )}
          <label>
            <span className="sr-only">Sort</span>
            <select name="sort" defaultValue={filters.sort} className={`${field} w-full`}>
              <option value="newest">Newest</option>
              <option value="priceAsc">Price: low to high</option>
              <option value="priceDesc">Price: high to low</option>
            </select>
          </label>
          <button type="submit" className="rounded-xl px-6 py-3 font-semibold text-white" style={{ backgroundColor: primary }}>Search</button>
        </form>

        {services.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-gray-300 p-10 text-center dark:border-gray-700">
            <p className="font-semibold">{filtered ? 'No services match your search.' : 'No services are listed yet.'}</p>
            <Link href={storeUrl(filtered ? here : '/service-provider/contact')} className="mt-3 inline-block underline">
              {filtered ? 'See all services' : `Contact ${storeFormData?.name || 'the business'}`}
            </Link>
          </div>
        ) : (
          <>
            <p className="mt-6 text-sm text-gray-600 dark:text-gray-400">{total} service{total === 1 ? '' : 's'}</p>
            <div className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((s) => <ServiceCard key={s.id} service={s} currency={currency} primaryColor={primary} />)}
            </div>
          </>
        )}

        {pages > 1 && (
          <nav aria-label="Pages" className="mt-8 flex items-center justify-center gap-4">
            {page > 1 && <Link className="underline" href={storeUrl(here, query({ page: page - 1 }))}>Previous</Link>}
            <span className="text-sm">Page {page} of {pages}</span>
            {page < pages && <Link className="underline" href={storeUrl(here, query({ page: page + 1 }))}>Next</Link>}
          </nav>
        )}
      </div>
    </div>
  );
}
