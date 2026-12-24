'use client';

import React from 'react';
import Link from 'next/link';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { FooterSignup, mapsUrl, OpeningHours, placesOf, socialsOf } from '@/components/site/services/siteParts';

export default function SiteFooter() {
  const { store, look, page, url: buildUrl, info } = useBookingSite();
  const socials = socialsOf(store);
  const places = placesOf(store);
  const head = 'mb-4 text-lg font-black uppercase tracking-tight text-neutral-950 dark:text-white';
  const links: [string, string][] = [
    ['Services', page('services')], ['Packages', buildUrl('/packages')], ['Find my booking', page('trackorder')], ['About', page('about')], ['Contact', page('contact')],
    ['Cancellations and refunds', page('returns')], ['Privacy', page('privacypolicy')], ['Terms', page('termsofservice')],
  ];
  return (
    <footer id="section-footer" data-editor-section="footer" data-editor-component="Footer" className="border-t-4 border-neutral-900 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-[#0a0a0a] dark:text-neutral-300">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <p className="break-words text-5xl font-black uppercase leading-[0.9] tracking-tight text-neutral-950 dark:text-white sm:text-7xl lg:text-8xl">{store.name}</p>
        {(store.tagline || store.description) && <p className="mt-4 line-clamp-3 max-w-[56ch] text-lg leading-relaxed">{store.tagline || store.description}</p>}
        <div className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <h2 className={head}>Visit</h2>
            {places.map((p, i) => (
              <address key={i} className="mb-4 space-y-1.5 not-italic">
                {places.length > 1 && p.label && <span className="block font-bold">{p.label}</span>}
                {p.address && <a className="block hover:underline" href={mapsUrl(p.address)} target="_blank" rel="noopener noreferrer">{p.address}</a>}
                {p.phone && <a className="block hover:underline" href={`tel:${p.phone}`}>{p.phone}</a>}
                {p.email && <a className="block break-all hover:underline" href={`mailto:${p.email}`}>{p.email}</a>}
              </address>
            ))}
            {socials.length > 0 && <p className="flex flex-wrap gap-x-4 gap-y-2">{socials.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="underline">{s.name}</a>)}</p>}
          </div>
          {info.hours.length > 0 && <div><h2 className={head}>Hours</h2><OpeningHours info={info} /></div>}
          <nav aria-label="Footer"><h2 className={head}>Find your way</h2><ul className="space-y-2">{links.map(([label, href]) => <li key={label}><Link href={href} className="hover:underline">{label}</Link></li>)}</ul></nav>
          {store.slug && (
            <div>
              <h2 className={head}>News by email</h2>
              <FooterSignup slug={store.slug} color={look.primary} inputClass="w-full border-2 border-neutral-900 bg-white px-4 py-3 text-base text-neutral-950 dark:border-neutral-600 dark:bg-neutral-900 dark:text-white" buttonClass="w-full py-3 font-bold uppercase tracking-wide text-white disabled:opacity-60" />
            </div>
          )}
        </div>
        <div className="mt-14 flex flex-wrap justify-between gap-3 border-t pt-6 text-sm border-neutral-300 dark:border-neutral-800">
          <p>&copy; {new Date().getFullYear()} {store.name}</p>
          <a href="https://salesmanpro.store" target="_blank" rel="noopener noreferrer" className="hover:underline">Powered by salesmanpro.store</a>
        </div>
      </div>
    </footer>
  );
}
