'use client';

import React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRightIcon, Bars3Icon, XMarkIcon } from '@heroicons/react/24/outline';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';
import { useSiteNav } from '@/components/site/services/useSiteNav';
import { LINE, SOLID, useTheme } from '../parts';

/** A clear bar with the links in a pill, frosted once you scroll. */
export default function Header() {
  const { store, page, home, user, menu, setMenu, active, account, signIn, leave, info, isHome, scrolled } = useSiteNav();
  const theme = useTheme();
  const links = [
    { name: 'services', label: 'Services', href: isHome ? '#services' : page('services') },
    ...(info.team.length ? [{ name: 'team', label: 'Our people', href: `${home}#team` }] : []),
    { name: 'about', label: 'About', href: page('about') },
    { name: 'contact', label: 'Contact', href: page('contact') },
  ];
  const book = isHome ? '#book' : page('services');
  return (
    <header id="section-header" data-editor-section="header" data-editor-component="Header" style={theme.style} className={`sticky top-0 z-50 border-b text-neutral-950 transition-colors duration-300 dark:text-white ${theme.className} ${scrolled || !isHome || menu ? `bg-white/95 backdrop-blur-xl dark:bg-neutral-950/95 ${LINE}` : 'border-transparent'}`}>
      <div className="mx-auto flex h-24 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href={home} className="flex min-w-0 items-center gap-3">{store.logoUrl && <img src={store.logoUrl} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />}<span className="truncate text-xl font-black tracking-tight">{store.name || 'Bookings'}</span></Link>
        <nav aria-label="Main" className={`hidden items-center rounded-full border bg-white/80 p-1.5 dark:bg-neutral-900/80 lg:flex ${LINE}`}>{links.map((l) => <Link key={l.name} href={l.href} aria-current={active(l.name) ? 'page' : undefined} className={`rounded-full px-5 py-2 font-semibold transition hover:bg-neutral-100 dark:hover:bg-neutral-800 ${active(l.name) ? 'bg-neutral-100 dark:bg-neutral-800' : ''}`}>{l.label}</Link>)}</nav>
        <div className="flex items-center gap-1 sm:gap-3">
          <StoreHeaderSearch variant="button" productsBasePath="/bookings/products" placeholder="Search services" className="p-2.5" />
          <Link href={account.href} className="hidden px-2 py-3 font-semibold hover:underline xl:block">{account.label}</Link>
          <Link href={book} className={`hidden !py-3 sm:inline-flex ${SOLID}`}>Book now</Link>
          <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="hub-menu" aria-label={menu ? 'Close menu' : 'Open menu'} className={`rounded-xl border bg-white p-2.5 dark:bg-neutral-900 lg:hidden ${LINE}`}>{menu ? <XMarkIcon className="h-6 w-6" /> : <Bars3Icon className="h-6 w-6" />}</button>
        </div>
      </div>
      <AnimatePresence>
        {menu && (
          <motion.nav id="hub-menu" aria-label="Menu" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.25 }} className="absolute inset-x-0 top-full flex h-[calc(100dvh-6rem)] flex-col justify-between overflow-y-auto bg-white px-4 py-6 dark:bg-neutral-950 lg:hidden">
            <ul className="space-y-1">{[...links, { name: 'account', label: account.label, href: account.href }].map((l) => <li key={l.name}><Link href={l.href} onClick={() => setMenu(false)} className="flex items-center justify-between rounded-2xl p-4 text-xl font-bold hover:bg-neutral-100 dark:hover:bg-neutral-900">{l.label}<ArrowRightIcon className="h-5 w-5 opacity-50" aria-hidden /></Link></li>)}</ul>
            <div className="mt-8 space-y-4 text-center"><Link href={book} onClick={() => setMenu(false)} className={`w-full ${SOLID}`}>Book an appointment</Link>{user ? <button type="button" onClick={leave} className="underline">Sign out</button> : <Link href={signIn} className="block underline">Sign in</Link>}</div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
