'use client';

import React from 'react';
import Link from 'next/link';
import { FooterSignup, mapsUrl, placesOf, socialsOf } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { CARD, FIELD, LINE, MUTED, useTheme } from '../parts';

export default function Footer() {
  const { store, look, page, url } = useBookingSite();
  const theme = useTheme();
  const head = 'mb-5 text-lg font-bold';
  const list = (rows: [string, string][]) => <ul className={`space-y-3 ${MUTED}`}>{rows.map(([label, href]) => <li key={label}><Link href={href} className="hover:text-[color:var(--accent)] hover:underline">{label}</Link></li>)}</ul>;
  return (
    <footer id="section-footer" data-editor-section="footer" data-editor-component="Footer" style={theme.style} className={`border-t bg-neutral-100 pb-10 pt-16 text-neutral-950 dark:bg-neutral-900 dark:text-white ${LINE} ${theme.className}`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4"><p className="text-2xl font-black tracking-tight">{store.name}</p>{(store.tagline || store.description) && <p className={`mt-3 leading-relaxed ${MUTED}`}>{store.tagline || store.description}</p>}<p className="mt-6 flex flex-wrap gap-5 font-semibold">{socialsOf(store).map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{s.name}</a>)}</p></div>
          <div className="lg:col-span-3"><h2 className={head}>Where we are</h2><div className="space-y-3">{placesOf(store).map((p, i) => <address key={i} className={`space-y-1.5 p-4 not-italic ${CARD} !rounded-2xl`}>{p.label && <b className="block">{p.label}</b>}{p.address && <a className="block hover:underline" href={mapsUrl(p.address)} target="_blank" rel="noopener noreferrer">{p.address}</a>}{p.phone && <a className={`block hover:underline ${MUTED}`} href={`tel:${p.phone}`}>{p.phone}</a>}{p.email && <a className={`block break-all hover:underline ${MUTED}`} href={`mailto:${p.email}`}>{p.email}</a>}</address>)}</div></div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-6 lg:col-span-3"><div><h2 className={head}>Explore</h2>{list([['Services', page('services')], ['Packages', url('/packages')], ['About', page('about')], ['Contact', page('contact')]])}</div><div><h2 className={head}>Bookings</h2>{list([['Find my booking', page('trackorder')], ['Cancellations', page('returns')], ['Privacy', page('privacypolicy')], ['Terms', page('termsofservice')]])}</div></nav>
          {store.slug && <div className="lg:col-span-2"><h2 className={head}>News by email</h2><FooterSignup slug={store.slug} color={look.primary} inputClass={FIELD} buttonClass="w-full rounded-xl !bg-[color:var(--btn)] py-3 font-bold disabled:opacity-60" /></div>}
        </div>
        <div className={`mt-12 flex flex-wrap justify-between gap-3 border-t pt-6 text-sm ${LINE} ${MUTED}`}><p>&copy; {new Date().getFullYear()} {store.name}</p><a href="https://salesmanpro.store" target="_blank" rel="noopener noreferrer" className="hover:underline">Powered by SalesmanPro</a></div>
      </div>
    </footer>
  );
}
