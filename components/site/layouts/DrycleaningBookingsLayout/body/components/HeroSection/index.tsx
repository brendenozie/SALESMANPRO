'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { heroSlidesOf, shopBadge, Stars, useSlides } from '@/components/site/services/siteParts';
import { QuickBook } from '@/components/site/services/themeKit';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { DRY_COPY, withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';
import { DRY } from '../../../skin';
import { turnaround } from '../MessagesSection';

const copy = DRY_COPY.hero;

/** A bright photograph under a wash of light, with the booking panel resting on it. */
export default function Hero({ heroSlides, ownSlides, marketplaceListings, sectionContent: raw }: { heroSlides?: any[] | null; ownSlides?: any[] | null; marketplaceListings?: any[] | null; sectionContent?: any }) {
  const { store, look, info, services, currency, editing } = useBookingSite(marketplaceListings);
  const sectionContent = withoutOldSamples(raw);
  const slides = heroSlidesOf({ heroSlides, own: ownSlides, sectionContent });
  const [current, setCurrent] = useSlides(slides.length, editing);
  const slide = slides[current] || {};
  const at = current ? `drycleaning.home.hero.slide${current}` : 'drycleaning.home.hero';
  const title = slide.headline || slide.title || sectionText(sectionContent, 'headline', undefined, '', copy.headline);
  const subtitle = slide.subline || sectionText(sectionContent, 'subline', copy.subline, store.description, copy.subline);
  const image = slide.imageUrl || slide.productImageUrl || sectionContent?.bannerUrl || store.bannerUrl || '';

  const open = useMemo(() => services.filter((s) => s.open), [services]);
  const [serviceId, setServiceId] = useState('');
  const service = open.find((s) => s.id === serviceId) || open[0];
  useEffect(() => {
    if (open.length && !open.some((s) => s.id === serviceId)) setServiceId(open[0].id);
  }, [open, serviceId]);

  return (
    <section className="relative isolate -mt-24 overflow-hidden bg-slate-50 pt-24 dark:bg-slate-950">
      <div className="absolute inset-0 -z-10">
        <EditableElement targetId={`${at}.image`} label={slides.length > 1 ? `Slide ${current + 1} Photo` : 'Hero Photo'} type="image" defaultValue={image} className="h-full w-full">
          {(v) => (v || image ? <img src={v || image} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0 opacity-10" style={{ backgroundColor: look.primary }} />)}
        </EditableElement>
        <div className="pointer-events-none absolute inset-0 bg-white/85 dark:bg-slate-950/85 lg:bg-transparent lg:bg-gradient-to-r lg:from-white lg:via-white/90 lg:to-white/30 dark:lg:bg-transparent dark:lg:from-slate-950 dark:lg:via-slate-950/90 dark:lg:to-slate-950/40" />
      </div>
      <div className={`${DRY.wrap} grid items-start gap-10 py-14 lg:min-h-[44rem] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16 lg:py-20`}>
        <div className="min-w-0">
          <EditableElement targetId={`${at}.badgeText`} label="Small Heading (optional)" defaultValue={shopBadge(slide.badgeText || sectionContent?.badgeText)}>
            {(v) => (v ? <p className={`mb-4 font-semibold ${DRY.text}`}>{v}</p> : null)}
          </EditableElement>
          <EditableElement targetId={`${at}.headline`} label="Hero Title" defaultValue={title}>
            {(v) => <h1 className="max-w-[14ch] text-balance text-5xl font-extrabold leading-[1.02] tracking-tight text-slate-900 dark:text-white sm:text-6xl xl:text-7xl">{v}</h1>}
          </EditableElement>
          <EditableElement targetId={`${at}.subline`} label="Hero Subtitle" type="textarea" defaultValue={subtitle}>
            {(v) => <p className={`mt-6 max-w-[48ch] text-lg leading-relaxed sm:text-xl ${DRY.text}`}>{v}</p>}
          </EditableElement>
          {info.reviews.average && <a href="#testimonials" className={`mt-6 inline-flex items-center gap-2 font-semibold ${DRY.strong}`}><Stars value={info.reviews.average} className="h-5 w-5" /> {info.reviews.average} from {info.reviews.count} review{info.reviews.count === 1 ? '' : 's'}</a>}
          {slides.length > 1 && (
            <div className="mt-8 flex gap-2">
              {slides.map((_, i) => <button key={i} type="button" onClick={() => setCurrent(i)} aria-label={`Photo ${i + 1}`} aria-current={i === current} className={`h-2.5 rounded-full ${i === current ? 'w-8' : 'w-2.5 opacity-40'}`} style={{ backgroundColor: look.primary }} />)}
            </div>
          )}
        </div>

        <div id="book" className="min-w-0 scroll-mt-28 rounded-[2rem] bg-white p-5 shadow-2xl shadow-slate-900/10 ring-1 ring-slate-200 dark:bg-slate-900 dark:shadow-black/40 dark:ring-slate-700 sm:p-7">
          <EditableElement targetId="drycleaning.home.hero.bookingTitle" label="Booking Title" defaultValue="Schedule your clean">{(v) => <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">{v}</h2>}</EditableElement>
          {service ? (
            <>
              <fieldset className="mb-6 mt-4">
                <legend className="sr-only">Service</legend>
                <div className="grid max-h-60 gap-2 overflow-y-auto p-0.5">
                  {open.map((s) => (
                    <label key={s.id} className="flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 p-3.5 text-slate-900 has-[:focus-visible]:ring-2 dark:border-slate-700 dark:text-white" style={s.id === service.id ? { borderColor: look.primary, boxShadow: `inset 0 0 0 1px ${look.primary}` } : undefined}>
                      <input type="radio" name="hero-service" checked={s.id === service.id} onChange={() => setServiceId(s.id)} className="h-4 w-4 shrink-0" style={{ accentColor: look.primary }} />
                      <span className="min-w-0 flex-1"><span className="block font-bold">{s.name}</span>{s.duration && <span className={`block text-sm ${DRY.quiet}`}>{turnaround(s.duration)}</span>}</span>
                      <span className="shrink-0 font-bold tabular-nums">{formatMoney(s.price, currency)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <EditableElement targetId="drycleaning.home.hero.bookingButton" label="Booking Button" defaultValue={sectionText(sectionContent, 'buttonText', undefined, '', copy.buttonText)}>
                {(v) => <QuickBook key={service.id} skin={DRY} service={service} allowStaff={false} buttonText={v} />}
              </EditableElement>
            </>
          ) : (
            <p className={`mt-3 ${DRY.text}`}>{editing ? 'Add services in your dashboard and they can be booked here.' : `Online booking opens soon.${store.contactPhone ? ` Call us on ${store.contactPhone}.` : ''}`}</p>
          )}
        </div>
      </div>
    </section>
  );
}
