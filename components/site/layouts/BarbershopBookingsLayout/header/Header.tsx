'use client';

import React from 'react';
import Link from 'next/link';
import { Bars3Icon, XMarkIcon } from '@heroicons/react/24/outline';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';
import { useSiteNav } from '@/components/site/services/useSiteNav';

/** A shop sign: solid, square, with the shop colour under it. */
export default function Header() {
  const { store, look, page, home, user, menu, setMenu, active, account, signIn, leave, info } = useSiteNav();
  const links = [
    { name: 'services', label: 'Services', href: page('services') },
    ...(info.team.length ? [{ name: 'team', label: 'Barbers', href: `${home}#team` }] : []),
    { name: 'about', label: 'The shop', href: page('about') },
    { name: 'contact', label: 'Contact', href: page('contact') },
  ];

  return (
    <header id="section-header" data-editor-section="header" data-editor-component="Header" className="sticky top-0 z-50 border-b-4 bg-white text-neutral-950 dark:bg-[#0a0a0a] dark:text-white" style={{ borderColor: look.primary }}>
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href={home} className="flex min-w-0 items-center gap-3">
          {store.logoUrl && <img src={store.logoUrl} alt="" className="h-12 w-12 shrink-0 object-cover" />}
          <span className="truncate text-xl font-black uppercase tracking-tight sm:text-2xl">{store.name || 'Barbershop'}</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-8 font-bold uppercase lg:flex">
          {links.map((l) => <Link key={l.name} href={l.href} aria-current={active(l.name) ? 'page' : undefined} className={`underline-offset-8 hover:underline ${active(l.name) ? 'underline' : ''}`}>{l.label}</Link>)}
        </nav>
        <div className="flex items-center gap-2">
          <StoreHeaderSearch variant="button" productsBasePath="/bookings/products" placeholder="Search services" />
          <Link href={account.href} className="hidden px-2 underline-offset-8 hover:underline xl:block">{account.label}</Link>
          <Link href={page('services')} className="hidden px-7 py-3 font-bold uppercase tracking-wide text-white sm:block" style={{ backgroundColor: look.primary }}>Book</Link>
          <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="barber-menu" aria-label={menu ? 'Close menu' : 'Open menu'} className="p-2.5 lg:hidden">
            {menu ? <XMarkIcon className="h-6 w-6" /> : <Bars3Icon className="h-6 w-6" />}
          </button>
        </div>
      </div>
      {menu && (
        <nav id="barber-menu" aria-label="Menu" className="absolute inset-x-0 top-full h-[calc(100dvh-5.25rem)] overflow-y-auto bg-white px-5 py-8 dark:bg-[#0a0a0a] lg:hidden">
          <ul className="space-y-4 text-4xl font-black uppercase tracking-tight">
            {[...links, { name: 'account', label: account.label, href: account.href }].map((l) => <li key={l.name}><Link href={l.href} onClick={() => setMenu(false)}>{l.label}</Link></li>)}
          </ul>
          <Link href={page('services')} className="mt-8 block px-7 py-3 font-bold uppercase tracking-wide text-white text-center" style={{ backgroundColor: look.primary }}>Book</Link>
          <p className="mt-5 text-center">{user ? <button type="button" onClick={leave} className="underline">Sign out</button> : <Link href={signIn} className="underline">Sign in</Link>}</p>
        </nav>
      )}
    </header>
  );
}
