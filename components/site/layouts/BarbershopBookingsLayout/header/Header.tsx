'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Bars3BottomRightIcon, UserIcon, XMarkIcon } from '@heroicons/react/24/outline';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { placesOf } from '@/components/site/services/siteParts';
import { useSiteNav } from '@/components/site/services/useSiteNav';
import { MUTED, useTheme } from '../parts';

/** Lies over the photograph at the top of the home page, and turns solid as you scroll. */
export default function Header() {
  const { store, page, home, user, menu, setMenu, active, account, signIn, leave, info, isHome, scrolled } = useSiteNav();
  const theme = useTheme();
  const links = [
    { name: 'services', label: 'Services', href: page('services') },
    ...(info.team.length ? [{ name: 'team', label: 'Barbers', href: `${home}#team` }] : []),
    { name: 'about', label: 'The shop', href: page('about') },
    { name: 'contact', label: 'Contact', href: page('contact') },
  ];
  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menu, setMenu]);
  const place = placesOf(store)[0];
  const solid = scrolled || !isHome;
  const cta = 'bg-[color:var(--btn)] font-black uppercase tracking-widest text-[color:var(--ink)] transition hover:brightness-110';

  return (
    <header id="section-header" data-editor-section="header" data-editor-component="Header" style={theme.style} className={`sticky top-0 z-50 border-b text-zinc-950 transition-colors duration-300 dark:text-white ${theme.className} ${solid || menu ? 'border-zinc-200 bg-white/95 backdrop-blur-xl dark:border-white/10 dark:bg-black/90' : 'border-transparent bg-white/60 backdrop-blur-sm dark:bg-transparent dark:backdrop-blur-none'}`}>
      <div className="mx-auto flex h-24 max-w-[1400px] items-center justify-between gap-4 px-5 sm:px-6 lg:px-8">
        <Link href={home} className="flex min-w-0 items-center gap-3 leading-none">
          {store.logoUrl && <img src={store.logoUrl} alt="" className="h-14 w-14 shrink-0 object-contain" />}
          <span className="min-w-0">
            <span className="block truncate text-xl font-black uppercase tracking-tighter sm:text-2xl">{store.name || 'Barbershop'}</span>
            <EditableElement targetId="barbershop.header.tagline" label="Line Under the Name" defaultValue="Barbershop">{(v) => (v ? <span className="mt-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-[color:var(--accent)]"><span aria-hidden className="h-px w-4 bg-[color:var(--brand)]" />{v}</span> : null)}</EditableElement>
          </span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-9 lg:flex">
          {links.map((l) => (
            <Link key={l.name} href={l.href} aria-current={active(l.name) ? 'page' : undefined} className="group relative py-2 text-sm font-bold uppercase tracking-[0.16em]">
              {l.label}<span aria-hidden className={`absolute bottom-0 left-0 h-0.5 bg-[color:var(--brand)] transition-all group-hover:w-full ${active(l.name) ? 'w-full' : 'w-0'}`} />
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1 sm:gap-3">
          <StoreHeaderSearch variant="button" productsBasePath="/bookings/products" placeholder="Search services" className="p-2.5" />
          <Link href={account.href} aria-label={account.label} title={account.label} className="hidden h-11 w-11 items-center justify-center rounded-full border border-zinc-400/60 sm:flex"><UserIcon className="h-5 w-5" aria-hidden /></Link>
          <Link href={isHome ? '#book' : page('services')} className={`hidden px-7 py-3.5 text-sm sm:block ${cta}`}>Book</Link>
          <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="barber-menu" aria-label={menu ? 'Close menu' : 'Open menu'} className="p-2.5 lg:hidden">{menu ? <XMarkIcon className="h-7 w-7" /> : <Bars3BottomRightIcon className="h-7 w-7" />}</button>
        </div>
      </div>
      <AnimatePresence>
        {menu && (
          <motion.nav id="barber-menu" aria-label="Menu" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.25 }} className="absolute inset-x-0 top-full flex h-[calc(100dvh-6rem)] flex-col justify-between overflow-y-auto bg-white px-6 py-10 dark:bg-[#0a0a0a] lg:hidden">
            <ul className="space-y-6">
              {[...links, { name: 'account', label: account.label, href: account.href }].map((l, i) => (
                <li key={l.name}><Link href={l.href} onClick={() => setMenu(false)} className="flex items-baseline gap-5"><span aria-hidden className="font-serif text-lg italic text-[color:var(--accent)]">0{i + 1}</span><span className="text-4xl font-black uppercase tracking-tighter">{l.label}</span></Link></li>
              ))}
            </ul>
            <div className="mt-10 space-y-5">
              <Link href={isHome ? '#book' : page('services')} onClick={() => setMenu(false)} className={`block py-5 text-center text-sm ${cta}`}>Book the chair</Link>
              <p className={`flex flex-wrap justify-between gap-3 ${MUTED}`}><span>{place?.address}</span>{place?.phone && <a href={`tel:${place.phone}`} className="font-bold underline">{place.phone}</a>}</p>
              {user ? <button type="button" onClick={leave} className="underline">Sign out</button> : <Link href={signIn} className="underline">Sign in</Link>}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
