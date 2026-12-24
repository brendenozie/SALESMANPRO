'use client';

import React from 'react';
import Link from 'next/link';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { FooterSignup, mapsUrl, OpeningHours, placesOf, socialsOf } from '@/components/site/services/siteParts';

export default function SiteFooter() {
  const { store, look, page, url: buildUrl, info } = useBookingSite();
  const socials = socialsOf(store);
  const places = placesOf(store);
  const head = 'mb-4 text-lg font-bold text-slate-900 dark:text-white';
  const links: [string, string][] = [
    ['Services', page('services')], ['Bundles', buildUrl('/packages')], ['Find my booking', page('trackorder')], ['About', page('about')], ['Contact', page('contact')],
    ['Cancellations and refunds', page('returns')], ['Privacy', page('privacypolicy')], ['Terms', page('termsofservice')],
  ];
  return (
    <footer id="section-footer" data-editor-section="footer" data-editor-component="Footer" className="bg-slate-50 p-3 text-slate-700 dark:bg-slate-950 dark:text-slate-300 sm:p-4">
      <div className="mx-auto max-w-7xl rounded-[2rem] bg-white px-6 py-14 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800 sm:px-10">
        <p className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">{store.name}</p>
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
              <FooterSignup slug={store.slug} color={look.primary} inputClass="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white" buttonClass="w-full rounded-2xl py-3 font-bold text-white disabled:opacity-60" />
            </div>
          )}
        </div>
        <div className="mt-14 flex flex-wrap justify-between gap-3 border-t pt-6 text-sm border-slate-200 dark:border-slate-700">
          <p>&copy; {new Date().getFullYear()} {store.name}</p>
          <a href="https://salesmanpro.store" target="_blank" rel="noopener noreferrer" className="hover:underline">Powered by salesmanpro.store</a>
        </div>
      </div>
    </footer>
  );
}
