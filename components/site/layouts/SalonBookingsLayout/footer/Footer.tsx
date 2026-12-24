'use client';

import React from 'react';
import Link from 'next/link';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { FooterSignup, mapsUrl, OpeningHours, placesOf, socialsOf } from '@/components/site/services/siteParts';

export default function SiteFooter() {
  const { store, look, page, url, info } = useBookingSite();
  const socials = socialsOf(store);
  const place = placesOf(store)[0];
  const head = 'mb-4 font-serif text-xl font-medium text-stone-900 dark:text-stone-50';
  const links: [string, string][] = [
    ['Treatments', page('services')], ['Packages', url('/packages')], ['Find my booking', page('trackorder')], ['Contact', page('contact')],
    ['Cancellations and refunds', page('returns')], ['Privacy', page('privacypolicy')], ['Terms', page('termsofservice')],
  ];
  return (
    <footer id="section-footer" data-editor-section="footer" data-editor-component="Footer" className="bg-stone-100 text-stone-700 dark:bg-stone-950 dark:text-stone-300">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <p className="font-serif text-4xl font-medium tracking-tight text-stone-900 dark:text-stone-50">{store.name}</p>
        {(store.tagline || store.description) && <p className="mt-3 line-clamp-3 max-w-[56ch] text-lg leading-relaxed">{store.tagline || store.description}</p>}
        <div className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <h2 className={head}>Visit</h2>
            <address className="space-y-1.5 not-italic">
              {place?.address && <a className="block hover:underline" href={mapsUrl(place.address)} target="_blank" rel="noopener noreferrer">{place.address}</a>}
              {place?.phone && <a className="block hover:underline" href={`tel:${place.phone}`}>{place.phone}</a>}
              {place?.email && <a className="block break-all hover:underline" href={`mailto:${place.email}`}>{place.email}</a>}
            </address>
            {socials.length > 0 && <p className="mt-4 flex flex-wrap gap-x-4 gap-y-2">{socials.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="underline">{s.name}</a>)}</p>}
          </div>
          {info.hours.length > 0 && <div><h2 className={head}>Hours</h2><OpeningHours info={info} /></div>}
          <nav aria-label="Footer"><h2 className={head}>Explore</h2><ul className="space-y-2">{links.map(([label, href]) => <li key={label}><Link href={href} className="hover:underline">{label}</Link></li>)}</ul></nav>
          {store.slug && (
            <div>
              <h2 className={head}>Letters from us</h2>
              <FooterSignup slug={store.slug} color={look.primary} inputClass="w-full rounded-full border border-stone-300 bg-white px-5 py-3 text-base text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-50" buttonClass="w-full rounded-full py-3 font-semibold text-white disabled:opacity-60" />
            </div>
          )}
        </div>
        <div className="mt-14 flex flex-wrap justify-between gap-3 border-t border-stone-300 pt-6 text-sm dark:border-stone-800">
          <p>&copy; {new Date().getFullYear()} {store.name}</p>
          <a href="https://salesmanpro.store" target="_blank" rel="noopener noreferrer" className="hover:underline">Powered by salesmanpro.store</a>
        </div>
      </div>
    </footer>
  );
}
