'use client';

import React from 'react';
import Link from 'next/link';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { mapsEmbed, mapsUrl, OpeningHours, placesOf, whatsAppUrl } from '@/components/site/services/siteParts';
import { HUB_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

/** Hours, place and contact. Hours are the ones the booking engine uses. */
export default function VisitSection({ sectionContent }: { sectionContent?: any }) {
  const { store, info, look, page } = useBookingSite();
  const places = placesOf(store);
  const mapped = places.find((p) => p.address);
  const chat = whatsAppUrl(store.contactPhone);
  const link = 'font-semibold underline';
  return (
    <section id="contact" className="scroll-mt-24 bg-neutral-50 py-16 dark:bg-neutral-950 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHead target="bookings.home.visit" label="Visit" title={sectionText(sectionContent, 'title', undefined, '', HUB_COPY.visit.title)} description={sectionText(sectionContent, 'description', undefined, '', HUB_COPY.visit.description)} />
        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
            <h3 className="mb-4 flex items-center justify-between text-lg font-bold">Opening hours <span className="text-sm font-semibold">{info.hours.length ? (info.openNow ? 'Open now' : 'Closed now') : ''}</span></h3>
            <OpeningHours info={info} />
            {info.closedDates.length > 0 && <p className="mt-4 text-sm text-neutral-700 dark:text-neutral-300">Also closed: {info.closedDates.map((d) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })).join(', ')}</p>}
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
            <h3 className="mb-4 text-lg font-bold">Get in touch</h3>
            <ul className="space-y-4">
              {places.map((p, i) => (
                <li key={i} className="space-y-1">
                  {p.label && <p className="font-semibold">{p.label}</p>}
                  {p.address && <p>{p.address} <a className={link} href={mapsUrl(p.address)} target="_blank" rel="noopener noreferrer">Directions</a></p>}
                  {p.phone && <p><a className={link} href={`tel:${p.phone}`}>{p.phone}</a></p>}
                  {p.email && <p><a className={`${link} break-all`} href={`mailto:${p.email}`}>{p.email}</a></p>}
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href={page('contact')} className="rounded-xl px-5 py-3 text-sm font-bold text-white" style={{ backgroundColor: look.primary }}>Send a message</Link>
              {chat && <a href={chat} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-neutral-300 px-5 py-3 text-sm font-bold dark:border-neutral-700">WhatsApp</a>}
            </div>
          </div>
          {mapped ? (
            <iframe title={`Map to ${store.name || 'us'}`} src={mapsEmbed(mapped.address)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-72 w-full rounded-2xl border border-neutral-200 dark:border-neutral-800 lg:h-full" />
          ) : (
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-neutral-900 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
              <h3 className="mb-2 text-lg font-bold">Already booked?</h3>
              <p className="text-neutral-700 dark:text-neutral-300">See your booking, move it or cancel it with your reference and phone number.</p>
              <Link href={page('trackorder')} className="mt-4 inline-block font-bold underline">Find my booking</Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
