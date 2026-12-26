'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowTopRightOnSquareIcon, ArrowUpRightIcon, MapPinIcon, PhoneIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { FooterSignup, mapsUrl, OpeningHours, placesOf, socialsOf } from '@/components/site/services/siteParts';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { Accented, FIELD, LABEL, LINE, MUTED, SOLID, useTheme } from '../parts';

export default function Footer() {
  const { store, look, page, url: buildUrl, info } = useBookingSite();
  const theme = useTheme();
  const links: [string, string][] = [['Prices', page('services')], ['Bundles', buildUrl('/packages')], ['Track an order', page('trackorder')], ['About', page('about')], ['Contact', page('contact')], ['Cancellations', page('returns')]];
  return (
    <footer id="section-footer" data-editor-section="footer" data-editor-component="Footer" style={theme.style} className={`relative overflow-hidden border-t bg-white pb-10 pt-24 text-slate-900 dark:bg-[#080a0c] dark:text-white ${LINE} ${theme.className}`}>
      <p aria-hidden className="pointer-events-none absolute left-0 top-0 select-none whitespace-nowrap text-[16vw] font-black uppercase leading-none tracking-tighter opacity-[0.03]">{store.name}</p>
      <div className="relative mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className={`mb-16 flex flex-col items-start justify-between gap-10 border-b pb-16 md:flex-row md:items-end ${LINE}`}>
          <EditableElement targetId="drycleaning.footer.title" label="Footer Heading" defaultValue="Revive Your Wardrobe">{(v) => <h2 className="max-w-3xl text-5xl font-bold leading-[0.95] tracking-tighter md:text-7xl"><Accented text={v} /></h2>}</EditableElement>
          <Link href={page('services')} className={`!rounded-[2rem] !px-9 !py-5 ${SOLID}`}><EditableElement targetId="drycleaning.footer.cta" label="Footer Button" inline defaultValue={info.terms.places.includes('CUSTOMER_LOCATION') ? 'Schedule collection' : 'Start an order'}>{(v) => <span>{v}</span>}</EditableElement><ArrowUpRightIcon className="h-5 w-5" aria-hidden /></Link>
        </div>
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-4">
            <h3 className={LABEL}>Where to find us</h3>
            {placesOf(store).map((p, i) => (
              <address key={i} className={`space-y-2.5 rounded-2xl border bg-slate-50 p-5 not-italic dark:bg-white/[0.03] ${LINE}`}>
                <span className="flex items-center justify-between gap-3"><b>{p.label || (i ? `Branch ${i + 1}` : store.name)}</b>{p.address && <a className="inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4" href={mapsUrl(p.address)} target="_blank" rel="noopener noreferrer">Directions<ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden /></a>}</span>
                {p.address && <span className={`flex gap-2.5 ${MUTED}`}><MapPinIcon className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--accent)]" aria-hidden />{p.address}</span>}
                {p.phone && <a className="flex gap-2.5 hover:underline" href={`tel:${p.phone}`}><PhoneIcon className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--accent)]" aria-hidden />{p.phone}</a>}
              </address>
            ))}
            <p className="flex flex-wrap gap-5 font-semibold">{socialsOf(store).map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{s.name}</a>)}</p>
          </div>
          <nav aria-label="Footer" className="lg:col-span-2"><h3 className={LABEL}>Find your way</h3><ul className="mt-5 space-y-3 font-semibold">{links.map(([label, href]) => <li key={label}><Link href={href} className="hover:underline">{label}</Link></li>)}</ul></nav>
          {info.hours.length > 0 && <div className="lg:col-span-3"><h3 className={LABEL}>Counter hours</h3><OpeningHours info={info} className="mt-5" /></div>}
          {store.slug && <div className="lg:col-span-3"><h3 className={LABEL}>News by email</h3><div className="mt-5"><FooterSignup slug={store.slug} color={look.primary} inputClass={FIELD} buttonClass="w-full rounded-xl !bg-[color:var(--btn)] py-3.5 font-bold disabled:opacity-60" /></div></div>}
        </div>
        <div className={`mt-16 flex flex-wrap justify-between gap-x-8 gap-y-3 border-t pt-8 text-sm ${LINE} ${MUTED}`}><p>&copy; {new Date().getFullYear()} {store.name}</p><p className="flex gap-6"><Link href={page('privacypolicy')} className="hover:underline">Privacy</Link><Link href={page('termsofservice')} className="hover:underline">Terms</Link><a href="https://salesmanpro.store" target="_blank" rel="noopener noreferrer" className="hover:underline">Powered by SalesmanPro</a></p></div>
      </div>
    </footer>
  );
}
