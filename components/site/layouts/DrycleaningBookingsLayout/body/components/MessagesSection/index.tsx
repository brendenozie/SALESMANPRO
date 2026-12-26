'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon, ClockIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import Reveal from '@/components/site/services/Reveal';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { formatMoney, writeBasket } from '@/components/site/services/useServiceBooking';
import { CARD, Heading, LINE, MUTED, Photo, readyIn, SOLID, Stepper, TINT, useOrder, WRAP } from '../../../parts';

/** The price list, garment by garment. Add what you have and the total follows you down the page. */
export default function ServicesSection({ marketplaceListings, sectionContent }: { marketplaceListings?: any[] | null; sectionContent?: any }) {
  const { services, currency, page, editing } = useBookingSite(marketplaceListings);
  const order = useOrder();
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [all, setAll] = useState(false);
  const groups = useMemo(() => [...new Set(services.map((s) => s.category).filter(Boolean))], [services]);
  const found = services.filter((s) => (!group || s.category === group) && `${s.name} ${s.description} ${s.category}`.toLowerCase().includes(search.trim().toLowerCase()));
  if (!services.length && !editing) return null;
  return (
    <section id="services" className={`relative scroll-mt-24 py-14 sm:py-20 lg:py-28 ${TINT}`}>
      <div className={WRAP}>
        <div className="mb-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <Heading name="services" label="Price list" sectionContent={sectionContent} />
          {services.length > 4 && <label className={`flex w-full items-center gap-3 rounded-2xl border bg-white px-5 dark:bg-[#0e1420] lg:w-96 ${LINE}`}><MagnifyingGlassIcon className="h-5 w-5 shrink-0" aria-hidden /><span className="sr-only">Find a garment</span><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a garment" className="w-full bg-transparent py-4 text-base outline-none placeholder:text-slate-500" /></label>}
        </div>
        {groups.length > 1 && (
          <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label="Kind of garment">
            {['', ...groups].map((g) => <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={`rounded-xl border px-5 py-2.5 font-bold transition ${group === g ? 'border-transparent bg-[color:var(--btn)] text-[color:var(--ink)]' : `bg-white dark:bg-[#0e1420] ${LINE}`}`}>{g || 'Everything'}</button>)}
          </div>
        )}
        {!services.length && <p className={`rounded-3xl border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Add your garments and prices in the dashboard and they appear here.</p>}
        {services.length > 0 && !found.length && <p className={MUTED}>We could not find that. <button type="button" className="font-bold underline" onClick={() => { setSearch(''); setGroup(''); }}>Show everything</button>, or <Link href={page('contact')} className="font-bold underline">ask us</Link>.</p>}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {found.slice(0, all ? undefined : 9).map((s) => {
            const i = services.indexOf(s);
            const n = order.basket[s.id] || 0;
            return (
              <Reveal key={s.id} className={`group flex flex-col p-4 transition hover:shadow-xl ${CARD} ${n ? '!border-[color:var(--accent)]' : ''}`}>
                <EditableElement targetId={`drycleaning.home.services.item${i}.image`} label={`${s.name} Photo`} type="image" defaultValue={s.image || ''}>
                  {(v) => (
                    <div className="relative">
                      <Photo src={v || s.image} className="aspect-[2/1] rounded-2xl sm:aspect-[16/10]" />
                      <span className="absolute right-3 top-3 rounded-full bg-[color:var(--btn)] px-4 py-1.5 font-extrabold tabular-nums text-[color:var(--ink)] shadow-md">{formatMoney(s.price, currency)}</span>
                      {s.category && <span className="absolute bottom-3 left-3 rounded-lg bg-white/95 px-3 py-1 text-sm font-bold text-slate-900">{s.category}</span>}
                    </div>
                  )}
                </EditableElement>
                <div className="flex flex-1 flex-col px-2 pt-5">
                  <Link href={page(`products/${s.id}`)} className="underline-offset-4 hover:underline"><EditableElement targetId={`drycleaning.home.services.item${i}.name`} label={`${s.name} Name`} defaultValue={s.name}>{(v) => <h3 className="text-2xl font-extrabold leading-snug tracking-tight">{v}</h3>}</EditableElement></Link>
                  {s.description && <p className={`mt-2 line-clamp-2 leading-relaxed ${MUTED}`}>{s.description}</p>}
                  <div className={`mt-auto flex min-h-[4.5rem] items-center justify-between gap-3 border-t pt-4 ${LINE} ${s.description ? 'mt-5' : ''}`}>
                    <span className={`inline-flex items-center gap-2 text-sm font-semibold ${MUTED}`}><ClockIcon className="h-5 w-5 shrink-0" aria-hidden />{readyIn(s.duration) || 'Ask us how long'}</span>
                    <Stepper service={s} />
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
        {found.length > 9 && !all && <button type="button" onClick={() => setAll(true)} className={`mt-10 rounded-2xl border bg-white px-7 py-4 font-bold dark:bg-[#0e1420] ${LINE}`}>All {found.length} garments and services</button>}
      </div>
      {order.count > 0 && !editing && (
        <div role="region" aria-label="Your order" className="sticky bottom-4 z-40 mt-10 px-4">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 rounded-2xl bg-slate-900 p-3 pl-6 text-white shadow-2xl dark:bg-white dark:text-slate-900">
            <span className="min-w-0"><b className="block text-lg tabular-nums">{formatMoney(order.total, currency)}</b><span className="block truncate text-sm opacity-80">{order.lines.map((l) => `${l.quantity} x ${l.service.name}`).join(', ')}</span></span>
            <Link href={page('checkout', { items: writeBasket(order.basket), place: order.collect ? 'CUSTOMER_LOCATION' : 'ON_SITE' })} className={`shrink-0 !px-5 !py-3.5 ${SOLID}`}>{order.collect ? 'Schedule collection' : 'Choose a time'}<ArrowRightIcon className="hidden h-5 w-5 sm:block" aria-hidden /></Link>
          </div>
        </div>
      )}
    </section>
  );
}
