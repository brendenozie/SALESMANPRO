'use client';

import React, { useEffect, useMemo, useState } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { ArrowRightIcon, BuildingStorefrontIcon, CalendarDaysIcon, CheckCircleIcon, ClockIcon, SparklesIcon, TruckIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { heroSlidesOf, shopBadge, Stars, useSlides } from '@/components/site/services/siteParts';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { formatDay, formatMoney, localDate, writeBasket } from '@/components/site/services/useServiceBooking';
import { fromDate, toDate, useQuickBook } from '@/components/site/services/useQuickBook';
import { DRY_COPY, withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';
import { CARD, FIELD, LABEL, LINE, MUTED, readyIn, SOLID, Stepper, useOrder } from '../../../parts';

const copy = DRY_COPY.hero;
const WINDOWS = [['Morning', '00:00', '11:00'], ['Midday', '11:00', '14:00'], ['Afternoon', '14:00', '17:00'], ['Evening', '17:00', '24:00']] as const;

/** Garments, collection or drop-off, day and time: the whole order started from one card. */
function OrderCard({ listings, button }: { listings?: any[] | null; button: React.ReactNode }) {
  const { services, currency, info, store, editing } = useBookingSite(listings);
  const order = useOrder();
  const open = useMemo(() => services.filter((s) => s.open), [services]);
  const main = order.lines[0]?.service || open[0];
  const book = useQuickBook(main);
  const [part, setPart] = useState('');
  const parts = WINDOWS.map(([label, from, to]) => ({ label, slots: book.slots.filter((s) => s.startTime >= from && s.startTime < to) })).filter((w) => w.slots.length);
  const chosen = parts.find((w) => w.label === part) || parts[0];
  const { slots, time, setTime } = book;
  // The first free time in the chosen part of the day, until the customer picks another.
  useEffect(() => {
    if (chosen && !chosen.slots.some((s) => s.startTime === time)) setTime(chosen.slots[0].startTime);
  }, [chosen, time, setTime, slots]);
  if (!open.length) return <p className={MUTED}>{editing ? 'Add your garment prices in the dashboard and customers can order here.' : `Online orders open soon.${store.contactPhone ? ` Call us on ${store.contactPhone}.` : ''}`}</p>;

  // The first few garments stay in place, and anything else that is chosen joins them.
  const listed = open.filter((s, i) => i < 3 || order.basket[s.id]);
  const rest = open.filter((s) => !listed.includes(s));
  const both = info.terms.places.includes('ON_SITE') && info.terms.places.includes('CUSTOMER_LOCATION');
  const step = 'mb-2 block text-sm font-bold';
  const quick = [['Today', localDate()], ['Tomorrow', localDate(1)]] as const;
  return (
    <div className="space-y-6">
      <div>
        <span className={step}>1. What needs cleaning?</span>
        <ul className={`divide-y rounded-2xl border px-4 ${LINE} divide-slate-200 dark:divide-slate-800`}>
          {listed.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0"><span className="block truncate font-semibold">{s.name}</span><span className={`block text-sm ${MUTED}`}>{[formatMoney(s.price, currency), readyIn(s.duration)].filter(Boolean).join(' · ')}</span></span>
              <Stepper service={s} compact />
            </li>
          ))}
        </ul>
        {rest.length > 0 && (
          <label className="mt-2 block"><span className="sr-only">Add another garment</span>
            <select value="" onChange={(e) => e.target.value && order.set(e.target.value, 1)} className={FIELD}><option value="">Add another garment</option>{rest.map((s) => <option key={s.id} value={s.id}>{s.name}, {formatMoney(s.price, currency)}</option>)}</select>
          </label>
        )}
      </div>
      {both && (
        <div role="group" aria-label="How do we get your clothes?" className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5 dark:bg-slate-900">
          {([[true, 'Collect from me', TruckIcon], [false, 'I will drop off', BuildingStorefrontIcon]] as const).map(([v, label, Icon]) => (
            <button key={label} type="button" aria-pressed={order.collect === v} onClick={() => order.setCollect(v)} className={`flex items-center justify-center gap-2 rounded-xl px-2 py-3 text-sm font-bold transition ${order.collect === v ? 'bg-white shadow-sm dark:bg-slate-700' : MUTED}`}><Icon className="h-5 w-5 shrink-0" aria-hidden />{label}</button>
          ))}
        </div>
      )}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <label htmlFor="dry-day" className="text-sm font-bold">2. {order.collect ? 'Collection day' : 'Drop-off day'}</label>
          {book.ready && <span className="flex gap-1.5">{quick.map(([label, d]) => <button key={label} type="button" aria-pressed={book.date === d} onClick={() => book.setDate(d)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${book.date === d ? 'bg-[color:var(--btn)] text-[color:var(--ink)]' : 'bg-slate-100 dark:bg-slate-800'}`}>{label}</button>)}</span>}
        </div>
        <div className="dry-calendar relative">
          <CalendarDaysIcon className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2" aria-hidden />
          {book.ready ? <DatePicker id="dry-day" autoComplete="off" selected={toDate(book.date)} onChange={(d) => d && book.setDate(fromDate(d as Date))} minDate={new Date()} dateFormat="EEEE, d MMMM" className={`${FIELD} !pl-12`} /> : <span className={`block ${FIELD}`}>&nbsp;</span>}
        </div>
      </div>
      <div aria-live="polite">
        <span className={step}>3. {order.collect ? 'When should we come?' : 'When will you come?'}</span>
        {book.loading ? (
          <div className="grid grid-cols-2 gap-2" aria-label="Loading times">{[0, 1, 2, 3].map((i) => <span key={i} className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />)}</div>
        ) : book.error ? (
          <p className="text-sm text-red-700 dark:text-red-400">{book.error} <button type="button" onClick={book.retry} className="font-bold underline">Try again</button></p>
        ) : !chosen ? (
          <p className="rounded-xl bg-amber-50 p-3.5 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">{book.closedReason || 'No times are left on this day.'} Please choose another day.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              {parts.map((w) => {
                const on = w === chosen;
                return (
                  <button key={w.label} type="button" aria-pressed={on} onClick={() => { setPart(w.label); setTime(w.slots[0].startTime); }} className={`flex items-center justify-between rounded-xl border p-3 text-left transition ${on ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900' : `bg-slate-50 dark:bg-slate-900 ${LINE}`}`}>
                    <span><span className="block font-bold">{w.label}</span><span className="block text-sm opacity-80">{w.slots[0].startTime} to {w.slots[w.slots.length - 1].endTime}</span></span>
                    {on ? <CheckCircleIcon className="h-5 w-5 shrink-0" aria-hidden /> : <ClockIcon className="h-5 w-5 shrink-0 opacity-50" aria-hidden />}
                  </button>
                );
              })}
            </div>
            <label className="mt-2 flex items-center justify-between gap-3 text-sm"><span className={MUTED}>Exact time</span>
              <select value={time} onChange={(e) => setTime(e.target.value)} className={`rounded-lg border bg-transparent px-3 py-2.5 text-base font-semibold dark:bg-slate-900 ${LINE}`}>{chosen.slots.map((s) => <option key={s.startTime}>{s.startTime}</option>)}</select>
            </label>
          </>
        )}
      </div>
      <div>
        <div className={`mb-4 flex items-end justify-between border-t border-dashed pt-4 ${LINE}`} aria-live="polite"><span className={MUTED}>{order.count ? `${order.count} item${order.count === 1 ? '' : 's'}` : 'Nothing added yet'}</span><span className="text-2xl font-extrabold tabular-nums">{formatMoney(order.total, currency)}</span></div>
        <button type="button" disabled={!order.count || !book.time} onClick={() => book.go({ listingId: undefined, items: writeBasket(order.basket), place: order.collect ? 'CUSTOMER_LOCATION' : 'ON_SITE' })} className={`w-full ${SOLID}`}>
          {!order.count ? 'Add a garment to start' : button}{order.count > 0 && <ArrowRightIcon className="h-5 w-5" aria-hidden />}
        </button>
        <p className={`mt-3 text-center text-sm ${MUTED}`}>{order.count && book.time ? `${order.collect ? 'We collect' : 'Drop off'} ${formatDay(book.date)}, ${book.time}. ` : ''}{order.collect && info.terms.areas.length > 0 ? 'The fee for your area is added next. ' : ''}{info.terms.allowPayOnSite ? 'You can pay later.' : 'You pay online at checkout.'}</p>
      </div>
      <style jsx global>{`
        .dry-calendar .react-datepicker-wrapper { width: 100%; }
        .react-datepicker-popper { z-index: 60 !important; }
        .dry-calendar .react-datepicker { border-radius: 1rem; border-color: #e2e8f0; overflow: hidden; }
        .dry-calendar .react-datepicker__header { background: #f8fafc; border-color: #e2e8f0; }
        .dry-calendar .react-datepicker__day--selected { background: var(--btn) !important; color: var(--ink) !important; border-radius: .5rem; }
        .dark .dry-calendar .react-datepicker, .dark .dry-calendar .react-datepicker__header { background: #0f172a; border-color: #1e293b; }
        .dark .dry-calendar .react-datepicker__current-month, .dark .dry-calendar .react-datepicker__day-name, .dark .dry-calendar .react-datepicker__day { color: #e2e8f0; }
        .dark .dry-calendar .react-datepicker__day--disabled { color: #475569; }
        .dark .dry-calendar .react-datepicker__day:not(.react-datepicker__day--disabled):hover { background: #1e293b; }
      `}</style>
    </div>
  );
}

