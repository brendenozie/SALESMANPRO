'use client';

import React from 'react';
import Link from 'next/link';
import { mapsUrl, OpeningHours, placesOf } from '@/components/site/services/siteParts';
import StaffPhoto from '@/components/site/services/StaffPhoto';
import { useBookingSite } from '@/components/site/services/useBookingSite';

export default function AboutPage() {
  const { store: s, look, info, page } = useBookingSite();
  const places = placesOf(s).filter((p) => p.address);

  return (
    <main className={`text-gray-900 dark:text-gray-100 ${look.page}`}>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <h1 className={`text-3xl sm:text-4xl ${look.heading}`}>About {s.name}</h1>
        <p className="mt-5 max-w-prose whitespace-pre-line text-lg leading-relaxed text-gray-700 dark:text-gray-300">
          {s.aboutUs || s.description || s.tagline || `${s.name || 'This business'} takes bookings online. Pick a service and a time that suits you.`}
        </p>
        {info.team.length > 0 && (
          <section className="mt-12">
            <h2 className={`text-2xl ${look.heading}`}>The team</h2>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2">
              {info.team.map((p) => (
                <li key={p.id} className={`flex gap-4 p-4 ${look.card}`}>
                  <StaffPhoto name={p.name} image={p.image} color={look.primary} className="h-14 w-14" />
                  <div className="min-w-0">
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-sm text-gray-600 dark:text-gray-400">{p.jobTitle}</p>
                    {p.bio && <p className="mt-1.5 text-sm leading-relaxed text-gray-700 dark:text-gray-300">{p.bio}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="mt-12 grid gap-8 sm:grid-cols-2">
          {info.hours.length > 0 && (
            <section>
              <h2 className={`mb-4 text-2xl ${look.heading}`}>Opening hours</h2>
              <OpeningHours info={info} />
            </section>
          )}
          {places.length > 0 && (
            <section>
              <h2 className={`mb-4 text-2xl ${look.heading}`}>Where to find us</h2>
              <ul className="space-y-3">
                {places.map((p, i) => (
                  <li key={i}>
                    {p.label && <div className="font-semibold">{p.label}</div>}
                    <a className="underline" target="_blank" rel="noopener noreferrer" href={mapsUrl(p.address)}>{p.address}</a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href={page(look.base === '/bookings' ? 'services' : 'products')} className={`px-6 py-3 font-semibold text-white ${look.button}`} style={{ backgroundColor: look.primary }}>See services</Link>
          <Link href={page('contact')} className={`border border-gray-300 px-6 py-3 font-semibold dark:border-gray-700 ${look.button}`}>Contact us</Link>
        </div>
      </div>
    </main>
  );
}
