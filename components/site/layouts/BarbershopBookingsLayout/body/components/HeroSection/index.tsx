'use client';

import React from 'react';
import { ArrowDownIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, TicketIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { heroSlidesOf, shopBadge, Stars, useSlides } from '@/components/site/services/siteParts';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { BARBER_COPY, withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';
import { BookPanel, LABEL, MUTED, SOLID } from '../../../parts';

const copy = BARBER_COPY.hero;

/** A black and white photograph, a headline set like a shop sign, and the chair to book beside it. */
export default function Hero({ heroSlides, ownSlides, marketplaceListings, sectionContent: raw }: { heroSlides?: any[] | null; ownSlides?: any[] | null; marketplaceListings?: any[] | null; sectionContent?: any }) {
  const { store, info, services, currency, editing } = useBookingSite(marketplaceListings);
  const content = withoutOldSamples(raw);
  const slides = heroSlidesOf({ heroSlides, own: ownSlides, sectionContent: content });
  const [current, go] = useSlides(slides.length, editing);
  const slide = slides[current] || {};
  // The first slide has always been saved without a number.
  const at = current ? `barbershop.home.hero.slide${current}` : 'barbershop.home.hero';
  const title = slide.headline || slide.title || sectionText(content, 'headline', copy.headline, content?.name, copy.headline);
  const text = slide.subline || sectionText(content, 'subline', copy.subline, content?.description || store.description, copy.subline);
  const image = slide.imageUrl || slide.productImageUrl || store.bannerUrl || services.find((s) => s.image)?.image || '';
  const cheapest = services.length ? Math.min(...services.map((s) => s.price)) : 0;
  const today = info.hours[info.today];
  const fact = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-zinc-900/20 dark:border-white/25';

  return (
    <section className="relative isolate -mt-24 flex min-h-[100svh] items-center overflow-hidden bg-white pb-16 pt-32 dark:bg-[#050505] lg:pb-20">
      <div className="absolute inset-0 -z-10 bg-zinc-300 dark:bg-black">
        <EditableElement targetId={`${at}.imageUrl`} label={slides.length > 1 ? `Slide ${current + 1} Photo` : 'Hero Photo'} type="image" defaultValue={image} className="h-full w-full">
          {(v) => (v || image ? <img src={v || image} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover object-center opacity-70 grayscale dark:opacity-55" /> : <span />)}
        </EditableElement>
        <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-white via-white/85 to-transparent dark:from-[#050505] dark:via-[#050505]/80 lg:block" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/90 via-white/80 to-white dark:from-[#050505]/90 dark:via-[#050505]/75 dark:to-[#050505] lg:hidden" />
      </div>
      <p aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 -z-10 -translate-y-1/2 select-none whitespace-nowrap text-[20vw] font-black uppercase leading-none tracking-tighter text-black/[0.03] dark:text-white/[0.03]">{title}</p>

      <div className="mx-auto grid w-full max-w-[1400px] items-center gap-12 px-5 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="min-w-0 lg:col-span-7">
          <EditableElement targetId={`${at}.badgeText`} label="Small Heading" defaultValue={shopBadge(slide.badgeText || content?.badgeText) || `Barbershop${store.city ? ` in ${store.city}` : ''}`}>
            {(v) => (v ? <p className={`mb-6 flex items-center gap-4 ${LABEL}`}><span aria-hidden className="h-0.5 w-10 bg-[color:var(--brand)]" />{v}</p> : null)}
          </EditableElement>
          <EditableElement targetId={`${at}.headline`} label="Hero Title" defaultValue={title}>
            {(v) => {
              const [first, ...rest] = String(v || '').split(' ');
              return <h1 className="text-balance text-6xl font-black uppercase leading-[0.95] tracking-tight text-zinc-950 dark:text-white sm:text-7xl xl:text-8xl">{first}{' '}{rest.length > 0 && <span className="block font-serif font-light normal-case italic text-[color:var(--accent-lg)]">{rest.join(' ')}</span>}</h1>;
            }}
          </EditableElement>
          <EditableElement targetId={`${at}.subline`} label="Hero Subtitle" type="textarea" defaultValue={text}>
            {(v) => <p className="mt-6 max-w-lg text-lg leading-relaxed text-zinc-800 dark:text-zinc-200">{v}</p>}
          </EditableElement>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#book" className={`${SOLID} lg:hidden`}>Book the chair</a>
            <a href="#services" className="inline-flex items-center gap-3 rounded-full border border-zinc-900 bg-white/60 px-7 py-4 text-sm font-black uppercase tracking-widest text-zinc-950 transition hover:bg-zinc-950 hover:text-white dark:border-white/60 dark:bg-black/40 dark:text-white dark:hover:bg-white dark:hover:text-black">
              <EditableElement targetId="barbershop.home.hero.secondaryButton" label="Second Button" inline defaultValue="Services & prices">{(v) => <span>{v}</span>}</EditableElement>
              <ArrowDownIcon className="h-4 w-4" aria-hidden />
            </a>
          </div>
          <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-5 border-t border-zinc-900/15 pt-6 dark:border-white/15">
            {cheapest > 0 && <div className="flex items-center gap-3"><span className={fact}><TicketIcon className="h-5 w-5" aria-hidden /></span><div><dt className="text-sm text-zinc-700 dark:text-zinc-300">Cuts and care from</dt><dd className="font-bold">{formatMoney(cheapest, currency)}</dd></div></div>}
            {today && <div className="flex items-center gap-3"><span className={fact}><ClockIcon className="h-5 w-5" aria-hidden /></span><div><dt className="text-sm text-zinc-700 dark:text-zinc-300">{info.openNow ? 'Open now' : 'Today'}</dt><dd className="font-bold">{today.open ? `${today.open} to ${today.close}` : 'Closed'}</dd></div></div>}
            {info.reviews.average && <div><dt className="text-sm text-zinc-700 dark:text-zinc-300">{info.reviews.count} review{info.reviews.count === 1 ? '' : 's'}</dt><dd className="flex items-center gap-2 font-bold">{info.reviews.average} <Stars value={info.reviews.average} /></dd></div>}
          </dl>
          {slides.length > 1 && (
            <div className="mt-8 flex items-center gap-2">
              {slides.map((_, i) => <button key={i} type="button" onClick={() => go(i)} aria-label={`Photo ${i + 1}`} aria-current={i === current} className="p-2"><span className={`block h-1.5 transition-all ${i === current ? 'w-8 bg-[color:var(--brand)]' : 'w-2 bg-zinc-500'}`} /></button>)}
              <button type="button" onClick={() => go((current - 1 + slides.length) % slides.length)} aria-label="Previous photo" className="ml-2 p-2"><ChevronLeftIcon className="h-5 w-5" /></button>
              <button type="button" onClick={() => go((current + 1) % slides.length)} aria-label="Next photo" className="p-2"><ChevronRightIcon className="h-5 w-5" /></button>
            </div>
          )}
        </div>

        <div id="book" className="relative min-w-0 scroll-mt-28 border-l-4 border-[color:var(--brand)] bg-white/95 p-6 shadow-2xl backdrop-blur-xl dark:bg-[#0d0d0d]/95 sm:p-9 lg:col-span-5">
          <span aria-hidden className="absolute right-4 top-4 h-6 w-6 border-r-2 border-t-2 border-zinc-400 dark:border-zinc-600" />
          <EditableElement targetId="barbershop.home.hero.bookingTitle" label="Booking Title" defaultValue="Book the Chair">{(v) => <h2 className="font-mono text-2xl font-black uppercase tracking-tight sm:text-3xl">{v}</h2>}</EditableElement>
          <EditableElement targetId="barbershop.home.hero.bookingSubtitle" label="Booking Subtitle" defaultValue="Pick a service, a barber and a time that is free.">{(v) => (v ? <p className={`mb-6 mt-1 ${MUTED}`}>{v}</p> : null)}</EditableElement>
          <BookPanel
            services={services}
            buttonText={<EditableElement targetId="barbershop.home.hero.bookingButton" label="Booking Button" inline defaultValue={sectionText(content, 'buttonText', undefined, '', copy.buttonText)}>{(v) => <span>{v}</span>}</EditableElement>}
          />
        </div>
      </div>
    </section>
  );
}
