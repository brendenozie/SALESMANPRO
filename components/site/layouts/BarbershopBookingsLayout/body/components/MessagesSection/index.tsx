'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import Reveal from '@/components/site/services/Reveal';
import { useBookingSite, type SiteService } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { Drawer, Heading, LINE, MUTED, PAGE, Photo, WRAP } from '../../../parts';

/** The menu: a tall photograph for each service, with its length and price underneath. */
export default function ServicesSection({ marketplaceListings, sectionContent }: { marketplaceListings?: any[] | null; sectionContent?: any }) {
  const { services, currency, page, editing } = useBookingSite(marketplaceListings);
  const [picked, setPicked] = useState<SiteService | null>(null);
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const groups = useMemo(() => [...new Set(services.map((s) => s.category).filter(Boolean))], [services]);
  const found = services.filter((s) => (!group || s.category === group) && `${s.name} ${s.description}`.toLowerCase().includes(search.trim().toLowerCase()));
  if (!services.length && !editing) return null;
  return (
    <section id="services" className={`relative scroll-mt-20 overflow-hidden py-14 sm:py-20 lg:py-28 ${PAGE}`}>
      <div aria-hidden className="pointer-events-none absolute right-0 top-0 h-1/2 w-1/2 -translate-y-1/4 translate-x-1/4 rounded-full bg-[color:var(--brand)] opacity-15 blur-[120px] dark:opacity-10" />
      <div className={`relative ${WRAP}`}>
        <div className="mb-12 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <Heading name="services" target="messages" label="The menu" sectionContent={sectionContent} />
          <div className="w-full space-y-5 lg:w-80">
            {services.length > 6 && (
              <label className={`flex items-center gap-3 border-b ${LINE} focus-within:border-zinc-950 dark:focus-within:border-white`}>
                <MagnifyingGlassIcon className="h-5 w-5 shrink-0" aria-hidden /><span className="sr-only">Search services</span>
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search services" className="w-full bg-transparent py-3.5 text-base outline-none placeholder:text-zinc-500" />
              </label>
            )}
            {groups.length > 1 && (
              <div className="flex flex-wrap gap-2 lg:justify-end" role="group" aria-label="Kind of service">
                {['', ...groups].map((g) => <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={`rounded-full border px-4 py-2 text-xs font-black uppercase tracking-widest transition ${group === g ? 'border-transparent bg-[color:var(--btn)] text-[color:var(--ink)]' : `${LINE} ${MUTED} hover:border-zinc-500`}`}>{g || 'All'}</button>)}
              </div>
            )}
          </div>
        </div>
        {!services.length && <p className={`border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Add services in your dashboard and they appear here.</p>}
        {services.length > 0 && !found.length && <p className={MUTED}>Nothing matches that. <button type="button" className="font-bold underline" onClick={() => { setSearch(''); setGroup(''); }}>Show everything</button></p>}
        <div className="grid grid-cols-1 gap-x-8 gap-y-9 sm:gap-y-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {found.slice(0, 12).map((s) => {
            const i = services.indexOf(s);
            return (
              <Reveal key={s.id} className="group flex flex-col">
                <EditableElement targetId={`barbershop.home.messages.service${i}.image`} label={`${s.name} Photo`} type="image" defaultValue={s.image || ''}>
                  {(v) => (
                    <button type="button" onClick={() => !editing && setPicked(s)} aria-label={`Details of ${s.name}`} className="block w-full text-left">
                      <Photo src={v || s.image} className="aspect-[4/3] w-full rounded-2xl sm:aspect-[4/5]">
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
                        <div className="absolute inset-x-5 bottom-5 text-white">
                          {s.category && <span className="mb-2 block text-xs font-bold uppercase tracking-[0.18em] text-white/85">{s.category}</span>}
                          <EditableElement targetId={`barbershop.home.messages.service${i}.name`} label={`${s.name} Name`} defaultValue={s.name}>{(n) => <h3 className="text-3xl font-black uppercase leading-none tracking-tighter">{n}</h3>}</EditableElement>
                        </div>
                      </Photo>
                    </button>
                  )}
                </EditableElement>
                <div className="mt-5 flex items-center gap-4">
                  <span className={`text-sm font-semibold ${MUTED}`}>{s.duration}</span><span aria-hidden className="h-px flex-1 bg-[color:var(--brand)] opacity-50" /><span className="font-serif text-xl italic tabular-nums">{formatMoney(s.price, currency)}</span>
                </div>
                {s.description && <p className={`mt-2 line-clamp-2 leading-relaxed ${MUTED}`}>{s.description}</p>}
                <div className="mt-auto pt-4">
                  {s.open ? <button type="button" onClick={() => setPicked(s)} aria-label={`Book ${s.name}`} className="inline-flex items-center gap-2 border-b-2 border-[color:var(--brand)] py-1.5 text-sm font-black uppercase tracking-widest transition-all hover:gap-4">Book <ArrowRightIcon className="h-4 w-4" aria-hidden /></button> : <span className={`text-sm ${MUTED}`}>Not taking bookings</span>}
                </div>
              </Reveal>
            );
          })}
        </div>
        {found.length > 12 && <Link href={page('services')} className="mt-12 inline-block font-black uppercase tracking-widest underline underline-offset-8">All {found.length} services</Link>}
      </div>
      {picked && <Drawer services={services} service={picked} onClose={() => setPicked(null)} />}
    </section>
  );
}
