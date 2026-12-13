'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ShoppingBagIcon,
  UserIcon,
  HeartIcon,
  Squares2X2Icon,
  PhoneIcon,
  TruckIcon,
  Bars3Icon,
  XMarkIcon,
  WrenchScrewdriverIcon,
  SparklesIcon,
  SunIcon,
  MoonIcon,
  ArrowUpRightIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/solid';

import { useStateContext } from '@/contexts/ContextProvider';
import { useStoreContext } from '@/contexts/StoreContext';
import { useSession } from 'next-auth/react';
import { IStoreCategory } from '@/types/typings';
import CartDrawer from './CartDrawer';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';

export default function IndustrialHeader() {
  const { cart } = useStateContext();
  const { storeFormData } = useStoreContext();
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user as
    | { role?: string; name?: string; image?: string }
    | undefined;

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const {
    name = 'SalesmanPro Hardware',
    logoUrl,
    themeSettings = {},
    StoreCategory = [],
    phone,
  } = storeFormData || {};

  const primary = themeSettings?.primaryColor || '#F59E0B';
  const currency = themeSettings?.currency || 'KES';

  // Sync theme state with actual DOM class on mount
  useEffect(() => {
    setIsDarkMode(document.documentElement.classList.contains('dark'));
  }, []);

  // Elevate header shadow smoothly on scroll
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isDrawerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isDrawerOpen]);

  const toggleTheme = () => {
    const nextDark = !isDarkMode;
    setIsDarkMode(nextDark);
    if (nextDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  };

  const handleUserAction = () => {
    if (!user) return handleGoogleSignIn();
    router.push(
      user.role?.toLowerCase() === 'admin' ? '/dashboards' : '/profile'
    );
  };

  const handleGoogleSignIn = () => {
    const authUrl = new URL('https://auth.salesmanpro.store/signin');
    authUrl.searchParams.set('callbackUrl', window.location.origin);
    window.location.href = authUrl.toString();
  };

  // Compute live cart count and subtotal dynamically
  const { totalItems, cartSubtotal } = useMemo(() => {
    if (!Array.isArray(cart) || cart.length === 0) {
      return { totalItems: 0, cartSubtotal: 0 };
    }
    return cart.reduce(
      (acc, item: any) => {
        const qty = Number(item?.quantity) || 1;
        const unitPrice = Number(item?.finalPrice ?? item?.sellingPrice ?? item?.price) || 0;
        return {
          totalItems: acc.totalItems + qty,
          cartSubtotal: acc.cartSubtotal + unitPrice * qty,
        };
      },
      { totalItems: 0, cartSubtotal: 0 }
    );
  }, [cart]);

  const visibleCategories = useMemo(() => {
    return (StoreCategory as IStoreCategory[])
      .filter((c) => c.visible ?? true)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [StoreCategory]);

  const brandWords = name.trim().split(/\s+/);
  const brandMain = brandWords[0] || 'HARDWARE';
  const brandSuffix =
    brandWords.length > 1 ? brandWords.slice(1).join(' ') : 'PRO';

  return (
    <header
      className={`w-full sticky top-0 z-50 transition-all duration-300 ${
        isScrolled
          ? 'bg-white/95 dark:bg-[#09090b]/95 backdrop-blur-md shadow-md dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)]'
          : 'bg-white dark:bg-[#09090b]'
      } border-b border-zinc-200/80 dark:border-zinc-800/90`}
    >
      {/* Top Brand Accent Hairline */}
      <div
        className="w-full h-[3px]"
        style={{ backgroundColor: primary }}
      />

      {/* =====================================================================
          1. COMPACT TELEMETRY & LOGISTICS UTILITY BAR (Desktop lg+)
      ====================================================================== */}
      <div className="hidden lg:block w-full bg-zinc-50/90 dark:bg-zinc-900/70 border-b border-zinc-200/70 dark:border-zinc-800/80">
        <div className="max-w-[1800px] mx-auto px-6 lg:px-8 py-1.5 flex items-center justify-between text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-6">
            <div className="inline-flex items-center gap-2 font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: primary }}
              />
              <span>ISO-9001 CERTIFIED // DISPATCH READY</span>
            </div>

            <a
              href={`tel:${phone || '+254700000000'}`}
              className="inline-flex items-center gap-1.5 hover:text-zinc-900 dark:hover:text-white transition-colors font-semibold"
            >
              <PhoneIcon className="w-3.5 h-3.5" style={{ color: primary }} />
              <span>{phone || '+254 HQ TRADE DESK'}</span>
            </a>
          </div>

          <div className="flex items-center gap-6">
            <Link
              href="/hardwareecommerce/products/track-order"
              className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider hover:text-zinc-900 dark:hover:text-white transition-colors"
            >
              <TruckIcon className="w-3.5 h-3.5" style={{ color: primary }} />
              <span>Track Order</span>
            </Link>

            <div className="inline-flex items-center gap-1.5 font-bold text-zinc-800 dark:text-zinc-200">
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-extrabold text-white"
                style={{ backgroundColor: primary }}
              >
                {currency}
              </span>
              <span>Trade &amp; Retail Pricing</span>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          2. MAIN COMMAND BAR (Logo, Search, Theme, Account, Cart)
      ====================================================================== */}
      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-4 lg:gap-6">
        {/* Left: Mobile Menu Trigger + Brand Identity */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="md:hidden w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 flex items-center justify-center text-zinc-800 dark:text-zinc-200 hover:border-zinc-400 transition-all active:scale-95 flex-shrink-0"
          >
            <Bars3Icon className="w-5 h-5" />
          </button>

          <Link
            href="/"
            className="flex items-center gap-2.5 sm:gap-3 group min-w-0"
          >
            {logoUrl ? (
              <Image
                decoding="async"
                src={logoUrl}
                alt={name}
                width={150}
                height={48}
                className="object-contain h-8 sm:h-10 md:h-12 w-auto"
                priority
              />
            ) : (
              <>
                <div
                  className="w-9 h-9 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-xl flex items-center justify-center text-white shadow-sm transition-transform duration-300 group-hover:scale-105 flex-shrink-0"
                  style={{ backgroundColor: primary }}
                >
                  <WrenchScrewdriverIcon className="w-5 h-5 md:w-6 md:h-6" />
                </div>
                <div className="min-w-0">
                  <span className="block text-base sm:text-lg md:text-xl font-black text-zinc-900 dark:text-white uppercase tracking-tight leading-none truncate">
                    {brandMain}{' '}
                    <span style={{ color: primary }}>{brandSuffix}</span>
                  </span>
                  <span className="hidden sm:block font-mono text-[9px] font-bold uppercase tracking-[0.22em] text-zinc-400 dark:text-zinc-500 mt-0.5">
                    Industrial Supply
                  </span>
                </div>
              </>
            )}
          </Link>
        </div>

        {/* Center: Desktop & Tablet Integrated Search */}
        <div className="hidden md:flex flex-1 max-w-xl lg:max-w-2xl xl:max-w-3xl items-center">
          <StoreHeaderSearch
            variant="pill"
            placeholder="Search tools, machinery, fasteners, or SKU..."
            className="w-full rounded-xl sm:rounded-2xl bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-200/90 dark:border-zinc-800 text-zinc-900 dark:text-white text-xs sm:text-sm"
          />
        </div>

        {/* Right: Action Suite */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
          {/* Theme Switcher */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:border-zinc-400 dark:hover:border-zinc-700 transition-all active:scale-95"
          >
            {isDarkMode ? (
              <SunIcon className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
            ) : (
              <MoonIcon className="w-4 h-4 sm:w-5 sm:h-5" />
            )}
          </button>

          {/* Saved / Wishlist Quick Link (Tablet & Desktop) */}
          <Link
            href="/hardwareecommerce/products?saved=true"
            aria-label="Saved equipment"
            className="hidden sm:flex w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:border-zinc-400 dark:hover:border-zinc-700 transition-all"
          >
            <HeartIcon className="w-5 h-5" />
          </Link>

          {/* User Account Button */}
          <button
            type="button"
            onClick={handleUserAction}
            aria-label={user ? 'Open account profile' : 'Sign in'}
            className="h-10 sm:h-11 px-2.5 sm:px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-700 transition-all active:scale-95"
          >
            {user?.image ? (
              <Image
                decoding="async"
                src={user.image}
                alt={user.name || 'Account'}
                width={28}
                height={28}
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg object-cover"
              />
            ) : (
              <UserIcon className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-500 dark:text-zinc-400" />
            )}
            <span className="hidden xl:inline text-xs font-extrabold uppercase tracking-wider">
              {user ? user.name?.split(' ')[0] || 'Account' : 'Sign In'}
            </span>
          </button>

          {/* Requisition / Cart Trigger */}
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            aria-label={`Open cart with ${totalItems} items`}
            className="group h-10 sm:h-11 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 pl-2.5 pr-3 sm:pl-3 sm:pr-4 flex items-center gap-2.5 shadow-sm hover:shadow-md transition-all active:scale-95"
          >
            <div
              className="relative w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-white flex-shrink-0"
              style={{ backgroundColor: primary }}
            >
              <ShoppingBagIcon className="w-4 h-4" />
              {totalItems > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-zinc-950 dark:bg-zinc-900 text-white text-[10px] font-mono font-black flex items-center justify-center border border-white/20">
                  {totalItems}
                </span>
              )}
            </div>

            <div className="hidden lg:block text-left">
              <span className="block font-mono text-[9px] font-bold uppercase tracking-widest opacity-65 leading-none mb-0.5">
                Requisition
              </span>
              <span className="block font-mono text-xs font-black leading-none">
                {currency} {cartSubtotal.toLocaleString()}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* =====================================================================
          3. MOBILE INTEGRATED SEARCH ROW (< 768px)
          Uses StoreHeaderSearch directly so mobile search works identically
          to desktop without dead console.log placeholders.
      ====================================================================== */}
      <div className="block md:hidden px-3 pb-2.5">
        <StoreHeaderSearch
          variant="pill"
          placeholder="Search tools, parts, or categories..."
          className="w-full rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 text-zinc-900 dark:text-white text-xs"
        />
      </div>

      {/* =====================================================================
          4. DEPARTMENT NAVIGATION BAR (Tablet md+ & Desktop)
      ====================================================================== */}
      <div className="hidden md:block border-t border-zinc-200/70 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-950/60">
        <div className="max-w-[1800px] mx-auto px-6 lg:px-8 flex items-center justify-between gap-4">
          <nav
            aria-label="Hardware Departments"
            className="flex items-center overflow-x-auto scrollbar-none py-1"
          >
            <Link
              href="/hardwareecommerce/products"
              className="inline-flex items-center gap-2 py-2 pr-5 mr-4 border-r border-zinc-200 dark:border-zinc-800 text-xs font-extrabold text-zinc-900 dark:text-white uppercase tracking-[0.14em] hover:opacity-80 transition-opacity flex-shrink-0"
            >
              <Squares2X2Icon
                className="w-4 h-4"
                style={{ color: primary }}
              />
              <span>All Departments</span>
            </Link>

            <div className="flex items-center gap-1">
              {visibleCategories.slice(0, 7).map((cat) => {
                const label = cat.displayName || cat.category?.name || 'Department';
                const href = `/hardwareecommerce/products?category=${
                  cat.categoryId || cat.category?.id || label.toLowerCase()
                }`;

                return (
                  <Link
                    key={cat.id || label}
                    href={href}
                    className="group relative px-3.5 py-2 rounded-lg text-[11px] font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/50 dark:hover:bg-zinc-800/60 transition-all whitespace-nowrap flex-shrink-0"
                  >
                    <span>{label}</span>
                    <span
                      className="absolute bottom-0.5 inset-x-3.5 h-0.5 rounded-full scale-x-0 group-hover:scale-x-100 transition-transform duration-200 origin-left"
                      style={{ backgroundColor: primary }}
                    />
                  </Link>
                );
              })}
            </div>
          </nav>

          {/* Right Priority Dispatch Quick Pill */}
          <Link
            href="/hardwareecommerce/products?flag=isOnOffer"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 text-[11px] font-extrabold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 hover:border-zinc-400 transition-all flex-shrink-0 shadow-2xs"
          >
            <span className="relative flex h-2 w-2">
              <span
                className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                style={{ backgroundColor: primary }}
              />
              <span
                className="relative inline-flex rounded-full h-2 w-2"
                style={{ backgroundColor: primary }}
              />
            </span>
            <span>Flash Deals</span>
            <ArrowUpRightIcon
              className="w-3.5 h-3.5"
              style={{ color: primary }}
            />
          </Link>
        </div>
      </div>

      {/* =====================================================================
          5. MOBILE SLIDE-OVER NAVIGATION DRAWER (< 768px)
      ====================================================================== */}
      <AnimatePresence>
        {isDrawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsDrawerOpen(false)}
              className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs md:hidden"
            />

            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              aria-label="Mobile Navigation Drawer"
              className="fixed inset-y-0 left-0 z-[70] w-[84vw] max-w-[320px] bg-white dark:bg-[#09090b] border-r border-zinc-200 dark:border-zinc-800 shadow-2xl md:hidden flex flex-col"
            >
              {/* Top Accent Bar */}
              <div
                className="w-full h-1"
                style={{ backgroundColor: primary }}
              />

              {/* Drawer Header */}
              <div className="p-5 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-white"
                    style={{ backgroundColor: primary }}
                  >
                    <WrenchScrewdriverIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-sm font-black text-zinc-900 dark:text-white uppercase tracking-tight">
                      Departments
                    </span>
                    <span className="block font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400">
                      Catalog Directory
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Links */}
              <nav className="flex-1 overflow-y-auto p-4 space-y-1.5">
                <Link
                  href="/hardwareecommerce/products"
                  onClick={() => setIsDrawerOpen(false)}
                  className="flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-extrabold uppercase tracking-wider text-white shadow-xs"
                  style={{ backgroundColor: primary }}
                >
                  <span className="flex items-center gap-2.5">
                    <Squares2X2Icon className="w-4 h-4" />
                    All Departments
                  </span>
                  <ArrowUpRightIcon className="w-4 h-4" />
                </Link>

                <Link
                  href="/hardwareecommerce/products?flag=isOnOffer"
                  onClick={() => setIsDrawerOpen(false)}
                  className="flex items-center justify-between px-3.5 py-3 rounded-xl bg-zinc-100/80 dark:bg-zinc-900 text-xs font-extrabold uppercase tracking-wider text-zinc-900 dark:text-white"
                >
                  <span className="flex items-center gap-2.5">
                    <SparklesIcon
                      className="w-4 h-4"
                      style={{ color: primary }}
                    />
                    Flash Hardware Deals
                  </span>
                  <span
                    className="font-mono text-[9px] px-1.5 py-0.5 rounded font-black"
                    style={{
                      backgroundColor: `${primary}20`,
                      color: primary,
                    }}
                  >
                    LIVE
                  </span>
                </Link>

                <div className="pt-3 pb-1 px-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                  Categories ({visibleCategories.length})
                </div>

                {visibleCategories.map((cat) => {
                  const label = cat.displayName || cat.category?.name || 'Category';
                  const href = `/hardwareecommerce/products?category=${
                    cat.categoryId || cat.category?.id || label.toLowerCase()
                  }`;

                  return (
                    <Link
                      key={cat.id || label}
                      href={href}
                      onClick={() => setIsDrawerOpen(false)}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wide hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                    >
                      <span className="truncate">{label}</span>
                      <ArrowUpRightIcon className="w-3.5 h-3.5 text-zinc-400 flex-shrink-0" />
                    </Link>
                  );
                })}
              </nav>

              {/* Drawer Footer Utilities */}
              <div className="p-4 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-950 space-y-2.5">
                <Link
                  href="/hardwareecommerce/products/track-order"
                  onClick={() => setIsDrawerOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-900 transition-colors"
                >
                  <TruckIcon className="w-4 h-4" style={{ color: primary }} />
                  <span>Track Order</span>
                </Link>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-extrabold uppercase tracking-wider text-zinc-800 dark:text-zinc-200"
                  >
                    {isDarkMode ? (
                      <>
                        <SunIcon className="w-4 h-4 text-amber-400" />
                        <span>Light Mode</span>
                      </>
                    ) : (
                      <>
                        <MoonIcon className="w-4 h-4" />
                        <span>Dark Mode</span>
                      </>
                    )}
                  </button>

                  <div className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono text-[10px] font-bold text-zinc-500">
                    <ShieldCheckIcon
                      className="w-3.5 h-3.5"
                      style={{ color: primary }}
                    />
                    <span>{currency}</span>
                  </div>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Slide-Over Cart Drawer */}
      <AnimatePresence>
        {isCartOpen && (
          <CartDrawer
            isCartOpen={isCartOpen}
            setIsCartOpen={setIsCartOpen}
          />
        )}
      </AnimatePresence>
    </header>
  );
}