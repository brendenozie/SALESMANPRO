'use client';

import React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Bars3BottomRightIcon, MagnifyingGlassCircleIcon, UserIcon, XMarkIcon } from '@heroicons/react/24/outline';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { useSiteNav } from '@/components/site/services/useSiteNav';
import { SOLID, useTheme } from '../parts';

/** Airy and clear over the photo, frosted once you scroll. Tracking an order is always one click away. */
export default function Header() {
  const { store, page, home, user, menu, setMenu, active, account, signIn, leave, isHome, scrolled } = useSiteNav();
  const theme = useTheme();
  const links = [
    { name: 'services', label: 'Prices', href: isHome ? '#services' : page('services') },
    { name: 'how', label: 'How it works', href: `${home}#features` },
    { name: 'about', label: 'About', href: page('about') },
    { name: 'contact', label: 'Contact', href: page('contact') },
  ];
  const order = isHome ? '#order' : page('services');
  return (
    <header id="section-header" data-editor-section="header" data-editor-component="Header" style={theme.style} className={`sticky top-0 z-50 border-b text-slate-900 transition-colors duration-300 dark:text-white ${theme.className} ${scrolled || !isHome || menu ? 'border-slate-200 bg-white/95 backdrop-blur-xl dark:border-slate-800 dark:bg-[#080a0c]/95' : 'border-transparent'}`}>
      <div className="mx-auto flex h-24 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <Link href={home} className="flex min-w-0 items-center gap-3 leading-none">
          {store.logoUrl && <img src={store.logoUrl} alt="" className="h-14 w-14 shrink-0 object-contain" />}
          <span className="min-w-0"><span className="block truncate text-xl font-black uppercase tracking-tighter sm:text-2xl">{store.name || 'Dry Cleaning'}</span>
            <EditableElement targetId="drycleaning.header.tagline" label="Line Under the Name" defaultValue="Dry cleaning">{(v) => (v ? <span className="mt-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[color:var(--accent)]"><span aria-hidden className="h-px w-4 bg-[color:var(--brand)]" />{v}</span> : null)}</EditableElement>
          </span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-9 font-semibold lg:flex">
          {links.map((l) => <Link key={l.name} href={l.href} aria-current={active(l.name) ? 'page' : undefined} className="group relative py-2">{l.label}<span aria-hidden className={`absolute bottom-0 left-1/2 h-0.5 -translate-x-1/2 rounded-full bg-[color:var(--brand)] transition-all group-hover:w-full ${active(l.name) ? 'w-full' : 'w-0'}`} /></Link>)}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <StoreHeaderSearch variant="button" productsBasePath="/bookings/products" placeholder="Search garments" className="p-2.5" />
          <Link href={isHome ? '#track' : page('trackorder')} className="hidden items-center gap-2 rounded-xl px-3 py-3 font-semibold hover:underline xl:flex"><MagnifyingGlassCircleIcon className="h-6 w-6" aria-hidden />Track order</Link>
          {user && <Link href={account.href} aria-label={account.label} title={account.label} className="hidden h-11 w-11 items-center justify-center rounded-full border border-slate-300 dark:border-slate-600 sm:flex"><UserIcon className="h-5 w-5" aria-hidden /></Link>}
          <Link href={order} className={`hidden !py-3 sm:inline-flex ${SOLID}`}>Order</Link>
          <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="dry-menu" aria-label={menu ? 'Close menu' : 'Open menu'} className="rounded-xl border border-slate-300 bg-white/70 p-2.5 dark:border-slate-600 dark:bg-slate-900/70 lg:hidden">{menu ? <XMarkIcon className="h-6 w-6" /> : <Bars3BottomRightIcon className="h-6 w-6" />}</button>
        </div>
      </div>
      <AnimatePresence>
        {menu && (
          <motion.nav id="dry-menu" aria-label="Menu" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.25 }} className="absolute inset-x-0 top-full flex h-[calc(100dvh-6rem)] flex-col justify-between overflow-y-auto bg-white px-6 py-10 dark:bg-[#080a0c] lg:hidden">
            <ul className="space-y-5">{[...links, { name: 'track', label: 'Track an order', href: page('trackorder') }, ...(user ? [{ name: 'account', label: account.label, href: account.href }] : [])].map((l, i) => <li key={l.name}><Link href={l.href} onClick={() => setMenu(false)} className="flex items-baseline gap-5"><span aria-hidden className="text-lg font-black text-[color:var(--accent)] opacity-60">0{i + 1}</span><span className="text-3xl font-bold tracking-tight">{l.label}</span></Link></li>)}</ul>
            <div className="mt-10 space-y-5 text-center"><Link href={order} onClick={() => setMenu(false)} className={`w-full ${SOLID}`}>Start an order</Link>{user ? <button type="button" onClick={leave} className="underline">Sign out</button> : <Link href={signIn} className="block underline">Sign in</Link>}</div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
