'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon, ClockIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import Reveal from '@/components/site/services/Reveal';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { CARD, Heading, LINE, MUTED, PAGE, Picture, SOLID, WRAP } from '../../../parts';

/** The service finder: search first, then cards with a price, a length and a way to book. */
export default function ServicesSection({ marketplaceListings, sectionContent }: { marketplaceListings?: any[] | null; sectionContent?: any }) {
  const { services, currency, page, editing, info } = useBookingSite(marketplaceListings);
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const groups = useMemo(() => [...new Set(services.map((s) => s.category).filter(Boolean))], [services]);
  const found = services.filter((s) => (!group || s.category === group) && `${s.name} ${s.description} ${s.category}`.toLowerCase().includes(search.trim().toLowerCase()));
  if (!services.length && !editing) return null;
  return (
    <section id="services" className={`relative scroll-mt-24 overflow-hidden py-14 sm:py-20 lg:py-28 ${PAGE}`}>
      <div aria-hidden className="pointer-events-none absolute left-1/4 top-0 h-[28rem] w-[28rem] -translate-y-1/2 rounded-full bg-[color:var(--brand)] opacity-10 blur-[140px]" />
      <div className={`relative ${WRAP}`}>
        <Heading name="services" label="Services" center sectionContent={sectionContent} />
        {services.length > 3 && (
          <label className={`mx-auto mt-10 flex max-w-xl items-center gap-3 border px-5 shadow-lg shadow-neutral-950/5 ${CARD} !rounded-2xl`}><MagnifyingGlassIcon className="h-6 w-6 shrink-0" aria-hidden /><span className="sr-only">Search services</span>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="What do you need help with?" className="w-full bg-transparent py-5 text-base outline-none placeholder:text-neutral-500 [&::-webkit-search-cancel-button]:hidden" />
            {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear search" className="p-2"><XMarkIcon className="h-5 w-5" /></button>}
          </label>
        )}
        {groups.length > 1 && <div className="mt-6 flex flex-wrap justify-center gap-2" role="group" aria-label="Kind of service">{['', ...groups].map((g) => <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={`rounded-full border px-5 py-2.5 font-semibold ${group === g ? 'border-transparent bg-neutral-950 text-white dark:bg-white dark:text-neutral-950' : `bg-white dark:bg-neutral-900 ${LINE}`}`}>{g || 'All services'}</button>)}</div>}
        {!services.length && <p className={`mt-12 rounded-3xl border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Add services in your dashboard and they appear here.</p>}
        {services.length > 0 && !found.length && <div className={`mx-auto mt-12 max-w-md p-10 text-center ${CARD}`}><p className="text-lg font-bold">Nothing matches that</p><p className={`mt-1 ${MUTED}`}>Try another word, or <Link href={page('contact')} className="font-bold underline">ask us</Link>.</p></div>}
        <div className="mt-12 grid gap-7 md:grid-cols-2 lg:grid-cols-3">
          {found.slice(0, 9).map((s) => {
            const i = services.indexOf(s);
            const people = info.team.filter((p) => p.serviceIds.includes(s.id)).slice(0, 2);
            return (
              <Reveal key={s.id} className={`group flex flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-neutral-950/10 ${CARD} !rounded-[2rem]`}>
                <Link href={page(`products/${s.id}`)} aria-label={`About ${s.name}`} className="block overflow-hidden"><EditableElement targetId={`bookings.home.services.item${i}.image`} label={`${s.name} Photo`} type="image" defaultValue={s.image || ''}>{(v) => <Picture src={v || s.image} name={s.name} className="h-40 w-full text-6xl sm:h-56 sm:text-7xl transition duration-700 group-hover:scale-105" />}</EditableElement></Link>
                <div className="flex flex-1 flex-col p-5 sm:p-7">
                  {s.category && <p className="mb-2 text-sm font-bold text-[color:var(--accent)]">{s.category}</p>}
                  <EditableElement targetId={`bookings.home.services.item${i}.name`} label={`${s.name} Name`} defaultValue={s.name}>{(v) => <h3 className="text-2xl font-extrabold tracking-tight"><Link href={page(`products/${s.id}`)} className="underline-offset-4 hover:underline">{v}</Link></h3>}</EditableElement>
                  {s.description && <p className={`mt-2 line-clamp-2 leading-relaxed ${MUTED}`}>{s.description}</p>}
                  <p className={`mb-6 mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-semibold ${MUTED}`}>{s.duration && <span className="inline-flex items-center gap-1.5"><ClockIcon className="h-5 w-5" aria-hidden />{s.duration}</span>}{people.length > 0 && <span>With {people.map((p) => p.name.split(' ')[0]).join(' or ')}</span>}</p>
                  <div className={`mt-auto flex items-center justify-between gap-3 border-t pt-5 ${LINE}`}><span className="text-2xl font-black tabular-nums tracking-tight">{formatMoney(s.price, currency)}</span>{s.open ? <Link href={page('checkout', { listingId: s.id })} aria-label={`Book ${s.name}`} className={SOLID}>Book<ArrowRightIcon className="h-4 w-4" aria-hidden /></Link> : <span className={MUTED}>Not taking bookings</span>}</div>
                </div>
              </Reveal>
            );
          })}
        </div>
        {found.length > 9 && <p className="mt-12 text-center"><Link href={page('services')} className="font-bold underline underline-offset-4">See all {found.length} services</Link></p>}
      </div>
    </section>
  );
}
