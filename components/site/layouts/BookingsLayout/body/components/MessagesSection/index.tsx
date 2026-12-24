'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ClockIcon } from '@heroicons/react/24/outline';
import { sectionText, useBookingSite, type SiteService } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { Dialog } from '@/components/site/services/siteParts';
import { HUB_COPY } from '@/lib/website-builder/registry/booking-copy';
import BookingForm from '../../../components/BookingForm';
import SectionHead from '../SectionHead';

const SHOWN = 9;

/** The services this business offers, each bookable from here. */
export default function ServicesSection({ marketplaceListings, sectionContent }: { marketplaceListings?: any[] | null; slug?: string; themeSettings?: any; sectionContent?: any }) {
  const { look, services, currency, page, store, editing } = useBookingSite(marketplaceListings);
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState<SiteService | null>(null);
  const categories = useMemo(() => [...new Set(services.map((s) => s.category).filter(Boolean))], [services]);
  const list = services.filter((s) => !category || s.category === category);
  if (!services.length && !editing) return null;
  const pill = 'whitespace-nowrap rounded-xl border px-4 py-2.5 text-sm font-semibold';

  return (
    <section id="services" className="scroll-mt-24 border-b border-neutral-200 bg-neutral-50 py-16 dark:border-neutral-800 dark:bg-neutral-950 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHead target="bookings.home.services" label="Services" title={sectionText(sectionContent, 'title', undefined, '', HUB_COPY.services.title)} description={sectionText(sectionContent, 'description', undefined, '', HUB_COPY.services.description)} />
        {categories.length > 1 && (
          <div className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter by category">
            {['', ...categories].map((c) => (
              <button key={c || 'all'} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={`${pill} ${category === c ? 'border-transparent text-white' : 'border-neutral-300 bg-white text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200'}`} style={category === c ? { backgroundColor: look.primary } : undefined}>
                {c || 'All'}
              </button>
            ))}
          </div>
        )}
        {services.length === 0 && <p className="mt-8 rounded-2xl border border-dashed border-neutral-300 p-10 text-center text-neutral-700 dark:border-neutral-700 dark:text-neutral-300">Add services in your dashboard and they appear here.</p>}
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {list.slice(0, SHOWN).map((s) => (
            <article key={s.id} className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
              {s.image && <img src={s.image} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />}
              <div className="flex flex-1 flex-col p-5">
                <h3 className="text-lg font-bold text-neutral-950 dark:text-white"><Link href={page(`products/${s.id}`)} className="hover:underline">{s.name}</Link></h3>
                {s.description && <p className="mt-1.5 line-clamp-2 leading-relaxed text-neutral-700 dark:text-neutral-300">{s.description}</p>}
                <div className="mt-auto flex items-end justify-between gap-4 pt-5">
                  <div>
                    <p className="text-lg font-extrabold tabular-nums text-neutral-950 dark:text-white">{formatMoney(s.price, currency)}</p>
                    {s.duration && <p className="flex items-center gap-1 text-sm text-neutral-600 dark:text-neutral-400"><ClockIcon className="h-4 w-4" aria-hidden /> {s.duration}</p>}
                  </div>
                  {s.open ? (
                    <button type="button" onClick={() => setSelected(s)} aria-label={`Book ${s.name}`} className="rounded-xl px-5 py-2.5 text-sm font-bold text-white" style={{ backgroundColor: look.primary }}>Book</button>
                  ) : (
                    <span className="text-sm text-neutral-600 dark:text-neutral-400">Not taking bookings</span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
        {list.length > SHOWN && (
          <Link href={page('services', category ? { category } : undefined)} className="mt-8 inline-block rounded-xl border border-neutral-300 bg-white px-6 py-3 font-bold text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white">See all {list.length} services</Link>
        )}
      </div>
      {selected && (
        <Dialog label={`Book ${selected.name}`} onClose={() => setSelected(null)} className="rounded-t-3xl bg-white dark:bg-neutral-900 sm:max-w-3xl sm:rounded-3xl">
          <div className="grid md:grid-cols-[2fr_3fr]">
            <div className="border-b border-neutral-200 p-5 dark:border-neutral-800 sm:p-7 md:border-b-0 md:border-r">
              {selected.image && <img src={selected.image} alt="" className="mb-4 hidden aspect-[4/3] w-full rounded-2xl object-cover md:block" />}
              <h3 className="pr-10 text-xl font-extrabold text-neutral-950 dark:text-white md:pr-0">{selected.name}</h3>
              <p className="mt-1 font-bold text-neutral-900 dark:text-white">{[formatMoney(selected.price, currency), selected.duration].filter(Boolean).join(', ')}</p>
              {selected.description && <p className="mt-3 line-clamp-6 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">{selected.description}</p>}
              <Link href={page(`products/${selected.id}`)} className="mt-3 inline-block text-sm font-semibold underline">Packages, extras and reviews</Link>
            </div>
            <div className="min-w-0 p-5 sm:p-7"><BookingForm service={selected} companyId={store.id} color={look.primary} /></div>
          </div>
        </Dialog>
      )}
    </section>
  );
}
