'use client';

import React from 'react';
import Link from 'next/link';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { FooterSignup, mapsUrl, OpeningHours, placesOf, socialsOf } from '@/components/site/services/siteParts';

export default function SiteFooter() {
  const { store, look, page, url, info } = useBookingSite();
  const socials = socialsOf(store);
  const places = placesOf(store);
  const head = 'mb-4 font-bold text-neutral-950 dark:text-white';
  const link = 'hover:underline';
  const columns: [string, [string, string][]][] = [
    ['Book', [['Services', page('services')], ['Packages', url('/packages')], ['Find my booking', page('trackorder')], ['My bookings', page('profile')]]],
    ['Help', [['Contact us', page('contact')], ['Questions', page('helpcenter')], ['Cancellations and refunds', page('returns')], ['Privacy', page('privacypolicy')], ['Terms', page('termsofservice')]]],
  ];
  return (
    <footer id="section-footer" data-editor-section="footer" data-editor-component="Footer" className="border-t border-neutral-200 bg-white text-neutral-700 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1.3fr] lg:px-8">
        <div>
          <p className="text-xl font-extrabold tracking-tight text-neutral-950 dark:text-white">{store.name}</p>
          {store.description && <p className="mt-3 line-clamp-4 max-w-[40ch] leading-relaxed">{store.description}</p>}
          <address className="mt-4 space-y-1 not-italic">
            {places.slice(0, 2).map((p, i) => (
              <React.Fragment key={i}>
                {p.address && <a className={`block ${link}`} href={mapsUrl(p.address)} target="_blank" rel="noopener noreferrer">{p.address}</a>}
                {p.phone && <a className={`block ${link}`} href={`tel:${p.phone}`}>{p.phone}</a>}
              </React.Fragment>
            ))}
          </address>
          {socials.length > 0 && <p className="mt-4 flex flex-wrap gap-x-4 gap-y-2">{socials.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">{s.name}</a>)}</p>}
        </div>
        {columns.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2 className={head}>{title}</h2>
            <ul className="space-y-2.5">{links.map(([label, href]) => <li key={label}><Link href={href} className={link}>{label}</Link></li>)}</ul>
          </nav>
        ))}
        <div className="space-y-8">
          {info.hours.length > 0 && <div><h2 className={head}>Opening hours</h2><OpeningHours info={info} /></div>}
          {store.slug && (
            <div>
              <h2 className={head}>News and offers</h2>
              <FooterSignup slug={store.slug} color={look.primary} inputClass="w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white" buttonClass="w-full rounded-xl py-3 font-bold text-white disabled:opacity-60" />
            </div>
          )}
        </div>
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 border-t border-neutral-200 px-4 py-6 text-sm dark:border-neutral-800 sm:px-6 lg:px-8">
        <p>&copy; {new Date().getFullYear()} {store.name}</p>
        <a href="https://salesmanpro.store" target="_blank" rel="noopener noreferrer" className="hover:underline">Powered by salesmanpro.store</a>
      </div>
    </footer>
  );
}
