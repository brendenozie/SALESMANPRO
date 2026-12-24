'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, MapPinIcon, ShareIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { resolveProductMedia } from '@/lib/product-media-resolver';
import { isVehicleRental, readMileage, vehiclePrice, vehicleTitle } from '@/lib/automotive/vehicleStatus';
import type { PublicVehicle } from '@/lib/automotive/publicVehicles';
import { CARD, formatPrice, listingsUrl, PAGE, PRIMARY, SECONDARY, whatsappUrl, WIDTH } from './ui';
import { useDealership } from './hooks';
import DealershipForm, { FORM_TITLES, type FormKind } from './forms';
import VehicleCard, { SaveButton, StageBadge } from './VehicleCard';

const textOf = (f: unknown): string => (typeof f === 'string' ? f : f && typeof f === 'object' ? String((f as any).name || (f as any).label || (f as any).value || '') : '');

/** One vehicle: pictures, facts, and everything a visitor can ask for. Both themes use it. */
export default function VehicleView({ vehicle: v, similar, startWith }: { vehicle: PublicVehicle; similar: PublicVehicle[]; startWith?: FormKind | null }) {
  const dealer = useDealership();
  const title = vehicleTitle(v);
  const price = vehiclePrice(v);
  const rental = isVehicleRental(v);
  const available = v.stage === 'AVAILABLE';
  const [form, setForm] = useState<FormKind | null>(startWith && (available || startWith === 'ENQUIRY') ? startWith : null);
  const [shared, setShared] = useState('');
  const media = useMemo(() => (v.images?.length || v.videos?.length ? resolveProductMedia(v).gallery : []), [v]);
  const km = readMileage(v.mileage);
  const phone = v.contact || dealer.phone;
  const [here, setHere] = useState('');
  useEffect(() => { setHere(window.location.href.split('?')[0]); }, []);
  const chat = whatsappUrl(phone, `Hello, I am interested in the ${title}. ${here}`.trim());

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title, url: here });
      else { await navigator.clipboard.writeText(here); setShared('Link copied'); }
    } catch (e: any) {
      if (e?.name !== 'AbortError') setShared('The link could not be copied');
    }
  };
  const specs: [string, React.ReactNode][] = ([
    ['Make', v.make], ['Model', v.model], ['Trim', v.trim], ['Year', v.year], ['Type', v.type], ['Condition', v.condition], ['Mileage', km === null ? null : `${km.toLocaleString('en-US')} km`],
    ['Engine', [v.engineSize ? `${v.engineSize} L` : '', v.engineType].filter(Boolean).join(' ')], ['Power', v.horsepower ? `${v.horsepower} hp` : null], ['Torque', v.torque ? `${v.torque} Nm` : null], ['Fuel', v.fuelType], ['Fuel use', v.fuelEconomy],
    ['Gearbox', v.transmission], ['Drive', v.drivetrain], ['Colour', v.color?.join(', ')], ['Previous owners', v.previousOwners], ['Service history', v.serviceHistory], ['Logbook', v.logbookStatus], ['Tyres', v.tireCondition], ['Warranty', v.warrantyPeriod],
    ['Accident history', v.accidentalHistory ? 'Reported' : null],
  ] as [string, React.ReactNode][]).filter(([, value]) => value !== null && value !== undefined && value !== '');
  const extras = [...(v.features as unknown[]).map(textOf), ...v.amenities.map((a) => a.replace(/_/g, ' '))].filter(Boolean);
  const notes = [v.inspectionVerified && 'Inspected by our team', v.financingAvailable && 'Financing available', v.tradeIn && 'Trade-ins welcome', v.negotiable && 'Price negotiable'].filter(Boolean) as string[];
  const actions: [FormKind, string][] = rental ? [['RENT', PRIMARY], ['ENQUIRY', SECONDARY]] : [['TEST_DRIVE', PRIMARY], ['RESERVE', SECONDARY], ['QUOTE', SECONDARY], ['ENQUIRY', SECONDARY]];
  const shownActions = available ? actions : v.stage === 'RESERVED' ? ([['ENQUIRY', PRIMARY]] as [FormKind, string][]) : [];
  const more = available && !rental ? ([v.tradeIn && 'TRADE_IN', v.financingAvailable && 'FINANCING'].filter(Boolean) as FormKind[]) : [];

  const priceTag = (
    <>{formatPrice(price, dealer.currency)}{price && rental ? <span className="text-base font-medium"> a day</span> : null}</>
  );
  return (
    <div className={`${PAGE} pb-28 lg:pb-16`}>
      <div className={`${WIDTH} pt-6`}>
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-slate-600 dark:text-slate-400"><Link href={listingsUrl()} className="underline">Vehicles</Link>{v.make && <> / <Link href={listingsUrl({ make: v.make })} className="underline">{v.make}</Link></>}</nav>
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2"><StageBadge stage={v.stage} /></div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
            {v.locationName && <p className="mt-2 flex items-center gap-1.5 text-slate-600 dark:text-slate-400"><MapPinIcon className="h-5 w-5" />{v.locationName}</p>}
          </div>
          <div className="flex items-center gap-3">
            <span role="status" className="text-sm">{shared}</span>
            <button type="button" onClick={share} className="rounded-full border border-slate-300 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900" aria-label="Share this vehicle"><ShareIcon className="h-5 w-5" /></button>
            <SaveButton vehicle={{ id: v.id, name: title }} className="border border-slate-300" />
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
          <div className="min-w-0 space-y-10">
            <Gallery media={media} title={title} />
            {specs.length > 0 && (
              <section><h2 className="mb-4 text-xl font-bold">Details</h2>
                <dl className={`${CARD} grid gap-x-8 px-5 sm:grid-cols-2`}>{specs.map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-b border-slate-200 py-3 text-sm dark:border-slate-800"><dt className="text-slate-600 dark:text-slate-400">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>)}</dl>
              </section>
            )}
            {extras.length > 0 && <section><h2 className="mb-4 text-xl font-bold">Features</h2><ul className="grid gap-3 sm:grid-cols-2">{extras.map((f, i) => <li key={`${f}${i}`} className="flex items-center gap-2 text-sm"><CheckIcon className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />{f}</li>)}</ul></section>}
            {(v.longDescription || v.description) && <section><h2 className="mb-3 text-xl font-bold">About this vehicle</h2><p className="whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-300">{(v.longDescription || v.description || '').replace(/<[^>]+>/g, ' ')}</p></section>}
          </div>

          <aside className={`${CARD} space-y-5 p-6 lg:sticky lg:top-[calc(var(--auto-top)+1rem)]`}>
            <p className="text-3xl font-extrabold">{priceTag}</p>
            {v.stage === 'RESERVED' && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Another customer has reserved this vehicle. Send us a question and we will tell you if it becomes available.</p>}
            {v.stage === 'SOLD' && <p className="rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">This vehicle has been sold. <Link className="font-semibold underline" href={listingsUrl()}>See the vehicles we have now</Link>.</p>}
            {notes.length > 0 && <ul className="space-y-1.5 text-sm">{notes.map((n) => <li key={n} className="flex items-center gap-2"><CheckIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />{n}</li>)}</ul>}
            {shownActions.length > 0 && <div className="hidden gap-2 lg:grid">{shownActions.map(([kind, style]) => <button key={kind} type="button" onClick={() => setForm(kind)} className={style}>{FORM_TITLES[kind]}</button>)}</div>}
            {more.length > 0 && <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">{more.map((kind) => <button key={kind} type="button" onClick={() => setForm(kind)} className="underline">{FORM_TITLES[kind]}</button>)}</div>}
            <div className="border-t border-slate-200 pt-4 text-sm dark:border-slate-800">
              <p className="font-bold">{v.contactName || dealer.name}</p>
              {v.contactName && <p className="text-slate-600 dark:text-slate-400">{dealer.name}</p>}
              <p className="mt-2 flex flex-wrap gap-x-5 gap-y-2 font-semibold">
                {phone && <a href={`tel:${phone}`} className="underline">Call {phone}</a>}
                {chat && v.stage !== 'SOLD' && <a href={chat} target="_blank" rel="noopener noreferrer" className="underline">WhatsApp</a>}
              </p>
            </div>
          </aside>
        </div>

        {similar.length > 0 && <section className="mt-16"><h2 className="mb-6 text-2xl font-bold">Similar vehicles</h2><div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{similar.map((s) => <VehicleCard key={s.id} vehicle={s} />)}</div></section>}
      </div>

      {shownActions.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-[60] border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-2">
            {shownActions.slice(0, 2).map(([kind, style]) => <button key={kind} type="button" onClick={() => setForm(kind)} className={`${style} flex-1 px-3`}>{{ TEST_DRIVE: 'Test drive', RESERVE: 'Reserve', RENT: 'Rent', ENQUIRY: 'Ask', QUOTE: 'Quote', TRADE_IN: 'Trade in', FINANCING: 'Financing' }[kind]}</button>)}
            {shownActions.length > 2 && <button type="button" onClick={() => setForm('ENQUIRY')} className={`${SECONDARY} px-4`}>Ask</button>}
          </div>
        </div>
      )}
      {form && <FormDialog title={FORM_TITLES[form]} subtitle={title} onClose={() => setForm(null)}><DealershipForm key={form} kind={form} vehicle={{ id: v.id, name: title, price }} /></FormDialog>}
    </div>
  );
}

