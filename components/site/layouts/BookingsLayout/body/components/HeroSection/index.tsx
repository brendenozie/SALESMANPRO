'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CheckIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { changeTerms, sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { heroSlidesOf, shopBadge, Stars, useSlides } from '@/components/site/services/siteParts';
import { HUB_COPY } from '@/lib/website-builder/registry/booking-copy';
import BookingForm from '../../../components/BookingForm';

export interface HeroProps {
  name?: string | null;
  description?: string | null;
  bannerUrl?: string | null;
  heroSlides?: any[] | null;
  /** The business's own slides, which the template's sample content must not replace. */
  ownSlides?: any[] | null;
  marketplaceListings?: any[] | null;
  sectionContent?: any;
}

export default function Hero({ name, description, bannerUrl, heroSlides, ownSlides, marketplaceListings, sectionContent }: HeroProps) {
  const { store, look, info, services, currency, editing } = useBookingSite(marketplaceListings);
  const color = look.primary;
  const slides = heroSlidesOf({ heroSlides, own: ownSlides, sectionContent });
  const [current, setCurrent] = useSlides(slides.length, editing);
  const slide = slides[current] || {};

  const headline = slide.headline || slide.title || sectionText(sectionContent, 'headline', HUB_COPY.hero.headline, name ? `Book your visit to ${name}` : '', HUB_COPY.hero.headline);
  const subline = slide.subline || sectionText(sectionContent, 'subline', HUB_COPY.hero.subline, description, HUB_COPY.hero.subline);
  const image = slide.imageUrl || slide.productImageUrl || bannerUrl || services.find((s) => s.image)?.image || '';
  const badge = shopBadge(slide.badgeText) || (info.hours.length ? (info.openNow ? 'Open now' : 'Book online any time') : 'Online booking');
  const buttonText = sectionText(sectionContent, 'buttonText', undefined, '', HUB_COPY.hero.buttonText);

  const [search, setSearch] = useState('');
  const [chosenId, setChosenId] = useState('');
  const chosen = services.find((s) => s.id === chosenId);
  const open = useMemo(() => services.filter((s) => s.open), [services]);
  const found = open.filter((s) => `${s.name} ${s.category}`.toLowerCase().includes(search.trim().toLowerCase()));

  // With a single service there is nothing to choose.
  useEffect(() => {
    if (open.length === 1) setChosenId(open[0].id);
  }, [open]);

  return (
    <section className="relative border-b border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-950">
      <div aria-hidden className="pointer-events-none absolute inset-0 text-neutral-300 opacity-50 dark:text-neutral-700 dark:opacity-40" style={{ backgroundImage: 'radial-gradient(circle, currentColor 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
      <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20">
        <div className="space-y-7 lg:sticky lg:top-28 lg:col-span-7 lg:self-start">
          <EditableElement targetId="bookings.home.hero.badgeText" label="Hero Badge" inline defaultValue={badge}>
            {(v) => (
              <span className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                {v}
              </span>
            )}
          </EditableElement>
          <EditableElement targetId="bookings.home.hero.headline" label="Hero Headline" defaultValue={headline}>
            {(v) => <h1 className="max-w-[18ch] text-balance text-4xl font-extrabold leading-[1.06] tracking-tight text-neutral-950 dark:text-white sm:text-5xl lg:text-6xl">{v}</h1>}
          </EditableElement>
          <EditableElement targetId="bookings.home.hero.subline" label="Hero Subline" type="textarea" defaultValue={subline}>
            {(v) => <p className="max-w-[58ch] text-lg leading-relaxed text-neutral-700 dark:text-neutral-300">{v}</p>}
          </EditableElement>

          {(image || editing) && (
            <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white p-2.5 dark:border-neutral-800 dark:bg-neutral-900">
              <EditableElement targetId="bookings.home.hero.image" label="Hero Image" type="image" defaultValue={image}>
                {(v) => (v || image ? <img src={v || image} alt="" className="aspect-[16/8] w-full rounded-xl object-cover" /> : <div className="flex aspect-[16/8] items-center justify-center rounded-xl bg-neutral-100 text-sm text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">Add a photo of your business</div>)}
              </EditableElement>
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-2 pb-1 pt-3 text-sm text-neutral-700 dark:text-neutral-300">
                {info.reviews.average ? (
                  <a href="#testimonials" className="flex items-center gap-2 font-semibold"><Stars value={info.reviews.average} /> {info.reviews.average} from {info.reviews.count} review{info.reviews.count === 1 ? '' : 's'}</a>
                ) : (
                  <span>{services.length ? `${services.length} service${services.length === 1 ? '' : 's'} you can book online` : 'Services are being added'}</span>
                )}
                {slides.length > 1 && (
                  <span className="flex gap-1.5">
                    {slides.map((_, i) => (
                      <button key={i} type="button" onClick={() => setCurrent(i)} aria-label={`Slide ${i + 1}`} aria-current={i === current} className={`h-2.5 rounded-full ${i === current ? 'w-7' : 'w-2.5 bg-neutral-300 dark:bg-neutral-700'}`} style={i === current ? { backgroundColor: color } : undefined} />
                    ))}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* The booking ticket */}
        <div id="book" className="scroll-mt-28 lg:col-span-5">
          <div className="overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-xl shadow-neutral-950/5 dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-black/40">
            <div className="h-1.5" style={{ backgroundColor: color }} />
            <div className="p-5 sm:p-7">
              <h2 className="text-xl font-extrabold tracking-tight text-neutral-950 dark:text-white">Reserve your slot</h2>
              {chosen ? (
                <>
                  <div className="mt-4 flex items-center gap-3 rounded-2xl border border-neutral-200 p-3 dark:border-neutral-800">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white" style={{ backgroundColor: color }}><CheckIcon className="h-5 w-5" aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-neutral-900 dark:text-white">{chosen.name}</span>
                      <span className="block text-sm text-neutral-600 dark:text-neutral-400">{[formatMoney(chosen.price, currency), chosen.duration].filter(Boolean).join(', ')}</span>
                    </span>
                    {open.length > 1 && <button type="button" onClick={() => setChosenId('')} className="text-sm font-semibold underline">Change</button>}
                  </div>
                  <div className="my-5 border-t border-dashed border-neutral-300 dark:border-neutral-700" />
                  <BookingForm key={chosen.id} service={chosen} companyId={store.id} color={color} buttonText={buttonText} />
                </>
              ) : open.length ? (
                <>
                  <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">First, what would you like?</p>
                  {open.length > 5 && (
                    <label className="relative mt-4 block">
                      <span className="sr-only">Search services</span>
                      <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-500" aria-hidden />
                      <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search services" className="w-full rounded-xl border border-neutral-300 bg-white py-3 pl-11 pr-3 text-base text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white" />
                    </label>
                  )}
                  <ul className="mt-4 max-h-[26rem] divide-y divide-neutral-200 overflow-y-auto rounded-2xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                    {found.map((s) => (
                      <li key={s.id}>
                        <button type="button" onClick={() => setChosenId(s.id)} className="flex w-full items-center gap-3 p-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/60">
                          {s.image ? <img src={s.image} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-xl object-cover" /> : <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-neutral-100 font-bold text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">{s.name.charAt(0)}</span>}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-neutral-900 dark:text-white">{s.name}</span>
                            {s.duration && <span className="block text-sm text-neutral-600 dark:text-neutral-400">{s.duration}</span>}
                          </span>
                          <span className="shrink-0 text-sm font-bold tabular-nums text-neutral-900 dark:text-white">{formatMoney(s.price, currency)}</span>
                        </button>
                      </li>
                    ))}
                    {found.length === 0 && <li className="p-5 text-center text-sm text-neutral-600 dark:text-neutral-400">Nothing matches "{search}".</li>}
                  </ul>
                </>
              ) : (
                <p className="mt-4 rounded-xl bg-neutral-100 p-4 text-sm text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                  {editing ? 'Add services in your dashboard and they appear here, ready to book.' : `Online booking opens soon.${store.contactPhone ? ` Until then, call us on ${store.contactPhone}.` : ''}`}
                </p>
              )}
              {info.hours.length > 0 && <p className="mt-4 text-center text-xs text-neutral-600 dark:text-neutral-400">{changeTerms(info.terms)}</p>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
