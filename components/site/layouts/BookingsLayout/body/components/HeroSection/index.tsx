'use client';

import React, { useEffect, useMemo, useState } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { ArrowUpRightIcon, CalendarDaysIcon, CheckCircleIcon, ChevronRightIcon, ClockIcon, MagnifyingGlassIcon, ShieldCheckIcon, UserIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { heroSlidesOf, shopBadge, Stars, useSlides } from '@/components/site/services/siteParts';
import { changeTerms, sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { formatDay, formatMoney, localDate } from '@/components/site/services/useServiceBooking';
import { fromDate, toDate, useQuickBook, type QuickBook } from '@/components/site/services/useQuickBook';
import { HUB_COPY, withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';
import { CARD, FIELD, LINE, MUTED, Picture, SOLID } from '../../../parts';

const copy = HUB_COPY.hero;
type Step = 'service' | 'person' | 'date' | 'time';

function Row({ id, n, label, value, icon: Icon, open, done, disabled, onOpen, children }: { id: string; n: number; label: string; value: string; icon: any; open: boolean; done: boolean; disabled?: boolean; onOpen: () => void; children: React.ReactNode }) {
  return (
    <div className={`rounded-2xl border transition-colors ${LINE} ${open ? 'bg-neutral-50 dark:bg-neutral-800/50' : 'bg-white dark:bg-neutral-900'} ${disabled ? 'opacity-55' : ''}`}>
      <button type="button" disabled={disabled} onClick={onOpen} aria-expanded={open} aria-controls={`ticket-${id}`} className="flex w-full items-center gap-3.5 p-4 text-left disabled:cursor-not-allowed">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${open || done ? 'border-[color:var(--accent)] text-[color:var(--accent)]' : LINE}`}><Icon className="h-5 w-5" aria-hidden /></span>
        <span className="min-w-0 flex-1"><span className={`block text-sm ${MUTED}`}>{n}. {label}</span><span className="block truncate font-bold">{value}</span></span>
        {done && <CheckCircleIcon className="h-6 w-6 shrink-0 text-[color:var(--accent)]" aria-hidden />}
      </button>
      {open && <div id={`ticket-${id}`} className="px-4 pb-4">{children}</div>}
    </div>
  );
}

/** The booking ticket: one question at a time, each filled in from the real diary. */
function Ticket({ listings, wanted, button }: { listings?: any[] | null; wanted: { id: string; at: number }; button: React.ReactNode }) {
  const { services, currency, info, store, editing } = useBookingSite(listings);
  const open = useMemo(() => services.filter((s) => s.open), [services]);
  const [id, setId] = useState('');
  const [step, setStep] = useState<Step>('service');
  const [search, setSearch] = useState('');
  const [dated, setDated] = useState(false);
  const service = open.find((s) => s.id === id) || null;
  const book: QuickBook = useQuickBook(service, { active: Boolean(service) });
  const choose = (next: string) => { setId(next); setDated(false); setStep('date'); };
  useEffect(() => { if (wanted.id) choose(wanted.id); }, [wanted]);
  if (!open.length) return <p className={MUTED}>{editing ? 'Add services in your dashboard and they can be booked here.' : `Online booking opens soon.${store.contactPhone ? ` Call us on ${store.contactPhone}.` : ''}`}</p>;

  const found = open.filter((s) => `${s.name} ${s.category} ${s.description}`.toLowerCase().includes(search.trim().toLowerCase()));
  const people = info.team.filter((p) => !service || !p.serviceIds.length || p.serviceIds.includes(service.id));
  const person = people.find((p) => p.id === book.staffId);
  const withPeople = people.length > 1;
  const n = (s: Step) => ['service', ...(withPeople ? ['person'] : []), 'date', 'time'].indexOf(s) + 1;
  const pick = (d: string) => { book.setDate(d); setDated(true); setStep('time'); };
  const next = !service ? 'Choose a service' : !dated ? 'Choose a day' : !book.time ? 'Choose a time' : null;
  const chip = (on: boolean) => `rounded-xl border px-3 py-2.5 font-bold transition ${on ? 'border-transparent bg-[color:var(--btn)] text-[color:var(--ink)]' : `bg-white hover:border-neutral-400 dark:bg-neutral-950 ${LINE}`}`;
  return (
    <div className="space-y-3">
      <Row id="service" n={1} label="Service" icon={MagnifyingGlassIcon} value={service ? service.name : 'What do you need?'} open={step === 'service'} done={Boolean(service)} onOpen={() => setStep('service')}>
        {open.length > 4 && <label className="mb-3 block"><span className="sr-only">Search services</span><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search services" className={FIELD} /></label>}
        <ul className={`max-h-72 divide-y overflow-y-auto rounded-xl border bg-white dark:bg-neutral-950 ${LINE} divide-neutral-200 dark:divide-neutral-800`}>
          {found.map((s) => (
            <li key={s.id}><button type="button" aria-pressed={id === s.id} onClick={() => choose(s.id)} className="flex w-full items-center gap-3 p-3 text-left hover:bg-neutral-100 dark:hover:bg-neutral-900">
              <Picture src={s.image} name={s.name} className="h-11 w-11 shrink-0 rounded-lg" />
              <span className="min-w-0 flex-1"><span className="block truncate font-bold">{s.name}</span><span className={`block truncate text-sm ${MUTED}`}>{[s.category, s.duration].filter(Boolean).join(' · ')}</span></span>
              <span className="shrink-0 font-extrabold tabular-nums text-[color:var(--accent)]">{formatMoney(s.price, currency)}</span>
            </button></li>
          ))}
          {!found.length && <li className={`p-4 text-center ${MUTED}`}>Nothing matches “{search}”.</li>}
        </ul>
      </Row>
      {withPeople && (
        <Row id="person" n={n('person')} label="Professional (optional)" icon={UserIcon} value={person?.name || 'Anyone available'} open={step === 'person'} done={Boolean(service)} disabled={!service} onOpen={() => setStep('person')}>
          <div className="grid gap-2 sm:grid-cols-2">
            {[{ id: '', name: 'Anyone available', jobTitle: 'More times to choose from' }, ...people].map((p) => <button key={p.id} type="button" aria-pressed={book.staffId === p.id} onClick={() => { book.setStaffId(p.id); setStep(dated ? 'time' : 'date'); }} className={`text-left ${chip(book.staffId === p.id)}`}>{p.name}<span className="block text-sm font-normal opacity-80">{p.jobTitle}</span></button>)}
          </div>
        </Row>
      )}
      <Row id="date" n={n('date')} label="Day" icon={CalendarDaysIcon} value={dated ? formatDay(book.date) : 'When suits you?'} open={step === 'date'} done={dated} disabled={!service} onOpen={() => setStep('date')}>
        <div className="grid grid-cols-2 gap-2">{([['Today', localDate()], ['Tomorrow', localDate(1)]] as const).map(([label, d]) => <button key={label} type="button" onClick={() => pick(d)} className={chip(dated && book.date === d)}>{label}</button>)}</div>
        <div className={`hub-calendar mt-3 flex justify-center rounded-xl border bg-white p-2 dark:bg-neutral-950 ${LINE}`}>{book.ready && <DatePicker inline selected={dated ? toDate(book.date) : null} onChange={(d) => d && pick(fromDate(d as Date))} minDate={new Date()} />}</div>
      </Row>
      <Row id="time" n={n('time')} label="Time" icon={ClockIcon} value={book.time || 'Pick a free time'} open={step === 'time'} done={Boolean(book.time)} disabled={!dated} onOpen={() => setStep('time')}>
        <div aria-live="polite">
          {book.loading ? <div className="grid grid-cols-4 gap-2" aria-label="Loading times">{Array.from({ length: 8 }, (_, i) => <span key={i} className="h-11 animate-pulse rounded-xl bg-neutral-200 dark:bg-neutral-800" />)}</div>
            : book.error ? <p className="text-sm text-red-700 dark:text-red-400">{book.error} <button type="button" onClick={book.retry} className="font-bold underline">Try again</button></p>
              : !book.slots.length ? <p className="rounded-xl bg-amber-50 p-3.5 text-amber-900 dark:bg-amber-950 dark:text-amber-100">{book.closedReason || 'No times are free on this day.'} <button type="button" onClick={() => setStep('date')} className="font-bold underline">Choose another day</button></p>
                : <div className="grid max-h-60 grid-cols-4 gap-2 overflow-y-auto">{book.slots.map((s) => <button key={s.startTime} type="button" aria-pressed={book.time === s.startTime} onClick={() => book.setTime(s.startTime)} className={`!px-1 tabular-nums ${chip(book.time === s.startTime)}`}>{s.startTime}</button>)}</div>}
        </div>
      </Row>
      {service && <div className={`flex items-end justify-between border-t border-dashed pt-4 ${LINE}`}><span className={`text-sm ${MUTED}`}>{[service.duration, dated && book.time ? `${formatDay(book.date)}, ${book.time}` : ''].filter(Boolean).join(' · ')}</span><span className="shrink-0 pl-3 text-2xl font-extrabold tabular-nums">{formatMoney(service.price, currency)}</span></div>}
      <button type="button" disabled={Boolean(next)} onClick={() => book.go()} className={`w-full !py-4 ${SOLID}`}>{next || button}<ChevronRightIcon className="h-5 w-5" aria-hidden /></button>
      <p className={`text-center text-sm ${MUTED}`}>{changeTerms(info.terms)}</p>
      <style jsx global>{`
        .hub-calendar .react-datepicker { border: 0; background: transparent; font-family: inherit; }
        .hub-calendar .react-datepicker__header { background: transparent; border-color: #e5e5e5; }
        .hub-calendar .react-datepicker__day, .hub-calendar .react-datepicker__day-name { width: 2.4rem; line-height: 2.4rem; margin: 0.08rem; }
        .hub-calendar .react-datepicker__day--selected { background: var(--btn) !important; color: var(--ink) !important; border-radius: .6rem; }
        .hub-calendar .react-datepicker__day--keyboard-selected:not(.react-datepicker__day--selected) { background: transparent; color: inherit; }
        .dark .hub-calendar .react-datepicker__header { border-color: #262626; }
        .dark .hub-calendar .react-datepicker__current-month, .dark .hub-calendar .react-datepicker__day-name, .dark .hub-calendar .react-datepicker__day { color: #e5e5e5; }
        .dark .hub-calendar .react-datepicker__day--disabled { color: #525252; }
        .dark .hub-calendar .react-datepicker__day:not(.react-datepicker__day--disabled):hover { background: #262626; }
      `}</style>
    </div>
  );
}

export default function Hero({ heroSlides, ownSlides, marketplaceListings, sectionContent: raw }: { heroSlides?: any[] | null; ownSlides?: any[] | null; marketplaceListings?: any[] | null; sectionContent?: any }) {
  const { store, info, services, editing } = useBookingSite(marketplaceListings);
  const content = withoutOldSamples(raw);
  const slides = heroSlidesOf({ heroSlides, own: ownSlides, sectionContent: content });
  const [current, go] = useSlides(slides.length, editing);
  const slide = slides[current] || {};
  const at = current ? `bookings.home.hero.slide${current}` : 'bookings.home.hero';
  const title = slide.headline || slide.title || sectionText(content, 'headline', copy.headline, content?.name, copy.headline);
  const text = slide.subline || sectionText(content, 'subline', copy.subline, content?.description || store.description, copy.subline);
  const image = slide.imageUrl || slide.productImageUrl || store.bannerUrl || services.find((s) => s.image)?.image || '';
  const [wanted, setWanted] = useState({ id: '', at: 0 });
  const today = info.hours[info.today];
  return (
    <section className={`relative -mt-24 overflow-hidden border-b bg-neutral-50 pb-14 pt-32 text-neutral-950 dark:bg-neutral-950 dark:text-white lg:pb-20 lg:pt-40 ${LINE}`}>
      <div aria-hidden className="pointer-events-none absolute inset-0 text-neutral-300 [background-image:radial-gradient(circle,currentColor_1px,transparent_1px)] [background-size:24px_24px] dark:text-neutral-800" />
      <div className="relative mx-auto grid max-w-7xl items-start gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        <div className="min-w-0 lg:col-span-7">
          <EditableElement targetId={`${at}.badgeText`} label="Small Heading" defaultValue={shopBadge(slide.badgeText || content?.badgeText) || (info.openNow ? 'Open now, book online' : 'Online booking')}>
            {(v) => (v ? <p className={`mb-6 inline-flex items-center gap-2.5 rounded-full border bg-white px-4 py-2 text-sm font-semibold dark:bg-neutral-900 ${LINE}`}><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-[color:var(--brand)]" />{v}</p> : null)}
          </EditableElement>
          <EditableElement targetId={`${at}.headline`} label="Hero Title" defaultValue={title}>{(v) => <h1 className="text-balance text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-6xl">{v}</h1>}</EditableElement>
          <EditableElement targetId={`${at}.subline`} label="Hero Subtitle" type="textarea" defaultValue={text}>{(v) => <p className={`mt-5 max-w-2xl text-lg leading-relaxed sm:text-xl ${MUTED}`}>{v}</p>}</EditableElement>
          <a href="#book" className={`mt-7 lg:!hidden ${SOLID}`}>Book an appointment</a>
          {services.length > 0 && (
            <div className="mt-8">
              <p className={`mb-3 text-sm font-semibold ${MUTED}`}>Popular services</p>
              <div className="flex flex-wrap gap-2.5">
                {services.filter((s) => s.open).slice(0, 5).map((s) => <button key={s.id} type="button" onClick={() => { setWanted((w) => ({ id: s.id, at: w.at + 1 })); document.getElementById('book')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }} className={`group inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-3 font-semibold transition hover:border-[color:var(--accent)] dark:bg-neutral-900 ${LINE}`}>{s.name}<ArrowUpRightIcon className="h-4 w-4 opacity-60" aria-hidden /></button>)}
              </div>
            </div>
          )}
          {(image || editing) && (
            <div className={`mt-9 hidden p-3 shadow-sm sm:block ${CARD}`}>
              <div className="relative aspect-[16/8] overflow-hidden rounded-2xl bg-neutral-200 dark:bg-neutral-800">
                <EditableElement targetId={current ? `${at}.image` : 'bookings.home.hero.image'} label={slides.length > 1 ? `Slide ${current + 1} Photo` : 'Hero Photo'} type="image" defaultValue={image} className="h-full w-full">{(v) => (v || image ? <img src={v || image} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" /> : <span />)}</EditableElement>
                {(info.reviews.average || today) && (
                  <div className={`absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-xl border bg-white/95 px-4 py-3 dark:bg-neutral-950/95 ${LINE}`}>
                    {info.reviews.average ? <span className="flex items-center gap-2"><Stars value={info.reviews.average} /><b>{info.reviews.average}</b><span className={MUTED}>from {info.reviews.count} review{info.reviews.count === 1 ? '' : 's'}</span></span> : <span className="flex items-center gap-2 font-semibold"><ShieldCheckIcon className="h-5 w-5 text-[color:var(--accent)]" aria-hidden />{info.terms.approvalNeeded ? 'Every booking is confirmed by us' : 'Confirmed straight away'}</span>}
                    {today && <span className="flex items-center gap-2 font-semibold"><ClockIcon className="h-5 w-5 text-[color:var(--accent)]" aria-hidden />{today.open ? `Today ${today.open} to ${today.close}` : 'Closed today'}</span>}
                  </div>
                )}
              </div>
              {slides.length > 1 && <div className="flex justify-center pt-1">{slides.map((_, i) => <button key={i} type="button" onClick={() => go(i)} aria-label={`Photo ${i + 1}`} aria-current={i === current} className="p-2"><span className={`block h-2 rounded-full transition-all ${i === current ? 'w-7 bg-[color:var(--btn)]' : 'w-2 bg-neutral-400'}`} /></button>)}</div>}
            </div>
          )}
        </div>
        <div id="book" className={`relative min-w-0 scroll-mt-28 overflow-hidden shadow-xl shadow-neutral-950/5 lg:col-span-5 ${CARD}`}>
          <div aria-hidden className="h-1.5 bg-[color:var(--brand)]" />
          <div className="p-5 sm:p-7">
            <EditableElement targetId="bookings.home.hero.bookingTitle" label="Ticket Title" defaultValue="Book an appointment">{(v) => <h2 className="text-2xl font-extrabold tracking-tight">{v}</h2>}</EditableElement>
            <EditableElement targetId="bookings.home.hero.bookingSubtitle" label="Ticket Subtitle" defaultValue="Only times that are really free are shown.">{(v) => (v ? <p className={`mb-5 mt-1 ${MUTED}`}>{v}</p> : null)}</EditableElement>
            <Ticket listings={marketplaceListings} wanted={wanted} button={<EditableElement targetId="bookings.home.hero.bookingButton" label="Booking Button" inline defaultValue={sectionText(content, 'buttonText', undefined, '', copy.buttonText)}>{(v) => <span>{v}</span>}</EditableElement>} />
          </div>
        </div>
      </div>
    </section>
  );
}
