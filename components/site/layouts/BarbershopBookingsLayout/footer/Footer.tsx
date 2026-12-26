'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRightIcon, EnvelopeIcon, MapPinIcon, PhoneIcon } from '@heroicons/react/24/solid';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { FooterSignup, mapsUrl, OpeningHours, placesOf, socialsOf } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { LABEL, LINE, MUTED, useTheme, WRAP } from '../parts';

export default function Footer() {
  const { store, look, page, url: buildUrl, info } = useBookingSite();
  const theme = useTheme();
  const places = placesOf(store);
  const [branch, setBranch] = useState(0);
  const at = places[branch] || places[0];
  const links: [string, string][] = [['Services', page('services')], ['Packages', buildUrl('/packages')], ['Find my booking', page('trackorder')], ['The shop', page('about')], ['Contact', page('contact')], ['Cancellations', page('returns')]];
  const row = 'flex items-start gap-3 hover:underline';
  const icon = 'mt-0.5 h-5 w-5 shrink-0 text-[color:var(--accent)]';
  return (
    <footer id="section-footer" data-editor-section="footer" data-editor-component="Footer" style={theme.style} className={`relative overflow-hidden border-t bg-white pb-10 pt-24 text-zinc-900 dark:bg-[#050505] dark:text-white ${LINE} ${theme.className}`}>
      <p aria-hidden className="pointer-events-none absolute left-0 top-0 select-none whitespace-nowrap text-[18vw] font-black uppercase leading-none text-zinc-900/[0.04] dark:text-white/[0.04]">{store.name}</p>
      <div className={`relative ${WRAP}`}>
        <div className={`mb-16 flex flex-col items-start justify-between gap-10 border-b pb-16 md:flex-row md:items-end ${LINE}`}>
          <EditableElement targetId="barbershop.footer.title" label="Footer Heading" defaultValue="Ready for the Next Cut?">
            {(v) => { const w = String(v || '').split(' '); const tail = w.splice(-2).join(' '); return <h2 className="text-5xl font-bold uppercase leading-[0.9] tracking-tighter md:text-7xl">{w.join(' ')} <span className="block font-serif font-light normal-case italic text-[color:var(--accent-lg)]">{tail}</span></h2>; }}
          </EditableElement>
          <Link href={page('services')} className="group flex items-center gap-4 rounded-full bg-zinc-950 px-10 py-6 text-sm font-black uppercase tracking-widest text-white transition hover:opacity-90 dark:bg-white dark:text-black">
            <EditableElement targetId="barbershop.footer.cta" label="Footer Button" inline defaultValue="Book the chair">{(v) => <span>{v}</span>}</EditableElement><ArrowUpRightIcon className="h-5 w-5" aria-hidden />
          </Link>
        </div>
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h3 className="text-2xl font-black uppercase tracking-tighter">{store.name}</h3>
            {places.length > 1 && <div className="mt-5 flex flex-wrap gap-2">{places.map((p, i) => <button key={i} type="button" aria-pressed={branch === i} onClick={() => setBranch(i)} className={`rounded-full px-4 py-2 text-sm font-bold ${branch === i ? 'bg-zinc-950 text-white dark:bg-white dark:text-black' : 'bg-zinc-100 dark:bg-white/10'}`}>{p.label || `Branch ${i + 1}`}</button>)}</div>}
            {at && (
              <address className={`mt-5 space-y-3 rounded-2xl border bg-zinc-50 p-5 not-italic dark:bg-white/[0.04] ${LINE}`}>
                {at.address && <a className={row} href={mapsUrl(at.address)} target="_blank" rel="noopener noreferrer"><MapPinIcon className={icon} aria-hidden />{at.address}</a>}
                {at.phone && <a className={row} href={`tel:${at.phone}`}><PhoneIcon className={icon} aria-hidden />{at.phone}</a>}
                {at.email && <a className={`${row} break-all`} href={`mailto:${at.email}`}><EnvelopeIcon className={icon} aria-hidden />{at.email}</a>}
              </address>
            )}
            <p className="mt-5 flex flex-wrap gap-5 font-semibold">{socialsOf(store).map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{s.name}</a>)}</p>
          </div>
          <nav aria-label="Footer" className="lg:col-span-2"><h3 className={LABEL}>Find your way</h3><ul className="mt-5 space-y-3 font-semibold">{links.map(([label, href]) => <li key={label}><Link href={href} className="hover:underline">{label}</Link></li>)}</ul></nav>
          {info.hours.length > 0 && <div className="lg:col-span-3"><h3 className={LABEL}>Hours</h3><OpeningHours info={info} className="mt-5" /></div>}
          {store.slug && <div className="lg:col-span-3"><h3 className={LABEL}>News by email</h3><div className="mt-5"><FooterSignup slug={store.slug} color={look.primary} inputClass="w-full border-b border-zinc-400 bg-transparent py-3 text-base outline-none placeholder:text-zinc-500 dark:border-white/30" buttonClass="w-full !bg-[color:var(--btn)] py-3.5 text-sm font-black uppercase tracking-widest text-[color:var(--ink)] disabled:opacity-60" /></div></div>}
        </div>
        <div className={`mt-16 flex flex-wrap justify-between gap-x-8 gap-y-3 border-t pt-8 text-sm ${LINE} ${MUTED}`}>
          <p>&copy; {new Date().getFullYear()} {store.name}</p>
          <p className="flex gap-6"><Link href={page('privacypolicy')} className="hover:underline">Privacy</Link><Link href={page('termsofservice')} className="hover:underline">Terms</Link><a href="https://salesmanpro.store" target="_blank" rel="noopener noreferrer" className="hover:underline">Powered by SalesmanPro</a></p>
        </div>
      </div>
    </footer>
  );
}
