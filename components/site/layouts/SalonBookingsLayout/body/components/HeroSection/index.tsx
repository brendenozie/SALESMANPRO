'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { changeTerms, sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { Dialog, heroSlidesOf, Stars, useSlides } from '@/components/site/services/siteParts';
import { SALON_COPY } from '@/lib/website-builder/registry/booking-copy';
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

/** A full photograph with a reservation bar: treatment, therapist, then live times. */
export default function Hero({ name, description, bannerUrl, heroSlides, ownSlides, marketplaceListings, sectionContent }: HeroProps) {
  const { store, look, info, services, currency, editing } = useBookingSite(marketplaceListings);
  const color = look.primary;
  const slides = heroSlidesOf({ heroSlides, own: ownSlides, sectionContent });
  const [current, setCurrent] = useSlides(slides.length, editing);
  const slide = slides[current] || {};
  const at = slides.length ? `salon.home.hero.slide${current}` : 'salon.home.hero';

  const title = slide.headline || slide.title || sectionText(sectionContent, 'headline', SALON_COPY.hero.headline, '', name ? `${SALON_COPY.hero.headline}, at ${name}` : SALON_COPY.hero.headline);
  const subtitle = slide.subline || sectionText(sectionContent, 'subline', SALON_COPY.hero.subline, description, SALON_COPY.hero.subline);
  const image = slide.imageUrl || slide.productImageUrl || bannerUrl || services.find((s) => s.image)?.image || '';
  const button = sectionText(sectionContent, 'buttonText', undefined, '', SALON_COPY.hero.buttonText);

  const open = useMemo(() => services.filter((s) => s.open), [services]);
  const [serviceId, setServiceId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [picking, setPicking] = useState(false);
  const service = open.find((s) => s.id === serviceId);
  const team = info.team.filter((p) => !serviceId || !p.serviceIds.length || p.serviceIds.includes(serviceId));
  useEffect(() => {
    if (open.length && !open.some((s) => s.id === serviceId)) setServiceId(open[0].id);
  }, [open, serviceId]);
  useEffect(() => {
    if (staffId && !team.some((p) => p.id === staffId)) setStaffId('');
  }, [team, staffId]);

  const field = 'w-full cursor-pointer appearance-none truncate bg-transparent text-lg font-medium text-stone-900 outline-none dark:text-stone-50 [&>option]:text-stone-900';
  return (
    <section className="relative isolate flex min-h-[min(46rem,92svh)] items-end overflow-hidden bg-stone-900 text-white">
      <div className="absolute inset-0 -z-10">
        <EditableElement targetId={slides.length ? `${at}.imageUrl` : `${at}.bannerUrl`} label={slides.length ? `Slide ${current + 1} Photo` : 'Hero Photo'} type="image" defaultValue={image} className="h-full w-full">
          {(v) => (v || image ? <img src={v || image} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0" style={{ backgroundColor: color }} />)}
        </EditableElement>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/35" />
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 pb-12 pt-36 sm:px-6 sm:pb-16 lg:pb-20">
        <EditableElement targetId={`${at}.title`} label="Hero Title" defaultValue={title}>
          {(v) => <h1 className="max-w-[16ch] text-balance font-serif text-5xl font-medium leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">{v}</h1>}
        </EditableElement>
        <EditableElement targetId={`${at}.description`} label="Hero Subtitle" type="textarea" defaultValue={subtitle}>
          {(v) => <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-white/90 sm:text-xl">{v}</p>}
        </EditableElement>

        {open.length > 0 ? (
          <form id="book" onSubmit={(e) => { e.preventDefault(); if (service) setPicking(true); }} className="mt-9 flex max-w-4xl flex-col gap-1 rounded-[2rem] bg-white p-2 shadow-2xl shadow-black/30 dark:bg-stone-900 md:flex-row md:items-center md:rounded-full">
            <label className="flex-[1.4] rounded-3xl px-6 py-3 focus-within:bg-stone-100 dark:focus-within:bg-stone-800 md:rounded-full">
              <span className="block text-sm text-stone-600 dark:text-stone-400">Treatment</span>
              <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className={field}>
                {open.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            {team.length > 1 && (
              <label className="flex-1 rounded-3xl px-6 py-3 focus-within:bg-stone-100 dark:focus-within:bg-stone-800 md:rounded-full md:border-l md:border-stone-200 dark:md:border-stone-700">
                <span className="block text-sm text-stone-600 dark:text-stone-400">With</span>
                <select value={staffId} onChange={(e) => setStaffId(e.target.value)} className={field}>
                  <option value="">Anyone available</option>
                  {team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
            <button type="submit" className="rounded-full px-8 py-4 text-lg font-semibold text-white" style={{ backgroundColor: color }}>
              <EditableElement targetId="salon.home.hero.searchCta" label="Hero Button" inline defaultValue="See free times">{(v) => <span>{v}</span>}</EditableElement>
            </button>
          </form>
        ) : (
          <p className="mt-9 inline-block rounded-full bg-white/15 px-6 py-3">{editing ? 'Add treatments in your dashboard and they can be booked here.' : `Online booking opens soon.${store.contactPhone ? ` Call us on ${store.contactPhone}.` : ''}`}</p>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-white/90">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {service && <span>{[formatMoney(service.price, currency), service.duration].filter(Boolean).join(', ')}.</span>}
            {info.reviews.average ? <a href="#testimonials" className="inline-flex items-center gap-2"><Stars value={info.reviews.average} /> {info.reviews.average} from {info.reviews.count} review{info.reviews.count === 1 ? '' : 's'}</a> : info.hours.length > 0 && <span>{changeTerms(info.terms)}</span>}
          </p>
          {slides.length > 1 && (
            <span className="flex gap-2">
              {slides.map((_, i) => <button key={i} type="button" onClick={() => setCurrent(i)} aria-label={`Photo ${i + 1}`} aria-current={i === current} className={`h-2.5 rounded-full bg-white ${i === current ? 'w-8' : 'w-2.5 opacity-50'}`} />)}
            </span>
          )}
        </div>
      </div>
      {picking && service && (
        <Dialog label={`Reserve ${service.name}`} onClose={() => setPicking(false)} className="rounded-t-[2rem] bg-white p-6 text-stone-900 dark:bg-stone-900 dark:text-stone-50 sm:max-w-xl sm:rounded-[2rem] sm:p-8">
          <h2 className="pr-10 font-serif text-3xl font-medium">{service.name}</h2>
          <p className="mb-6 mt-1 text-stone-700 dark:text-stone-300">{[formatMoney(service.price, currency), service.duration].filter(Boolean).join(', ')}</p>
          <BookingForm service={service} companyId={store.id} color={color} staffId={staffId} buttonText={button} />
        </Dialog>
      )}
    </section>
  );
}
