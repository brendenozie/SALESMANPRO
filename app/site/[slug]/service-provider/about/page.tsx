'use client';

import React from 'react';
import Link from 'next/link';
import { useStoreContext } from '@/contexts/StoreContext';
import { useStoreUrl } from '@/components/site/services/useServiceBooking';

const DAYS: [string, string][] = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];

export default function AboutPage() {
  const { storeFormData } = useStoreContext();
  const storeUrl = useStoreUrl();
  const s = (storeFormData || {}) as any;
  const primary = s.themeSettings?.primaryColor || '#4F46E5';
  const hours = s.openingHours && typeof s.openingHours === 'object' ? s.openingHours : {};
  const open = DAYS.filter(([key, name]) => hours[key] || hours[name.toLowerCase()]);
  const places = (s.addresses?.length ? s.addresses : s.address ? [{ address: s.address }] : []) as any[];

  return (
    <main className="bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold sm:text-4xl">About {s.name}</h1>
        <p className="mt-5 max-w-prose whitespace-pre-line text-lg leading-relaxed text-gray-700 dark:text-gray-300">
          {s.aboutUs || s.description || s.tagline || `${s.name || 'This business'} takes bookings online. Pick a service and a time that suits you.`}
        </p>
        <div className="mt-10 grid gap-8 sm:grid-cols-2">
          {open.length > 0 && (
            <section>
              <h2 className="text-xl font-bold">Opening hours</h2>
              <dl className="mt-3 space-y-1.5">
                {open.map(([key, name]) => (
                  <div key={key} className="flex justify-between gap-4"><dt>{name}</dt><dd>{String(hours[key] || hours[name.toLowerCase()])}</dd></div>
                ))}
              </dl>
            </section>
          )}
          {places.length > 0 && (
            <section>
              <h2 className="text-xl font-bold">Where to find us</h2>
              <ul className="mt-3 space-y-3">
                {places.map((p, i) => (
                  <li key={i}>
                    {p.label && <div className="font-semibold">{p.label}</div>}
                    <a className="underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address || '')}`}>{p.address}</a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href={storeUrl('/service-provider/products')} className="rounded-xl px-6 py-3 font-semibold text-white" style={{ backgroundColor: primary }}>See services</Link>
          <Link href={storeUrl('/service-provider/contact')} className="rounded-xl border border-gray-300 px-6 py-3 font-semibold dark:border-gray-700">Contact us</Link>
        </div>
      </div>
    </main>
  );
}
