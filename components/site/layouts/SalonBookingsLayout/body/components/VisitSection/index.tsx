'use client';

import React from 'react';
import Link from 'next/link';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { mapsEmbed, mapsUrl, OpeningHours, placesOf } from '@/components/site/services/siteParts';
import { SALON_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

/** Hours, place and contact in one calm spread. Hours are the ones the booking engine uses. */
export default function VisitSection({ sectionContent }: { sectionContent?: any }) {
  const { store, info, page } = useBookingSite();
  const places = placesOf(store);
  const mapped = places.find((p) => p.address);
  const link = 'font-semibold underline';
  return (
    <section id="contact" className="scroll-mt-24 bg-white py-20 dark:bg-stone-900 lg:py-28">
      <div className={`mx-auto grid max-w-6xl gap-12 px-4 text-stone-900 dark:text-stone-100 sm:px-6 lg:gap-20 ${mapped ? 'lg:grid-cols-2' : ''}`}>
        <div>
          <SectionHead target="salon.home.visit" label="Visit" title={sectionText(sectionContent, 'title', undefined, '', SALON_COPY.visit.title)} description={sectionText(sectionContent, 'description', undefined, '', SALON_COPY.visit.description)} />
          <div className="mt-10 grid gap-10 sm:grid-cols-2">
            {info.hours.length > 0 && (
              <div>
                <h3 className="mb-3 font-serif text-xl font-medium">{info.openNow ? 'Open now' : 'Opening hours'}</h3>
                <OpeningHours info={info} />
                {info.closedDates.length > 0 && <p className="mt-3 text-sm text-stone-700 dark:text-stone-300">Also closed: {info.closedDates.map((d) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })).join(', ')}</p>}
              </div>
            )}
            <div className="space-y-5">
              {places.map((p, i) => (
                <address key={i} className="space-y-1 not-italic">
                  <h3 className="font-serif text-xl font-medium">{p.label || (i === 0 ? 'Contact' : `Branch ${i + 1}`)}</h3>
                  {p.address && <p>{p.address} <a className={link} href={mapsUrl(p.address)} target="_blank" rel="noopener noreferrer">Directions</a></p>}
                  {p.phone && <p><a className={link} href={`tel:${p.phone}`}>{p.phone}</a></p>}
                  {p.email && <p><a className={`${link} break-all`} href={`mailto:${p.email}`}>{p.email}</a></p>}
                </address>
              ))}
              <p><Link href={page('contact')} className={link}>Send us a message</Link></p>
              <p><Link href={page('trackorder')} className={link}>Change a booking</Link></p>
            </div>
          </div>
        </div>
        {mapped && <iframe title={`Map to ${store.name || 'us'}`} src={mapsEmbed(mapped.address)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-80 w-full rounded-[2rem] lg:h-full" />}
      </div>
    </section>
  );
}
