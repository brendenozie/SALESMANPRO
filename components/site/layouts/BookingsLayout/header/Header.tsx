'use client';

import React from 'react';
import Link from 'next/link';
import { Bars3Icon, XMarkIcon } from '@heroicons/react/24/outline';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';
import { useSiteNav } from '@/components/site/services/useSiteNav';

export default function Header() {
  const { store, look, page, home, user, menu, setMenu, scrolled, active, account, signIn, leave, info } = useSiteNav();
  const links = [
    { name: 'services', label: 'Services', href: page('services') },
    ...(info.team.length ? [{ name: 'team', label: 'Team', href: `${home}#team` }] : []),
    { name: 'about', label: 'About', href: page('about') },
    { name: 'contact', label: 'Contact', href: page('contact') },
  ];
  const icon = 'rounded-xl border border-neutral-200 bg-white p-2.5 text-neutral-800 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200';

  return (
    <header id="section-header" data-editor-section="header" data-editor-component="Header" className={`sticky top-0 z-50 border-b bg-white/95 backdrop-blur dark:bg-neutral-950/95 ${scrolled ? 'border-neutral-200 shadow-sm dark:border-neutral-800' : 'border-transparent'}`}>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link href={home} className="flex min-w-0 items-center gap-3">
          {store.logoUrl && <img src={store.logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />}
          <span className="truncate text-lg font-extrabold tracking-tight text-neutral-950 dark:text-white">{store.name || 'Bookings'}</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <Link key={l.name} href={l.href} aria-current={active(l.name) ? 'page' : undefined} className={`rounded-xl px-4 py-2 text-sm font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800 ${active(l.name) ? 'text-neutral-950 underline underline-offset-8 dark:text-white' : 'text-neutral-700 dark:text-neutral-300'}`}>{l.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <StoreHeaderSearch variant="button" productsBasePath="/bookings/products" placeholder="Search services" />
          <Link href={account.href} className="hidden rounded-xl px-3 py-2.5 text-sm font-semibold text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800 md:block">{account.label}</Link>
          <Link href={page('services')} className="hidden rounded-xl px-5 py-2.5 text-sm font-bold text-white sm:block" style={{ backgroundColor: look.primary }}>Book now</Link>
          <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="hub-menu" aria-label={menu ? 'Close menu' : 'Open menu'} className={`${icon} lg:hidden`}>
            {menu ? <XMarkIcon className="h-5 w-5" /> : <Bars3Icon className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {menu && (
        <nav id="hub-menu" aria-label="Menu" className="max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-neutral-200 bg-white px-4 py-4 dark:border-neutral-800 dark:bg-neutral-950 lg:hidden">
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {[...links, { name: 'account', label: account.label, href: account.href }].map((l) => (
              <li key={l.name}><Link href={l.href} onClick={() => setMenu(false)} className="block py-4 text-lg font-bold text-neutral-950 dark:text-white">{l.label}</Link></li>
            ))}
            <li>{user ? <button type="button" onClick={leave} className="py-4 text-left font-semibold text-neutral-700 dark:text-neutral-300">Sign out{user.name ? ` ${user.name.split(' ')[0]}` : ''}</button> : <Link href={signIn} className="block py-4 font-semibold text-neutral-700 dark:text-neutral-300">Sign in</Link>}</li>
          </ul>
          <Link href={page('services')} className="mt-4 block rounded-xl py-3.5 text-center font-bold text-white" style={{ backgroundColor: look.primary }}>Book now</Link>
        </nav>
      )}
    </header>
  );
}
