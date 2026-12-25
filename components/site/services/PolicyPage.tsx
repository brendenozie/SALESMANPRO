'use client';

import React from 'react';
import Link from 'next/link';
import { useStoreContext } from '@/contexts/StoreContext';
import { useServiceLook } from './look';
import { useStoreUrl } from './useServiceBooking';

type Kind = 'privacy' | 'terms' | 'cancellation' | 'travel' | 'help';

const PAGES: Record<Kind, { title: string; match: RegExp }> = {
  privacy: { title: 'Privacy policy', match: /privacy|data/i },
  terms: { title: 'Terms of service', match: /term|condition/i },
  cancellation: { title: 'Cancellations and refunds', match: /cancel|refund|return|reschedul/i },
  travel: { title: 'Visits and travel', match: /shipping|delivery|travel|visit/i },
  help: { title: 'Help', match: /^$/ },
};

/** Shows what the business itself has written. Nothing is made up when it has not written anything. */
export default function PolicyPage({ kind, base: folder }: { kind: Kind; base?: '/bookings' | '/service-provider' | '/restaurent' | '/healthcare' | '/media' | '/travel' | '/automotive' | '/fitness' | '/logistics' }) {
  const look = useServiceLook();
  const base = folder || look.base;
  const isRestaurant = base === '/restaurent';
  const isClinic = base === '/healthcare';
  const isMedia = base === '/media';
  const isTravel = base === '/travel';
  const isDealership = base === '/automotive';
  const isGym = base === '/fitness';
  const isLogistics = base === '/logistics';
  const { storeFormData } = useStoreContext();
  const storeUrl = useStoreUrl();
  const store = (storeFormData || {}) as any;
  const page = PAGES[kind];
  const policies = ((store.policies || []) as any[]).filter((p) => p?.content && page.match.test(`${p.type || ''} ${p.title || ''}`));
  const faqs = kind === 'help' ? ((store.faqs || []) as any[]) : [];
  const link = 'font-semibold underline';

  return (
    <main className={`mx-auto min-h-[50vh] max-w-3xl px-4 ${isRestaurant || isClinic || isMedia || isTravel || isDealership || isGym ? 'pb-20 pt-36' : 'py-12'} text-gray-900 dark:text-gray-100 sm:px-6`}>
      <h1 className={`text-3xl ${look.heading}`}>{isLogistics && kind === 'travel' ? 'Delivery terms' : isMedia && kind === 'travel' ? 'Delivery' : isTravel && kind === 'travel' ? 'Before you travel' : isDealership && kind === 'travel' ? 'Vehicle delivery' : isGym && kind === 'travel' ? 'Delivery' : isGym && kind === 'terms' ? 'Membership terms' : page.title}</h1>
      {policies.map((p, i) => (
        <section key={p.id || i} className="mt-6">
          {p.title && <h2 className="text-xl font-bold">{p.title}</h2>}
          <p className="mt-2 whitespace-pre-line leading-relaxed text-gray-700 dark:text-gray-300">{p.content}</p>
        </section>
      ))}
      {faqs.length > 0 && (
        <div className="mt-6 divide-y divide-gray-200 dark:divide-gray-800">
          {faqs.map((f, i) => (
            <details key={f.id || i} className="py-3">
              <summary className="cursor-pointer font-medium">{f.question}</summary>
              <p className="mt-2 text-gray-700 dark:text-gray-300">{f.answer}</p>
            </details>
          ))}
        </div>
      )}
      {kind !== 'help' && policies.length === 0 && (
        <p className="mt-6 text-gray-700 dark:text-gray-300">
          {store.name || 'This business'} has not published this yet. <Link href={storeUrl(`${base}/contact`)} className={link}>Ask them</Link> if you have a question.
        </p>
      )}
      {(kind === 'help' || kind === 'cancellation') && (
        <ul className="mt-8 space-y-3">
          <li><Link href={storeUrl(`${base}/${isMedia ? 'dashboard' : isClinic ? 'profile' : 'trackorder'}`)} className={link}>{isLogistics ? 'Track a shipment' : isMedia ? 'Your library and payments' : isRestaurant ? 'Follow your order' : isClinic ? 'See, move or cancel an appointment' : isTravel ? 'See, pay for or cancel a booking' : isDealership ? 'Follow your test drives, reservations and requests' : 'View, move or cancel a booking'}</Link></li>
          <li><Link href={storeUrl(`${base}/contact`)} className={link}>Contact {store.name || 'the business'}</Link></li>
          {kind === 'help' && <li><Link href={storeUrl(`${base}/returns`)} className={link}>Cancellations and refunds</Link></li>}
        </ul>
      )}
    </main>
  );
}