export default function Hero({ heroSlides, ownSlides, marketplaceListings, sectionContent: raw }: { heroSlides?: any[] | null; ownSlides?: any[] | null; marketplaceListings?: any[] | null; sectionContent?: any }) {
  const { store, info, services, currency, editing } = useBookingSite(marketplaceListings);
  const content = withoutOldSamples(raw);
  const slides = heroSlidesOf({ heroSlides, own: ownSlides, sectionContent: content });
  const [current, go] = useSlides(slides.length, editing);
  const slide = slides[current] || {};
  const at = current ? `drycleaning.home.hero.slide${current}` : 'drycleaning.home.hero';
  const title = slide.headline || slide.title || sectionText(content, 'headline', copy.headline, content?.name, copy.headline);
  const text = slide.subline || sectionText(content, 'subline', copy.subline, content?.description || store.description, copy.subline);
  const image = slide.imageUrl || slide.productImageUrl || store.bannerUrl || services.find((s) => s.image)?.image || '';
  const collects = info.terms.places.includes('CUSTOMER_LOCATION');
  const fastest = services.map((s) => s.duration).filter((d) => /day|hour|hr/i.test(d)).sort((a, b) => (/day/i.test(a) ? 24 : 1) * parseFloat(a) - (/day/i.test(b) ? 24 : 1) * parseFloat(b))[0];
  const points = [
    ...(collects ? [{ icon: TruckIcon, title: 'We collect and bring back', text: info.terms.areas.length ? `${info.terms.areas.length} area${info.terms.areas.length === 1 ? '' : 's'}, from ${formatMoney(Math.min(...info.terms.areas.map((a) => a.fee)), currency)}` : 'Give your address when you order' }] : [{ icon: BuildingStorefrontIcon, title: 'Drop off at the counter', text: store.address || 'Choose a time that suits you' }]),
    ...(fastest ? [{ icon: ClockIcon, title: `Ready from ${fastest}`, text: 'Each garment shows its own time' }] : []),
  ];
  return (
    <section className="relative isolate -mt-24 overflow-hidden bg-slate-50 pb-16 pt-32 text-slate-900 dark:bg-[#060911] dark:text-white lg:min-h-[100svh] lg:pb-20 lg:pt-36">
      <div className="absolute inset-0 -z-10">
        <EditableElement targetId={current ? `${at}.image` : 'drycleaning.home.hero.image'} label={slides.length > 1 ? `Slide ${current + 1} Photo` : 'Hero Photo'} type="image" defaultValue={image} className="h-full w-full">
          {(v) => (v || image ? <img src={v || image} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" /> : <span />)}
        </EditableElement>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-50 via-slate-50/90 to-slate-50/50 dark:from-[#060911] dark:via-[#060911]/90 dark:to-[#060911]/50" />
        <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-[26rem] w-[26rem] rounded-full bg-[color:var(--brand)] opacity-15 blur-[110px]" />
      </div>
      <div className="mx-auto grid max-w-[1380px] items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:px-10">
        <div className="min-w-0 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-3">
            <EditableElement targetId={`${at}.badgeText`} label="Small Heading" defaultValue={shopBadge(slide.badgeText || content?.badgeText) || 'Dry cleaning & laundry'}>
              {(v) => (v ? <p className={`inline-flex items-center gap-2 rounded-full border bg-white/90 px-4 py-2 dark:bg-white/10 ${LINE} ${LABEL} !tracking-wider`}><SparklesIcon className="h-4 w-4" aria-hidden />{v}</p> : null)}
            </EditableElement>
            {info.reviews.average && <p className={`inline-flex items-center gap-2 rounded-full border bg-white/90 px-4 py-2 text-sm dark:bg-white/10 ${LINE}`}><Stars value={info.reviews.average} /><b>{info.reviews.average}</b> from {info.reviews.count} review{info.reviews.count === 1 ? '' : 's'}</p>}
          </div>
          <EditableElement targetId={`${at}.headline`} label="Hero Title" defaultValue={title}>{(v) => <h1 className="mt-6 max-w-2xl text-balance text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-6xl xl:text-7xl">{v}</h1>}</EditableElement>
          <EditableElement targetId={`${at}.subline`} label="Hero Subtitle" type="textarea" defaultValue={text}>{(v) => <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-700 dark:text-slate-200 sm:text-xl">{v}</p>}</EditableElement>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#order" className={`lg:hidden ${SOLID}`}>{collects ? 'Schedule collection' : 'Start an order'}</a>
            <a href="#services" className={`inline-flex items-center gap-2 rounded-2xl border bg-white px-7 py-4 font-bold transition hover:border-slate-400 dark:bg-slate-900 ${LINE}`}><EditableElement targetId="drycleaning.home.hero.secondaryButton" label="Second Button" inline defaultValue="See prices">{(v) => <span>{v}</span>}</EditableElement></a>
            <a href="#track" className="inline-flex items-center px-4 py-4 font-bold underline underline-offset-4">Track an order</a>
          </div>
          <ul className="mt-9 grid max-w-xl gap-3 sm:grid-cols-2">
            {points.map((p) => (
              <li key={p.title} className={`flex items-center gap-3.5 rounded-2xl border bg-white/90 p-4 dark:bg-white/[0.06] ${LINE}`}><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[color:var(--btn)] text-[color:var(--ink)]"><p.icon className="h-6 w-6" aria-hidden /></span><span className="min-w-0"><b className="block">{p.title}</b><span className={`block truncate text-sm ${MUTED}`}>{p.text}</span></span></li>
            ))}
          </ul>
          {slides.length > 1 && <div className="mt-8 flex">{slides.map((_, i) => <button key={i} type="button" onClick={() => go(i)} aria-label={`Photo ${i + 1}`} aria-current={i === current} className="p-2"><span className={`block h-2 rounded-full transition-all ${i === current ? 'w-8 bg-[color:var(--btn)]' : 'w-2 bg-slate-400'}`} /></button>)}</div>}
        </div>
        <div id="order" className={`relative min-w-0 scroll-mt-28 p-5 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.25)] sm:p-8 lg:col-span-5 ${CARD}`}>
          <span aria-hidden className="absolute inset-x-8 top-0 h-1 rounded-b-full bg-[color:var(--brand)]" />
          <EditableElement targetId="drycleaning.home.hero.bookingTitle" label="Order Card Title" defaultValue={collects ? 'Schedule a collection' : 'Start your order'}>{(v) => <h2 className="mb-6 text-2xl font-extrabold tracking-tight">{v}</h2>}</EditableElement>
          <OrderCard listings={marketplaceListings} button={<EditableElement targetId="drycleaning.home.hero.bookingButton" label="Order Button" inline defaultValue={sectionText(content, 'buttonText', undefined, '', copy.buttonText)}>{(v) => <span>{v}</span>}</EditableElement>} />
        </div>
      </div>
    </section>
  );
}
