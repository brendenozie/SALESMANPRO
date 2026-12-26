'use client';

import React from 'react';
import { EnvelopeIcon, MapPinIcon, PhoneIcon } from '@heroicons/react/24/outline';
import { mapsEmbed, mapsUrl, OpeningHours, placesOf, whatsAppUrl } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { CARD, Heading, MUTED, PAGE, WRAP } from '../../../parts';

export default function VisitSection({ sectionContent }: { sectionContent?: any }) {
  const { store, info } = useBookingSite();
  const places = placesOf(store);
  const mapped = places.find((p) => p.address);
  const chat = whatsAppUrl(store.contactPhone);
  const row = 'flex items-start gap-3 underline-offset-4 hover:underline';
  const icon = 'mt-0.5 h-5 w-5 shrink-0 text-[color:var(--accent)]';
  return (
    <section id="visit" className={`scroll-mt-24 py-14 sm:py-20 lg:py-28 ${PAGE}`}>
      <div className={WRAP}>
        <Heading name="visit" label={info.openNow ? 'Open now' : 'Find us'} sectionContent={sectionContent} />
        <div className={`mt-12 grid gap-6 ${mapped ? 'lg:grid-cols-2' : ''}`}>
          {mapped && <iframe title={`Map to ${store.name || 'us'}`} src={mapsEmbed(mapped.address)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className={`h-80 w-full lg:h-full lg:min-h-[26rem] ${CARD}`} />}
          <div className={`grid gap-10 p-8 sm:grid-cols-2 ${CARD}`}>
            {info.hours.length > 0 && <div><h3 className="mb-5 text-xl font-bold">Opening hours</h3><OpeningHours info={info} className="!text-base" />{info.closedDates.length > 0 && <p className={`mt-4 text-sm ${MUTED}`}>Also closed: {info.closedDates.map((d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })).join(', ')}</p>}</div>}
            <div className="space-y-7">{places.map((p, i) => (
              <address key={i} className="space-y-3 not-italic"><h3 className="text-xl font-bold">{p.label || (i ? `Branch ${i + 1}` : 'Contact')}</h3>
                {p.address && <a className={row} href={mapsUrl(p.address)} target="_blank" rel="noopener noreferrer"><MapPinIcon className={icon} aria-hidden /><span>{p.address}<b className="block">Directions</b></span></a>}
                {p.phone && <a className={row} href={`tel:${p.phone}`}><PhoneIcon className={icon} aria-hidden />{p.phone}</a>}
                {p.email && <a className={`${row} break-all`} href={`mailto:${p.email}`}><EnvelopeIcon className={icon} aria-hidden />{p.email}</a>}
                {i === 0 && chat && <a href={chat} target="_blank" rel="noopener noreferrer" className="inline-block font-bold underline underline-offset-4">Message on WhatsApp</a>}
              </address>))}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
