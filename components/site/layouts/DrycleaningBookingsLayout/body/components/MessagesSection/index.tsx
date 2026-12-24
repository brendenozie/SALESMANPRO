'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ClockIcon } from '@heroicons/react/24/outline';
import { BookDialog, Head } from '@/components/site/services/themeKit';
import { useBookingSite, type SiteService } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { DRY } from '../../../skin';

/** A length of a day or more is when the clothes are ready, not how long the visit takes. */
export const turnaround = (duration: string) => (/\b(day|week)s?\b/i.test(duration) ? `Ready in ${duration}` : duration);

export default function ServicesSection({ marketplaceListings, sectionContent }: { marketplaceListings?: any[] | null; sectionContent?: any }) {
  const { look, services, currency, page, editing } = useBookingSite(marketplaceListings);
  const [picked, setPicked] = useState<SiteService | null>(null);
  const [category, setCategory] = useState('');
  const categories = useMemo(() => [...new Set(services.map((s) => s.category).filter(Boolean))], [services]);
  const shown = services.filter((s) => !category || s.category === category).slice(0, 9);
  if (!services.length && !editing) return null;
  return (
    <section id="services" className={`scroll-mt-24 py-20 lg:py-28 ${DRY.plain}`}>
      <div className={DRY.wrap}>
        <Head skin={DRY} name="services" sectionContent={sectionContent} />
        {!services.length && <p className={`mt-10 rounded-3xl border border-dashed p-10 text-center ${DRY.line} ${DRY.text}`}>Add services in your dashboard and they appear here.</p>}
        {categories.length > 1 && (
          <div role="group" aria-label="Filter services" className="mt-8 flex flex-wrap gap-2">
            {['', ...categories].map((c) => <button key={c} type="button" aria-pressed={c === category} onClick={() => setCategory(c)} className={`rounded-full px-5 py-2.5 font-semibold ${c === category ? 'text-white' : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'}`} style={c === category ? { backgroundColor: look.primary } : undefined}>{c || 'Everything'}</button>)}
          </div>
        )}
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s) => (
            <article key={s.id} className={`flex flex-col overflow-hidden ${DRY.card}`}>
              {s.image && <img src={s.image} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />}
              <div className="flex flex-1 flex-col p-6">
                <h3 className={DRY.h3}><Link href={page(`products/${s.id}`)} className="hover:underline">{s.name}</Link></h3>
                {s.description && <p className={`mt-2 line-clamp-3 leading-relaxed ${DRY.text}`}>{s.description}</p>}
                {s.duration && <p className={`mt-3 flex items-center gap-2 ${DRY.text}`}><ClockIcon className="h-5 w-5" style={{ color: look.primary }} aria-hidden /> {turnaround(s.duration)}</p>}
                <div className="mt-auto flex items-center justify-between gap-4 pt-6">
                  <p className={`text-2xl font-extrabold tabular-nums ${DRY.strong}`}>{formatMoney(s.price, currency)}</p>
                  {s.open ? <button type="button" onClick={() => setPicked(s)} aria-label={`Book ${s.name}`} className="rounded-2xl px-6 py-3 font-bold text-white" style={{ backgroundColor: look.primary }}>Book</button> : <span className={DRY.quiet}>Not available now</span>}
                </div>
              </div>
            </article>
          ))}
        </div>
        {services.length > shown.length && !category && <p className="mt-10"><Link href={page('services')} className={`inline-block ${DRY.ghost}`}>All {services.length} services</Link></p>}
      </div>
      {picked && <BookDialog skin={DRY} service={picked} allowStaff={false} onClose={() => setPicked(null)} />}
    </section>
  );
}
