'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { BookDialog, Head } from '@/components/site/services/themeKit';
import { useBookingSite, type SiteService } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { BARBER } from '../../../skin';

/** The price board on the wall: every service on its own line. */
export default function ServicesSection({ marketplaceListings, sectionContent }: { marketplaceListings?: any[] | null; sectionContent?: any }) {
  const { look, services, currency, page, editing } = useBookingSite(marketplaceListings);
  const [picked, setPicked] = useState<SiteService | null>(null);
  const shown = services.slice(0, 10);
  if (!services.length && !editing) return null;
  return (
    <section id="services" className={`scroll-mt-24 py-20 lg:py-28 ${BARBER.plain}`}>
      <div className={BARBER.wrap}>
        <Head skin={BARBER} name="services" targetName="messages" sectionContent={sectionContent} />
        {!services.length && <p className={`mt-10 border border-dashed p-10 text-center ${BARBER.line} ${BARBER.text}`}>Add services in your dashboard and they appear here.</p>}
        <ul className={`mt-12 border-t-4 ${BARBER.line}`}>
          {shown.map((s, i) => (
            <li key={s.id} className={`grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 border-b py-5 sm:grid-cols-[auto_1fr_auto_auto] sm:gap-x-7 ${BARBER.line}`}>
              <EditableElement targetId={`barbershop.home.messages.service${i}.image`} label={`${s.name} Photo`} type="image" defaultValue={s.image || ''}>
                {(v) => (v || s.image ? <img src={v || s.image || ''} alt="" loading="lazy" className="h-16 w-16 object-cover grayscale sm:h-20 sm:w-20" /> : <span aria-hidden className="block h-16 w-2 sm:h-20" style={{ backgroundColor: look.primary }} />)}
              </EditableElement>
              <div className="min-w-0">
                <Link href={page(`products/${s.id}`)} className="hover:underline">
                  <EditableElement targetId={`barbershop.home.messages.service${i}.name`} label={`${s.name} Name`} defaultValue={s.name}>{(v) => <h3 className="text-xl font-black uppercase leading-tight tracking-tight text-neutral-950 dark:text-white sm:text-3xl">{v}</h3>}</EditableElement>
                </Link>
                <p className={`mt-1 line-clamp-2 ${BARBER.text}`}>{[s.duration, s.description].filter(Boolean).join('. ')}</p>
              </div>
              <p className={`col-start-2 text-xl font-black tabular-nums sm:col-start-auto sm:text-2xl ${BARBER.strong}`}>{formatMoney(s.price, currency)}</p>
              {s.open ? <button type="button" onClick={() => setPicked(s)} aria-label={`Book ${s.name}`} className="col-start-2 justify-self-start px-6 py-3 font-bold uppercase tracking-wide text-white sm:col-start-auto" style={{ backgroundColor: look.primary }}>Book</button> : <span className={`col-start-2 sm:col-start-auto ${BARBER.quiet}`}>Not available now</span>}
            </li>
          ))}
        </ul>
        {services.length > shown.length && <Link href={page('services')} className={`mt-10 inline-block ${BARBER.ghost}`}>All {services.length} services</Link>}
      </div>
      {picked && <BookDialog skin={BARBER} service={picked} allowStaff onClose={() => setPicked(null)} />}
    </section>
  );
}
