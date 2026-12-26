'use client';

import React from 'react';
import { MapPinIcon, PhoneIcon } from '@heroicons/react/24/solid';
import { mapsEmbed, mapsUrl, OpeningHours, placesOf, whatsAppUrl } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { H3, Heading, LINE, MUTED, WRAP } from '../../../parts';

/** Where the shop is, and when somebody is behind the chair. */
export default function VisitSection({ sectionContent }: { sectionContent?: any }) {
  const { store, info } = useBookingSite();
  const places = placesOf(store);
  const mapped = places.find((p) => p.address);
  const chat = whatsAppUrl(store.contactPhone);
  const pill = `inline-flex items-center gap-2 rounded-full border px-5 py-3 font-bold transition hover:border-zinc-950 dark:hover:border-white ${LINE}`;
  return (
    <section id="visit" className="scroll-mt-20 bg-zinc-50 py-14 sm:py-14 text-zinc-900 dark:bg-[#0a0a0a] dark:text-white lg:py-28">
      <div className={WRAP}>
        <Heading name="visit" label={info.openNow ? 'Open now' : 'Walk in or book'} sectionContent={sectionContent} />
        <div className={`mt-14 grid overflow-hidden rounded-[2rem] border bg-white dark:bg-[#050505] ${LINE} ${mapped ? 'lg:grid-cols-[2fr_3fr]' : ''}`}>
          <div className="space-y-10 p-8 lg:p-12">
            {info.hours.length > 0 && (
              <div>
                <h3 className={`mb-5 ${H3}`}>Hours</h3><OpeningHours info={info} className="!text-base" />
                {info.closedDates.length > 0 && <p className={`mt-3 text-sm ${MUTED}`}>Also closed: {info.closedDates.map((d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })).join(', ')}</p>}
              </div>
            )}
            {places.map((p, i) => (
              <address key={i} className="space-y-4 not-italic">
                <h3 className={H3}>{p.label || (i ? `Branch ${i + 1}` : 'The shop')}</h3>
                {p.address && <p className={MUTED}>{p.address}</p>}
                <p className="flex flex-wrap gap-3">
                  {p.address && <a className={pill} href={mapsUrl(p.address)} target="_blank" rel="noopener noreferrer"><MapPinIcon className="h-4 w-4" aria-hidden /> Directions</a>}
                  {p.phone && <a className={pill} href={`tel:${p.phone}`}><PhoneIcon className="h-4 w-4" aria-hidden /> {p.phone}</a>}
                  {i === 0 && chat && <a className={pill} href={chat} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                </p>
              </address>
            ))}
          </div>
          {mapped && <iframe title={`Map to ${store.name || 'the shop'}`} src={mapsEmbed(mapped.address)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-80 w-full grayscale dark:invert-[0.9] lg:h-full lg:min-h-[32rem]" />}
        </div>
      </div>
    </section>
  );
}
