'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { heroSlidesOf, shopBadge, Stars, useSlides } from '@/components/site/services/siteParts';
import { QuickBook } from '@/components/site/services/themeKit';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { BARBER_COPY, withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';
import { BARBER } from '../../../skin';

const copy = BARBER_COPY.hero;

/** The shop front: a black and white photograph, a shout of a headline, and the diary beside it. */
export default function Hero({ heroSlides, ownSlides, marketplaceListings, sectionContent: raw }: { heroSlides?: any[] | null; ownSlides?: any[] | null; marketplaceListings?: any[] | null; sectionContent?: any }) {
  const { store, look, info, services, currency, editing } = useBookingSite(marketplaceListings);
  const sectionContent = withoutOldSamples(raw);
  const slides = heroSlidesOf({ heroSlides, own: ownSlides, sectionContent });
  const [current, setCurrent] = useSlides(slides.length, editing);
  const slide = slides[current] || {};
  // The first slide has always been saved without a number.
  const at = current ? `barbershop.home.hero.slide${current}` : 'barbershop.home.hero';
  const title = slide.headline || slide.title || sectionText(sectionContent, 'headline', copy.headline, sectionContent?.name, copy.headline);
  const subtitle = slide.subline || sectionText(sectionContent, 'subline', copy.subline, sectionContent?.description || store.description, copy.subline);
  const image = slide.imageUrl || slide.productImageUrl || store.bannerUrl || services.find((s) => s.image)?.image || '';

  const open = useMemo(() => services.filter((s) => s.open), [services]);
  const [serviceId, setServiceId] = useState('');
  const service = open.find((s) => s.id === serviceId) || open[0];
  useEffect(() => {
    if (open.length && !open.some((s) => s.id === serviceId)) setServiceId(open[0].id);
  }, [open, serviceId]);
  const cheapest = services.length ? Math.min(...services.map((s) => s.price)) : 0;
  const today = info.hours[info.today];

  return (
    <section className="relative isolate overflow-hidden bg-neutral-950 text-white">
      <div className="absolute inset-0 -z-10">
        <EditableElement targetId={`${at}.imageUrl`} label={slides.length > 1 ? `Slide ${current + 1} Photo` : 'Hero Photo'} type="image" defaultValue={image} className="h-full w-full">
          {(v) => (v || image ? <img src={v || image} alt="" className="absolute inset-0 h-full w-full object-cover grayscale" /> : <div className="absolute inset-0 bg-neutral-900" />)}
        </EditableElement>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/70 to-black/80 lg:bg-gradient-to-r lg:from-black/80 lg:to-black/45" />
      </div>
      <div className={`${BARBER.wrap} grid items-start gap-10 py-12 sm:py-16 lg:min-h-[42rem] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16 lg:py-20`}>
        <div className="min-w-0">
          <EditableElement targetId={`${at}.badgeText`} label="Small Heading (optional)" defaultValue={shopBadge(slide.badgeText || sectionContent?.badgeText)}>
            {(v) => (v ? <p className="mb-4 font-semibold text-white/90">{v}</p> : null)}
          </EditableElement>
          <EditableElement targetId={`${at}.headline`} label="Hero Title" defaultValue={title}>
            {(v) => <h1 className="max-w-[11ch] text-balance text-6xl font-black uppercase leading-[0.88] tracking-tight sm:text-7xl xl:text-8xl">{v}</h1>}
          </EditableElement>
          <EditableElement targetId={`${at}.subline`} label="Hero Subtitle" type="textarea" defaultValue={subtitle}>
            {(v) => <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-white/90">{v}</p>}
          </EditableElement>
          <dl className="mt-9 flex flex-wrap gap-x-10 gap-y-5">
            {cheapest > 0 && <div><dt className="text-white/75">Prices from</dt><dd className="text-2xl font-black">{formatMoney(cheapest, currency)}</dd></div>}
            {today && <div><dt className="text-white/75">{info.openNow ? 'Open now' : 'Today'}</dt><dd className="text-2xl font-black">{today.open ? `${today.open} to ${today.close}` : 'Closed'}</dd></div>}
            {info.reviews.average && <div><dt className="text-white/75">{info.reviews.count} review{info.reviews.count === 1 ? '' : 's'}</dt><dd className="flex items-center gap-2 text-2xl font-black">{info.reviews.average} <Stars value={info.reviews.average} /></dd></div>}
          </dl>
          {slides.length > 1 && (
            <div className="mt-9 flex gap-2">
              {slides.map((_, i) => <button key={i} type="button" onClick={() => setCurrent(i)} aria-label={`Photo ${i + 1}`} aria-current={i === current} className={`h-3 bg-white ${i === current ? 'w-10' : 'w-5 opacity-50'}`} />)}
            </div>
          )}
        </div>

        <div id="book" className="min-w-0 scroll-mt-28 border-t-8 bg-white p-5 text-neutral-950 dark:bg-neutral-950 dark:text-white sm:p-8" style={{ borderColor: look.primary }}>
          <EditableElement targetId="barbershop.home.hero.bookingTitle" label="Booking Title" defaultValue="Book the chair">{(v) => <h2 className="text-3xl font-black uppercase tracking-tight">{v}</h2>}</EditableElement>
          <EditableElement targetId="barbershop.home.hero.bookingSubtitle" label="Booking Subtitle (optional)" defaultValue="">{(v) => (v ? <p className={`mt-1 ${BARBER.text}`}>{v}</p> : null)}</EditableElement>
          {service ? (
            <>
              <label className="mb-5 mt-5 block">
                <span className="mb-2 block text-sm font-semibold">Service</span>
                <select value={service.id} onChange={(e) => setServiceId(e.target.value)} className="w-full border-2 border-neutral-900 bg-white p-3.5 text-base font-bold text-neutral-950 dark:border-neutral-600 dark:bg-neutral-900 dark:text-white">
                  {open.map((s) => <option key={s.id} value={s.id}>{[s.name, formatMoney(s.price, currency), s.duration].filter(Boolean).join(', ')}</option>)}
                </select>
              </label>
              <EditableElement targetId="barbershop.home.hero.bookingButton" label="Booking Button" defaultValue={sectionText(sectionContent, 'buttonText', undefined, '', copy.buttonText)}>
                {(v) => <QuickBook key={service.id} skin={BARBER} service={service} allowStaff buttonText={v} />}
              </EditableElement>
            </>
          ) : (
            <p className={`mt-4 ${BARBER.text}`}>{editing ? 'Add services in your dashboard and they can be booked here.' : `Online booking opens soon.${store.contactPhone ? ` Call us on ${store.contactPhone}.` : ''}`}</p>
          )}
        </div>
      </div>
    </section>
  );
}