export function FormDialog({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', close);
    return () => { document.body.style.overflow = before; document.removeEventListener('keydown', close); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className={`${CARD} max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-b-none p-5 text-slate-900 dark:text-white sm:rounded-2xl sm:p-7`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-4"><div><h2 className="text-xl font-bold">{title}</h2>{subtitle && <p className="text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>}</div><button type="button" autoFocus onClick={onClose} aria-label="Close" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><XMarkIcon className="h-5 w-5" /></button></div>
        {children}
      </div>
    </div>
  );
}

function Gallery({ media, title }: { media: any[]; title: string }) {
  const [index, setIndex] = useState(0);
  const [full, setFull] = useState(false);
  const step = useCallback((by: number) => setIndex((i) => (i + by + media.length) % media.length), [media.length]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => { if (!full) return; if (e.key === 'Escape') setFull(false); if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, [full, step]);
  if (!media.length) return <div className="flex aspect-[16/10] items-center justify-center rounded-2xl bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400">No photos yet. Ask us for some.</div>;
  const now = media[index];
  const show = (item: any, fit: string) => item.type === 'VIDEO'
    ? <video key={item.url} src={item.url} poster={item.posterUrl} controls playsInline className={`h-full w-full ${fit}`} />
    : <img key={item.url} src={item.url} alt={`${title}, picture ${index + 1} of ${media.length}`} className={`h-full w-full ${fit}`} />;
  const arrows = media.length > 1 && ([[-1, 'Previous picture', ChevronLeftIcon, 'left-3'], [1, 'Next picture', ChevronRightIcon, 'right-3']] as const).map(([by, label, Icon, side]) => (
    <button key={label} type="button" aria-label={label} onClick={(e) => { e.stopPropagation(); step(by); }} className={`absolute top-1/2 ${side} -translate-y-1/2 rounded-full bg-black/60 p-2.5 text-white hover:bg-black/80`}><Icon className="h-6 w-6" /></button>
  ));
  return (
    <div>
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-slate-200 dark:bg-slate-800">
        {now.type === 'VIDEO' ? show(now, 'object-contain') : <button type="button" onClick={() => setFull(true)} aria-label="Open full size" className="block h-full w-full">{show(now, 'object-cover')}</button>}
        {arrows}
        <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white">{index + 1} / {media.length}</span>
      </div>
      {media.length > 1 && <div className="mt-3 flex gap-2 overflow-x-auto pb-1">{media.map((m, i) => <button key={i} type="button" onClick={() => setIndex(i)} aria-label={`Picture ${i + 1}`} aria-current={i === index} className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 ${i === index ? 'border-[color:var(--accent)]' : 'border-transparent'}`}><img src={m.thumbnailUrl || m.posterUrl || m.url} alt="" loading="lazy" className="h-full w-full object-cover" /></button>)}</div>}
      {full && <div className="fixed inset-0 z-[130] bg-black/95 p-4" role="dialog" aria-modal="true" aria-label={`${title}, pictures`} onClick={() => setFull(false)}>{show(now, 'object-contain')}{arrows}<button type="button" autoFocus onClick={() => setFull(false)} aria-label="Close" className="absolute right-4 top-4 rounded-full bg-white/15 p-2.5 text-white"><XMarkIcon className="h-6 w-6" /></button></div>}
    </div>
  );
}
