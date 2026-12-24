'use client';

import React from 'react';
import Link from 'next/link';
import { Bars3Icon, XMarkIcon } from '@heroicons/react/24/outline';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';
import { useSiteNav } from '@/components/site/services/useSiteNav';

/** A light bar that floats over the page. */
export default function Header() {
  const { store, look, page, home, user, menu, setMenu, active, account, signIn, leave } = useSiteNav();
  const links = [
    { name: 'services', label: 'Services', href: page('services') },
    { name: 'how', label: 'How it works', href: `${home}#features` },
    { name: 'about', label: 'About', href: page('about') },
    { name: 'contact', label: 'Contact', href: page('contact') },
  ];

  return (
    <header id="section-header" data-editor-section="header" data-editor-component="Header" className="sticky top-0 z-50 p-3 text-slate-900 dark:text-white sm:p-4">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 rounded-2xl bg-white/95 px-4 shadow-lg shadow-slate-900/5 ring-1 ring-slate-200 backdrop-blur dark:bg-slate-900/95 dark:shadow-black/30 dark:ring-slate-700 sm:px-6">
        <Link href={home} className="flex min-w-0 items-center gap-3">
          {store.logoUrl && <img src={store.logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />}
          <span className="truncate text-lg font-extrabold tracking-tight sm:text-xl">{store.name || 'Dry Cleaning'}</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-8 font-semibold lg:flex">
          {links.map((l) => <Link key={l.name} href={l.href} aria-current={active(l.name) ? 'page' : undefined} className={`underline-offset-8 hover:underline ${active(l.name) ? 'underline' : ''}`}>{l.label}</Link>)}
        </nav>
        <div className="flex items-center gap-2">
          <StoreHeaderSearch variant="button" productsBasePath="/bookings/products" placeholder="Search services" />
          <Link href={account.href} className="hidden px-2 underline-offset-8 hover:underline xl:block">{account.label}</Link>
          <Link href={page('services')} className="hidden rounded-xl px-6 py-2.5 font-bold text-white sm:block" style={{ backgroundColor: look.primary }}>Book</Link>
          <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="dry-menu" aria-label={menu ? 'Close menu' : 'Open menu'} className="p-2.5 lg:hidden">
            {menu ? <XMarkIcon className="h-6 w-6" /> : <Bars3Icon className="h-6 w-6" />}
          </button>
        </div>
      </div>
      {menu && (
        <nav id="dry-menu" aria-label="Menu" className="absolute inset-x-3 top-full max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-3xl bg-white p-7 shadow-2xl ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700 lg:hidden">
          <ul className="space-y-4 text-2xl font-bold">
            {[...links, { name: 'account', label: account.label, href: account.href }].map((l) => <li key={l.name}><Link href={l.href} onClick={() => setMenu(false)}>{l.label}</Link></li>)}
          </ul>
          <Link href={page('services')} className="mt-8 block rounded-xl px-6 py-2.5 font-bold text-white text-center" style={{ backgroundColor: look.primary }}>Book</Link>
          <p className="mt-5 text-center">{user ? <button type="button" onClick={leave} className="underline">Sign out</button> : <Link href={signIn} className="underline">Sign in</Link>}</p>
        </nav>
      )}
    </header>
  );
}
