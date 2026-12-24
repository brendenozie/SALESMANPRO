'use client';

import React from 'react';
import Link from 'next/link';
import { Bars3Icon, XMarkIcon } from '@heroicons/react/24/outline';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';
import { useSiteNav } from '@/components/site/services/useSiteNav';

/** Lies over the photograph on the home page, and is solid everywhere else and once the page scrolls. */
export default function Header() {
  const { store, look, page, home, user, menu, setMenu, scrolled, isHome, active, account, signIn, leave, info } = useSiteNav();
  const over = isHome && !scrolled && !menu;
  const links = [
    { name: 'services', label: 'Treatments', href: page('services') },
    { name: 'menu', label: 'Prices', href: `${home}#menu` },
    ...(info.team.length ? [{ name: 'team', label: 'Therapists', href: `${home}#team` }] : []),
    { name: 'about', label: 'Our story', href: page('about') },
    { name: 'contact', label: 'Contact', href: page('contact') },
  ];
  const ink = over ? 'text-white' : 'text-stone-900 dark:text-stone-50';

  return (
    <header id="section-header" data-editor-section="header" data-editor-component="Header" className={`${isHome ? 'fixed inset-x-0' : 'sticky'} top-0 z-50 transition-colors duration-300 ${over ? 'bg-gradient-to-b from-black/50 to-transparent' : 'border-b border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-950'}`}>
      <div className={`mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 ${ink}`}>
        <Link href={home} className="flex min-w-0 items-center gap-3">
          {store.logoUrl && <img src={store.logoUrl} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />}
          <span className="truncate font-serif text-2xl font-medium tracking-tight">{store.name || 'Salon'}</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-7 lg:flex">
          {links.map((l) => <Link key={l.name} href={l.href} aria-current={active(l.name) ? 'page' : undefined} className={`underline-offset-8 hover:underline ${active(l.name) ? 'underline' : ''}`}>{l.label}</Link>)}
        </nav>
        <div className="flex items-center gap-2">
          <StoreHeaderSearch variant="button" productsBasePath="/bookings/products" placeholder="Search treatments" buttonClassName={over ? '!text-white hover:!bg-white/15' : ''} />
          <Link href={account.href} className="hidden px-2 underline-offset-8 hover:underline xl:block">{account.label}</Link>
          <Link href={page('services')} className="hidden rounded-full px-6 py-2.5 font-semibold text-white sm:block" style={{ backgroundColor: look.primary }}>Reserve</Link>
          <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="salon-menu" aria-label={menu ? 'Close menu' : 'Open menu'} className="rounded-full p-2.5 lg:hidden">
            {menu ? <XMarkIcon className="h-6 w-6" /> : <Bars3Icon className="h-6 w-6" />}
          </button>
        </div>
      </div>
      {menu && (
        <nav id="salon-menu" aria-label="Menu" className="h-[calc(100dvh-4.75rem)] overflow-y-auto bg-white px-6 py-8 text-stone-900 dark:bg-stone-950 dark:text-stone-50 lg:hidden">
          <ul className="space-y-5 font-serif text-3xl">
            {[...links, { name: 'account', label: account.label, href: account.href }].map((l) => <li key={l.name}><Link href={l.href} onClick={() => setMenu(false)}>{l.label}</Link></li>)}
          </ul>
          <Link href={page('services')} className="mt-10 block rounded-full py-4 text-center text-lg font-semibold text-white" style={{ backgroundColor: look.primary }}>Reserve</Link>
          <p className="mt-6 text-center">{user ? <button type="button" onClick={leave} className="underline">Sign out</button> : <Link href={signIn} className="underline">Sign in</Link>}</p>
        </nav>
      )}
    </header>
  );
}
