'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { motion, useScroll, useMotionValueEvent } from 'framer-motion';
import {
  ShoppingBagIcon,
  UserIcon,
  HeartIcon,
  Squares2X2Icon,
  PhoneIcon,
  EnvelopeIcon,
  ChevronDownIcon,
  Bars3Icon,
  XMarkIcon,
  SparklesIcon,
  BookOpenIcon,
} from '@heroicons/react/24/outline';

import { useStateContext } from '@/contexts/ContextProvider';
import { useStoreContext } from '@/contexts/StoreContext';
import { useSession, signOut } from 'next-auth/react';
import CartDrawer from './CartDrawer';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';

interface IStoreCategory {
  id: string | number;
  displayName?: string;
  category?: {
    name?: string;
  };
}

interface CartItem {
  quantity?: number;
}

export default function Header() {
  const { cart = [] } = useStateContext() as { cart?: CartItem[] };
  const { storeFormData } = useStoreContext();
  const router = useRouter();
  const { scrollY } = useScroll();
  const { data: session } = useSession();

  const user = session?.user as
    | { role?: string; name?: string; image?: string }
    | undefined;

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useMotionValueEvent(scrollY, 'change', (latest) => {
    setIsScrolled(latest > 36);
  });

  const {
    name = 'Book Duka',
    logoUrl,
    themeSettings = {},
    slug,
    StoreCategory = [],
  } = storeFormData || {};

  const primaryColor = themeSettings?.primaryColor || '#0d9488';

  const totalItems = useMemo(
    () => cart.reduce((acc, item) => acc + (item.quantity && item.quantity > 0 ? item.quantity : 1), 0),
    [cart]
  );

  const handleGoogleSignIn = useCallback(() => {
    const authUrl = new URL('https://auth.salesmanpro.store/signin');
    authUrl.searchParams.set('callbackUrl', window.location.origin);
    window.location.href = authUrl.toString();
  }, []);

  const handleUserAction = useCallback(() => {
    if (!user) {
      handleGoogleSignIn();
      return;
    }
    if (user.role?.toLowerCase() === 'admin') {
      router.push('/dashboards');
    } else {
      router.push('/bookecommerce/profile');
    }
  }, [user, handleGoogleSignIn, router]);

  const handleSignOut = useCallback(() => {
    signOut({ redirect: true, callbackUrl: window.location.origin || '/' });
  }, []);

  useEffect(() => {
    const shouldLock = isDrawerOpen || isCartOpen;
    document.body.style.overflow = shouldLock ? 'hidden' : 'unset';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isDrawerOpen, isCartOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDrawerOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const visibleCategories: IStoreCategory[] = useMemo(
    () => (Array.isArray(StoreCategory) ? StoreCategory.slice(0, 6) : []),
    [StoreCategory]
  );

  return (
    <>
      <header
        className={`w-full font-sans sticky top-0 z-50 transition-all duration-300 border-b ${
          isScrolled
            ? 'bg-[#FAF9F6]/90 dark:bg-zinc-950/90 backdrop-blur-md border-zinc-200/80 dark:border-zinc-800/80 shadow-sm'
            : 'bg-[#FAF9F6] dark:bg-zinc-950 border-zinc-200/60 dark:border-zinc-900'
        }`}
      >
        {/* TOP UTILITY BAR (Collapses smoothly when scrolled) */}
        <div
          className={`hidden lg:block overflow-hidden transition-all duration-300 bg-zinc-900 dark:bg-zinc-900/90 text-zinc-300 border-b border-zinc-800/80 ${
            isScrolled ? 'max-h-0 opacity-0' : 'max-h-10 opacity-100'
          }`}
        >
          <div className="max-w-7xl mx-auto px-6 xl:px-10 h-9 flex items-center justify-between text-[11px] font-medium tracking-wide">
            <div className="flex items-center gap-6">
              <a
                href={`tel:${(storeFormData?.contactPhone || '+254700000000').replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 hover:text-teal-400 transition-colors"
              >
                <PhoneIcon className="h-3.5 w-3.5 text-teal-400" />
                <span>{storeFormData?.contactPhone || '+254 700 000 000'}</span>
              </a>
              <a
                href={`mailto:${storeFormData?.contactEmail || `hello@${slug || 'bookduka'}.com`}`}
                className="inline-flex items-center gap-1.5 hover:text-teal-400 transition-colors"
              >
                <EnvelopeIcon className="h-3.5 w-3.5 text-teal-400" />
                <span>{storeFormData?.contactEmail || `hello@${slug || 'bookduka'}.com`}</span>
              </a>
            </div>

            <div className="flex items-center gap-6 text-zinc-400">
              <Link href="/track" className="hover:text-white transition-colors">
                Track Order
              </Link>
              <span className="h-3 w-[1px] bg-zinc-700" />
              <div className="inline-flex items-center gap-1 text-zinc-200">
                <span>{storeFormData?.currency || 'KES'}</span>
                <ChevronDownIcon className="h-3 w-3 opacity-60" />
              </div>
            </div>
          </div>
        </div>

        {/* MAIN HEADER BAR */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 xl:px-10 h-16 sm:h-20 flex items-center justify-between gap-4 sm:gap-6">
          {/* Left: Mobile Menu Button + Brand Identity */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-teal-600 dark:hover:border-teal-400 transition-colors"
            >
              <Bars3Icon className="h-5 w-5" />
            </button>

            <Link href="/" className="flex items-center gap-2.5 group shrink-0">
              {logoUrl ? (
                <div className="relative h-10 sm:h-12 w-28 sm:w-36">
                  <Image
                    decoding="async"
                    src={logoUrl}
                    alt={name}
                    fill
                    sizes="144px"
                    className="object-contain object-left transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <div
                    className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center text-white shadow-sm transition-transform duration-300 group-hover:-rotate-3"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <BookOpenIcon className="h-5 w-5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-lg sm:text-xl font-black tracking-tight text-zinc-900 dark:text-white leading-none">
                      BOOK<span style={{ color: primaryColor }}>DUKA</span>
                    </span>
                    <span className="text-[9px] font-bold tracking-[0.22em] text-zinc-400 dark:text-zinc-500 uppercase mt-0.5">
                      Literary Press
                    </span>
                  </div>
                </div>
              )}
            </Link>
          </div>

          {/* Center: Search Bar (Desktop & Tablet) */}
          <div className="hidden md:flex flex-1 max-w-lg xl:max-w-xl">
            <StoreHeaderSearch
              variant="pill"
              placeholder="Search titles, authors, or ISBN..."
              className="w-full bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-xl text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-within:border-teal-600 dark:focus-within:border-teal-400 transition-colors"
            />
          </div>

          {/* Right: Quick Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Mobile Search Trigger */}
            <div className="md:hidden">
              <StoreHeaderSearch
                variant="button"
                className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-teal-600 transition-colors"
              />
            </div>

            {/* Wishlist / Saved */}
            <Link
              href="/bookecommerce/wishlist"
              aria-label="Saved reading list"
              className="hidden sm:inline-flex items-center justify-center p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-900/60 transition-colors"
            >
              <HeartIcon className="h-5 w-5" />
            </Link>

            {/* Shopping Bag Pill */}
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="group inline-flex items-center gap-2.5 bg-zinc-900 hover:bg-teal-700 dark:bg-white dark:hover:bg-teal-300 text-white dark:text-zinc-950 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl font-bold transition-colors shadow-sm"
            >
              <div className="relative flex items-center justify-center">
                <ShoppingBagIcon className="h-5 w-5" />
                {totalItems > 0 && (
                  <span className="absolute -top-2 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-teal-500 dark:bg-teal-600 text-white text-[10px] font-black flex items-center justify-center ring-2 ring-zinc-900 dark:ring-white">
                    {totalItems}
                  </span>
                )}
              </div>
              <span className="hidden sm:inline text-xs uppercase tracking-wider">
                Bag
              </span>
            </button>

            {/* Account / Profile */}
            <button
              type="button"
              onClick={handleUserAction}
              aria-label={user ? 'Open account' : 'Sign in'}
              className="inline-flex items-center justify-center rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:border-teal-600 dark:hover:border-teal-400 transition-colors overflow-hidden h-10 w-10"
            >
              {user?.image ? (
                <Image
                  decoding="async"
                  src={user.image}
                  alt={user.name || 'Profile'}
                  width={40}
                  height={40}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserIcon className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {/* GENRE / CATEGORY BAR (Collapses smoothly when scrolled) */}
        <div
          className={`hidden lg:block overflow-hidden transition-all duration-300 border-t border-zinc-200/70 dark:border-zinc-800/80 bg-white/60 dark:bg-zinc-950/60 ${
            isScrolled ? 'max-h-0 opacity-0 border-t-0' : 'max-h-12 opacity-100'
          }`}
        >
          <div className="max-w-7xl mx-auto px-6 xl:px-10 h-11 flex items-center justify-between gap-4">
            <nav aria-label="Book categories" className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              <Link
                href="/bookecommerce/products"
                className="inline-flex items-center gap-1.5 pr-4 mr-2 border-r border-zinc-200 dark:border-zinc-800 text-xs font-extrabold uppercase tracking-wider text-zinc-900 dark:text-white hover:text-teal-600 dark:hover:text-teal-400 transition-colors shrink-0"
              >
                <Squares2X2Icon className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>All Editions</span>
              </Link>

              {visibleCategories.map((cat) => {
                const label = cat.displayName || cat.category?.name || 'Collection';
                return (
                  <Link
                    key={cat.id}
                    href={`/bookecommerce/products?categories=${encodeURIComponent(
                      label.toLowerCase()
                    )}`}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-teal-500/10 transition-colors shrink-0"
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>

            <Link
              href="/bookecommerce/products?featured=true"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/10 dark:bg-teal-400/10 border border-teal-600/20 dark:border-teal-400/20 text-teal-700 dark:text-teal-300 text-[11px] font-bold uppercase tracking-wider hover:bg-teal-500/15 transition-colors shrink-0"
            >
              <SparklesIcon className="h-3.5 w-3.5" />
              <span>Curated Picks</span>
            </Link>
          </div>
        </div>
      </header>

      {/* MOBILE NAVIGATION DRAWER */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsDrawerOpen(false)}
            className="fixed inset-0 bg-zinc-950/50 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="relative w-80 max-w-[85vw] h-full bg-[#FAF9F6] dark:bg-zinc-950 border-r border-zinc-200 dark:border-zinc-800 flex flex-col justify-between p-6 z-10 overflow-y-auto"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-zinc-200 dark:border-zinc-800">
                <span className="text-base font-black tracking-tight text-zinc-900 dark:text-white">
                  BOOK<span style={{ color: primaryColor }}>DUKA</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label="Close menu"
                  className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400 mb-2">
                  Browse
                </p>
                <Link
                  href="/bookecommerce/products"
                  onClick={() => setIsDrawerOpen(false)}
                  className="block px-3 py-2.5 rounded-xl text-sm font-bold text-zinc-900 dark:text-white hover:bg-teal-500/10 hover:text-teal-700 dark:hover:text-teal-300"
                >
                  All Books & Editions
                </Link>
                {visibleCategories.map((cat) => {
                  const label = cat.displayName || cat.category?.name || 'Collection';
                  return (
                    <Link
                      key={cat.id}
                      href={`/bookecommerce/products?categories=${encodeURIComponent(
                        label.toLowerCase()
                      )}`}
                      onClick={() => setIsDrawerOpen(false)}
                      className="block px-3 py-2.5 rounded-xl text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-teal-500/10 hover:text-teal-700 dark:hover:text-teal-300"
                    >
                      {label}
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    handleSignOut();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                >
                  Sign Out ({user.name || 'Account'})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    handleGoogleSignIn();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-bold uppercase tracking-wider"
                >
                  Sign In
                </button>
              )}
            </div>
          </motion.aside>
        </div>
      )}

      {/* CART DRAWER */}
      <CartDrawer isCartOpen={isCartOpen} setIsCartOpen={setIsCartOpen} />
    </>
  );
}