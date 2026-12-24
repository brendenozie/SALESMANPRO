'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { sectionText, useBookingSite, type SiteService } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { Dialog } from '@/components/site/services/siteParts';
import { SALON_COPY } from '@/lib/website-builder/registry/booking-copy';
import BookingForm from '../../../components/BookingForm';
import SectionHead from '../SectionHead';

/** Signature treatments, shown as tall photographs. The full list is in the treatment menu below. */
export default function TreatmentsSection({ marketplaceListings, sectionContent }: { marketplaceListings?: any[] | null; slug?: string; themeSettings?: any; sectionContent?: any }) {
  const { look, services, currency, page, store, editing } = useBookingSite(marketplaceListings);
  const [selected, setSelected] = useState<SiteService | null>(null);
  // Photographs carry this section, so treatments that have one come first.
  const shown = [...services].sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image))).slice(0, 6);
  if (!services.length && !editing) return null;

  return (
    <section id="services" className="scroll-mt-24 bg-stone-50 py-20 dark:bg-stone-950 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead center target="salon.home.services" label="Treatments" title={sectionText(sectionContent, 'title', undefined, '', SALON_COPY.services.title)} description={sectionText(sectionContent, 'description', undefined, '', SALON_COPY.services.description)} />
        {!services.length && <p className="mt-10 rounded-3xl border border-dashed border-stone-300 p-10 text-center text-stone-700 dark:border-stone-700 dark:text-stone-300">Add treatments in your dashboard and they appear here.</p>}
        <div className="mt-12 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s) => (
            <article key={s.id}>
              <Link href={page(`products/${s.id}`)} className="group block">
                <div className="overflow-hidden rounded-[2rem] bg-stone-200 dark:bg-stone-800">
                  {s.image ? <img src={s.image} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover transition-transform duration-700 motion-safe:group-hover:scale-[1.03]" /> : <div className="flex aspect-[4/5] items-center justify-center p-6 text-center font-serif text-3xl text-stone-600 dark:text-stone-300">{s.name}</div>}
                </div>
                <h3 className="mt-5 font-serif text-2xl font-medium text-stone-900 dark:text-stone-50">{s.name}</h3>
              </Link>
              {s.description && <p className="mt-1.5 line-clamp-2 leading-relaxed text-stone-700 dark:text-stone-300">{s.description}</p>}
              <div className="mt-3 flex items-center justify-between gap-4">
                <p className="text-stone-900 dark:text-stone-100"><span className="font-semibold">{formatMoney(s.price, currency)}</span>{s.duration && <span className="text-stone-600 dark:text-stone-400">, {s.duration}</span>}</p>
                {s.open ? <button type="button" onClick={() => setSelected(s)} aria-label={`Reserve ${s.name}`} className="rounded-full border-2 px-5 py-2 font-semibold text-stone-900 dark:text-stone-50" style={{ borderColor: look.primary }}>Reserve</button> : <span className="text-sm text-stone-600 dark:text-stone-400">Not available now</span>}
              </div>
            </article>
          ))}
        </div>
        {services.length > shown.length && (
          <p className="mt-12 text-center"><Link href={page('services')} className="inline-block rounded-full px-8 py-4 font-semibold text-white" style={{ backgroundColor: look.primary }}><EditableElement targetId="salon.home.services.allCta" label="All Treatments Button" inline defaultValue="See every treatment">{(v) => <span>{v}</span>}</EditableElement></Link></p>
        )}
      </div>
      {selected && (
        <Dialog label={`Reserve ${selected.name}`} onClose={() => setSelected(null)} className="rounded-t-[2rem] bg-white p-6 text-stone-900 dark:bg-stone-900 dark:text-stone-50 sm:max-w-xl sm:rounded-[2rem] sm:p-8">
          <h2 className="pr-10 font-serif text-3xl font-medium">{selected.name}</h2>
          <p className="mb-6 mt-1 text-stone-700 dark:text-stone-300">{[formatMoney(selected.price, currency), selected.duration].filter(Boolean).join(', ')}. <Link href={page(`products/${selected.id}`)} className="font-semibold underline">Packages and extras</Link></p>
          <BookingForm service={selected} companyId={store.id} color={look.primary} />
        </Dialog>
      )}
    </section>
  );
}
