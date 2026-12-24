'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import { Bars3Icon, ShoppingCartIcon, UserIcon, XMarkIcon } from '@heroicons/react/24/outline';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';
import { useStateContext } from '@/contexts/ContextProvider';
import { useStoreContext } from '@/contexts/StoreContext';
import { goToSignIn } from '@/components/site/healthcare/signIn';
import { resolveMediaProfile } from '@/lib/media/mediaProfile';
import { useMediaHref, usePrimaryColor } from '../shared';

export default function MediaHeader() {
  const { storeFormData } = useStoreContext() || {};
  const store = (storeFormData || {}) as any;
  const { cart = [] } = (useStateContext() || {}) as any;
  const { data: session } = useSession();
  const user = session?.user as { name?: string | null } | undefined;
  const href = useMediaHref();
  const primary = usePrimaryColor();
  const pathname = usePathname() || '';
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const account = useRef<HTMLDivElement>(null);
  const { enabledModules } = resolveMediaProfile(store.themeSettings);

  // Menu items set in the website builder win over the defaults.
  const configured = store.navigation?.headerItems || store.websiteConfig?.navigation?.headerItems;
  const nav: Array<{ label: string; path: string }> =
    Array.isArray(configured) && configured.length > 0
      ? configured.map((i: any) => ({ label: i.label, path: i.url || i.href || '/' }))
      : [
          { label: 'Home', path: '/' },
          { label: 'Browse', path: '/media/products' },
          { label: 'Categories', path: '/media/categories' },
          ...(enabledModules.subscriptions ? [{ label: 'Memberships', path: '/media/subscriptions' }] : []),
          { label: 'About', path: '/media/about' },
          { label: 'Contact', path: '/media/contact' },
        ];

  useEffect(() => {
    setOpen(false);
    setMenu(false);
  }, [pathname]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if ('key' in e ? e.key === 'Escape' : !account.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menu]);

  const leave = () => signOut({ redirect: true, callbackUrl: window.location.origin + href('/') });
  const enter = (kind: 'signin' | 'signup') => goToSignIn(kind, window.location.pathname + window.location.search);
  const isCurrent = (path: string) => (path === '/' ? /^(\/site\/[^/]+)?\/?$/.test(pathname) : pathname.endsWith(path));
  const icon = 'rounded-full p-2 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800';
  const link = 'block w-full rounded-lg px-3 py-2 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800';

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a href={href('/')} className="flex min-w-0 items-center" aria-label={`${store.name || 'Store'} home`}>
          {store.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={store.logoUrl} alt={store.name || ''} className="h-10 max-w-[9rem] object-contain" />
          ) : (
            <span className="truncate text-lg font-bold text-slate-900 dark:text-white">{store.name}</span>
          )}
        </a>

        <nav aria-label="Main" className="hidden items-center gap-6 lg:flex">
          {nav.map((item) => (
            <a
              key={item.label}
              href={href(item.path)}
              aria-current={isCurrent(item.path) ? 'page' : undefined}
              className={`text-sm font-medium hover:text-slate-900 dark:hover:text-white ${isCurrent(item.path) ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          <StoreHeaderSearch variant="button" className={icon} />
          {cart.length > 0 && (
            <a href={href('/media/checkout')} aria-label={`Cart, ${cart.length} items`} className={`relative ${icon}`}>
              <ShoppingCartIcon className="h-6 w-6" />
              <span className="absolute -right-0.5 -top-0.5 rounded-full px-1.5 text-xs font-bold text-white" style={{ backgroundColor: primary }}>{cart.length}</span>
            </a>
          )}
          {user ? (
            <div className="relative" ref={account}>
              <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Your account" className={icon}>
                <UserIcon className="h-6 w-6" />
              </button>
              {menu && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                  <p className="truncate px-3 py-2 text-sm font-semibold text-slate-900 dark:text-white">{user.name || 'Your account'}</p>
                  <a href={href('/media/dashboard')} className={link}>My library</a>
                  <a href={href('/media/dashboard?tab=purchases')} className={link}>Payments</a>
                  <button type="button" onClick={leave} className={link}>Sign out</button>
                </div>
              )}
            </div>
          ) : (
            <button type="button" onClick={() => enter('signin')} className="rounded-lg px-4 py-2 text-sm font-semibold text-white hover:brightness-110" style={{ backgroundColor: primary }}>
              Sign in
            </button>
          )}
          <button type="button" className={`lg:hidden ${icon}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">
            {open ? <XMarkIcon className="h-6 w-6" /> : <Bars3Icon className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {open && (
        <nav aria-label="Menu" className="max-h-[calc(100vh-4rem)] space-y-1 overflow-y-auto border-t border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 lg:hidden">
          {nav.map((item) => (
            <a key={item.label} href={href(item.path)} className={link}>{item.label}</a>
          ))}
          {user ? (
            <a href={href('/media/dashboard')} className={link}>My library</a>
          ) : (
            <button type="button" onClick={() => enter('signup')} className={link}>Create an account</button>
          )}
        </nav>
      )}
    </header>
  );
}
