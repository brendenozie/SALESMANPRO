'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { ArrowRightIcon, CalendarDaysIcon, ScissorsIcon } from '@heroicons/react/24/outline';
import { EditableElement, useEditableContent } from '@/components/website-builder/EditableElement';
import { Dialog } from '@/components/site/services/siteParts';
import { accentClass, accentStyle } from '@/components/site/services/accent';
import { sectionText, useBookingSite, type SiteService } from '@/components/site/services/useBookingSite';
import { formatDay, formatMoney } from '@/components/site/services/useServiceBooking';
import { fromDate, toDate, useQuickBook } from '@/components/site/services/useQuickBook';
import { BARBER_COPY, withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';

/** The barbershop's own look: black, white and one colour; heavy capitals against light serif italics. */
export const WRAP = 'mx-auto max-w-[1400px] px-5 sm:px-6 lg:px-8';
export const PAGE = 'bg-white text-zinc-900 dark:bg-[#050505] dark:text-white';
export const LABEL = 'text-xs font-bold uppercase tracking-[0.22em] text-[color:var(--accent)]';
export const MUTED = 'text-zinc-600 dark:text-zinc-400';
export const H3 = 'text-2xl font-black uppercase leading-none tracking-tighter';
export const SOLID = 'inline-flex items-center justify-center gap-3 rounded-full bg-[color:var(--btn)] px-8 py-4 text-sm font-black uppercase tracking-widest text-[color:var(--ink)] transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50';
export const LINE = 'border-zinc-200 dark:border-white/10';

export const useTheme = () => {
  const { look } = useBookingSite();
  return { className: accentClass, style: accentStyle(look.primary) };
};

/** "Cuts & Treatments" becomes CUTS & over a light italic "Treatments". Works for whatever the owner types. */
export function TwoTone({ text, outline = false }: { text: string; outline?: boolean }) {
  const words = String(text || '').trim().split(/\s+/);
  const last = words.length > 1 ? words.pop() : '';
  return (
    <>
      <span className="uppercase">{words.join(' ')}</span>{' '}
      {last && (outline
        ? <span className="block uppercase text-transparent [-webkit-text-stroke:1.5px_#a1a1aa] dark:[-webkit-text-stroke:1.5px_#71717a]">{last}</span>
        : <span className="block font-serif font-light italic text-zinc-500 dark:text-zinc-400">{last}</span>)}
    </>
  );
}

export function Heading({ name, target = name, second = 'description', label, title, sectionContent: raw, outline }: { name: keyof typeof BARBER_COPY; target?: string; second?: string; label: string; title?: string; sectionContent?: any; outline?: boolean }) {
  const { isEditorMode, isPreviewMode } = useEditableContent();
  const content = withoutOldSamples(raw);
  const copy = BARBER_COPY[name] as Record<string, string>;
  const at = `barbershop.home.${target}`;
  return (
    <div className="max-w-3xl">
      <EditableElement targetId={`${at}.badge`} label="Small Heading" defaultValue={content?.badge || label}>
        {(v) => (v || (isEditorMode && !isPreviewMode) ? <p className={`mb-5 flex items-center gap-4 ${LABEL}`}><span className="h-px w-10 bg-[color:var(--brand)]" aria-hidden />{v || 'Small heading (optional)'}</p> : null)}
      </EditableElement>
      <EditableElement targetId={`${at}.title`} label="Section Title" defaultValue={sectionText(content, 'title', copy.title, title, copy.title)}>
        {(v) => <h2 className="text-balance text-5xl font-black leading-[0.9] tracking-tighter sm:text-7xl lg:text-8xl"><TwoTone text={v} outline={outline} /></h2>}
      </EditableElement>
      <EditableElement targetId={`${at}.${second}`} label="Section Text" type="textarea" defaultValue={sectionText(content, second, undefined, '', copy[second] || '')}>
        {(v) => (v ? <p className={`mt-6 max-w-xl text-lg leading-relaxed ${MUTED}`}>{v}</p> : null)}
      </EditableElement>
    </div>
  );
}

/** A photo, or a barber's-pole panel when the shop has not added one. Never a stock photo of someone else's work. */
export function Photo({ src, alt = '', className = '', children }: { src?: string | null; alt?: string; className?: string; children?: React.ReactNode }) {
  return (
    <div className={`relative overflow-hidden bg-zinc-900 ${className}`}>
      {src ? <img src={src} alt={alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" /> : <ScissorsIcon aria-hidden className="absolute -right-6 -top-6 h-48 w-48 rotate-12 text-white/10" />}
      {children}
    </div>
  );
}

const field = 'w-full cursor-pointer appearance-none border-b border-zinc-400 bg-transparent py-2 text-base font-medium outline-none focus:border-zinc-950 focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] dark:border-white/30 dark:focus:border-white [&>option]:text-black';
const small = 'mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[color:var(--accent)]';

/** Service, barber, day and time. Every time shown is free in the shop's diary at this moment. */
export function BookPanel({ services, start, staffId = '', buttonText = 'Book the chair' }: { services: SiteService[]; start?: string; staffId?: string; buttonText?: React.ReactNode }) {
  const { currency, info, store, editing } = useBookingSite();
  const open = services.filter((s) => s.open);
  const [id, setId] = useState(start || '');
  const service = open.find((s) => s.id === id) || open[0];
  const book = useQuickBook(service, { staffId });
  const [all, setAll] = useState(false);
  // The panel can be open twice: in the hero and in a drawer.
  const dateId = start || staffId ? 'barber-day-drawer' : 'barber-day';
  if (!service) return <p className={MUTED}>{editing ? 'Add services in your dashboard and they can be booked here.' : `Online booking opens soon.${store.contactPhone ? ` Call us on ${store.contactPhone}.` : ''}`}</p>;
  const people = book.staff.length ? book.staff : info.team;
  const times = all ? book.slots : book.slots.slice(0, 8);
  return (
    <div className="space-y-5">
      <label className="block">
        <span className={small}>Service</span>
        <select value={service.id} onChange={(e) => setId(e.target.value)} className={field}>
          {open.map((s) => <option key={s.id} value={s.id}>{[s.name, formatMoney(s.price, currency), s.duration].filter(Boolean).join(' · ')}</option>)}
        </select>
      </label>
      {people.length > 1 && (
        <label className="block">
          <span className={small}>Barber</span>
          <select value={book.staffId} onChange={(e) => book.setStaffId(e.target.value)} className={field}>
            <option value="">Any available barber</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      )}
      <div className="barber-calendar">
        {/* Not inside its label: a click on a day would go on to the field and open the calendar again. */}
        <div>
          <label htmlFor={dateId} className={small}>Date</label>
          <span className="flex items-center gap-2 border-b border-zinc-400 dark:border-white/30">
            <CalendarDaysIcon className="h-5 w-5 shrink-0" aria-hidden />
            {book.ready ? <DatePicker id={dateId} autoComplete="off" selected={toDate(book.date)} onChange={(d) => d && book.setDate(fromDate(d as Date))} minDate={new Date()} dateFormat="EEEE, d MMMM" className="w-full cursor-pointer bg-transparent py-2 text-base font-medium outline-none" /> : <span className="py-2 text-base">&nbsp;</span>}
          </span>
        </div>
      </div>
      <div aria-live="polite">
        <span className={small}>Time</span>
        {book.loading ? (
          <div className="mt-2 grid grid-cols-4 gap-2" aria-label="Loading times">{Array.from({ length: 8 }, (_, i) => <span key={i} className="h-11 animate-pulse bg-zinc-100 dark:bg-white/5" />)}</div>
        ) : book.error ? (
          <p className="mt-2 text-sm text-red-700 dark:text-red-400">{book.error} <button type="button" onClick={book.retry} className="font-bold underline">Try again</button></p>
        ) : !book.slots.length ? (
          <p className="mt-2 bg-zinc-100 p-3 text-sm dark:bg-white/10">{book.closedReason || 'Every chair is taken on this day.'} Try another day{book.staffId ? ' or another barber' : ''}.</p>
        ) : (
          <>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {times.map((s) => (
                <button key={s.startTime} type="button" aria-pressed={book.time === s.startTime} onClick={() => book.setTime(s.startTime)} className={`h-11 border font-mono text-sm transition ${book.time === s.startTime ? 'border-zinc-950 bg-zinc-950 font-bold text-white dark:border-white dark:bg-white dark:text-black' : 'border-transparent bg-zinc-100 hover:border-zinc-400 dark:bg-white/10 dark:hover:border-white/50'}`}>{s.startTime}</button>
              ))}
            </div>
            {book.slots.length > 8 && <button type="button" onClick={() => setAll(!all)} className="mt-3 text-sm font-semibold underline underline-offset-4">{all ? 'Fewer times' : `${book.slots.length - 8} more times`}</button>}
          </>
        )}
      </div>
      <button type="button" disabled={!book.time} onClick={() => book.go()} className={`${SOLID} w-full !rounded-none`}>
        {buttonText} <ArrowRightIcon className="h-4 w-4" aria-hidden />
      </button>
      <p aria-live="polite" className={`min-h-[1.25rem] text-center text-sm ${MUTED}`}>{book.time ? `${formatDay(book.date)} at ${book.time}` : 'Choose a time to continue'}</p>
      <style jsx global>{`
        .barber-calendar .react-datepicker-wrapper { width: 100%; }
        .react-datepicker-popper { z-index: 60 !important; }
        .barber-calendar .react-datepicker__day--selected { background: var(--btn) !important; color: var(--ink) !important; border-radius: 0; }
        .dark .barber-calendar .react-datepicker, .dark .barber-calendar .react-datepicker__header { background: #0d0d0d; border-color: #27272a; color: #fff; }
        .dark .barber-calendar .react-datepicker__current-month, .dark .barber-calendar .react-datepicker__day-name, .dark .barber-calendar .react-datepicker__day { color: #e5e7eb; }
        .dark .barber-calendar .react-datepicker__day--disabled { color: #52525b; }
        .dark .barber-calendar .react-datepicker__day:not(.react-datepicker__day--disabled):hover { background: #27272a; }
      `}</style>
    </div>
  );
}

/** One service, or one barber, opened from the side. */
export function Drawer({ services, service, person, onClose }: { services: SiteService[]; service?: SiteService | null; person?: { id: string; name: string; image: string | null; jobTitle: string; bio: string } | null; onClose: () => void }) {
  const { currency, page } = useBookingSite();
  const theme = useTheme();
  const image = person ? person.image : service?.image;
  return (
    <Dialog side label={person ? `Book ${person.name}` : `Book ${service?.name}`} onClose={onClose} style={theme.style} className={`max-w-xl bg-white text-zinc-900 dark:bg-[#0a0a0a] dark:text-white ${theme.className}`}>
      <Photo src={image} className="h-56 sm:h-64"><div className="absolute inset-0 bg-gradient-to-t from-white via-transparent dark:from-[#0a0a0a]" /></Photo>
      <div className="p-6 sm:p-10">
        <h2 className="text-4xl font-black uppercase tracking-tighter">{person?.name || service?.name}</h2>
        <p className={`mt-3 leading-relaxed ${MUTED}`}>{person ? person.bio || person.jobTitle : service?.description}</p>
        {service && !person && (
          <dl className="my-7 grid grid-cols-2 gap-4">
            <div className={`rounded-xl border p-4 ${LINE}`}><dt className={`text-sm ${MUTED}`}>Price</dt><dd className="font-serif text-2xl italic text-[color:var(--accent-lg)]">{formatMoney(service.price, currency)}</dd></div>
            <div className={`rounded-xl border p-4 ${LINE}`}><dt className={`text-sm ${MUTED}`}>Time in the chair</dt><dd className="text-xl font-bold">{service.duration || 'Ask us'}</dd></div>
          </dl>
        )}
        <div className="mt-7"><BookPanel services={services} start={service?.id} staffId={person?.id} /></div>
        {service && !person && <Link href={page(`products/${service.id}`)} className="mt-4 inline-block font-semibold underline underline-offset-4">Full details</Link>}
      </div>
    </Dialog>
  );
}
