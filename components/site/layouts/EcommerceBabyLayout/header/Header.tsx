
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ShoppingBagIcon,
  UserIcon,
  HeartIcon,
  PhoneIcon,
  EnvelopeIcon,
  TruckIcon,
  ChevronDownIcon,
  FireIcon,
  Bars3Icon,
  XMarkIcon
} from '@heroicons/react/24/outline';

import { useStateContext } from '@/contexts/ContextProvider';
import { useStoreContext } from '@/contexts/StoreContext';
import { useSession, signOut } from 'next-auth/react';
import CartDrawer from './CartDrawer';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';
import { IStoreCategory } from '@/types/typings';

export default function Header() {
  const { cart } = useStateContext();
  const { storeFormData } = useStoreContext();
  const router = useRouter();

  const { data: session } = useSession();
  const user = session?.user as {
    role?: string;
    name?: string;
    image?: string;
  } | undefined;

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const {
    name = 'Store',
    logoUrl,
    themeSettings = {},
    StoreCategory = []
  } = storeFormData || {};

  const primaryColor = themeSettings?.primaryColor || '#F472B6';

  // Optimized scroll handling
  useEffect(() => {
    let ticking = false;

    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setIsScrolled(window.scrollY > 20);
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });

    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleGoogleSignIn = () => {
    const authUrl = new URL('https://auth.salesmanpro.store/signin');
    authUrl.searchParams.set('callbackUrl', window.location.origin);
    window.location.href = authUrl.toString();
  };

  const handleUserAction = () => {
    if (!user) return handleGoogleSignIn();

    if (user.role?.toLowerCase() === 'admin') {
      router.push('/dashboards');
    } else {
      router.push('/babyecommerce/profile');
    }
  };

  const handleSignOut = () => {
    const returnTo = window.location.origin;

    signOut({
      redirect: true,
      callbackUrl: `/logout?returnTo=${encodeURIComponent(returnTo)}`
    });
  };

  // Lock background scrolling when mobile menu is open
  useEffect(() => {
    document.body.style.overflow = isDrawerOpen ? 'hidden' : '';

    return () => {
      document.body.style.overflow = '';
    };
  }, [isDrawerOpen]);

  const categoryHref = (cat: IStoreCategory) =>
    `/babyecommerce/products?categories=${
      cat.categoryId ||
      cat.category?.id ||
      cat.category?.name?.toLowerCase() ||
      cat.displayName?.toLowerCase()
    }`;

  return (
    <header className="w-full bg-white dark:bg-gray-950 font-sans sticky top-0 z-50 shadow-sm border-b border-gray-100 dark:border-gray-800 transition-all duration-300">

      {/* TOP BAR */}
      <div
        className={`hidden lg:flex w-full text-white text-xs px-4 xl:px-8 2xl:px-10 justify-between items-center overflow-hidden transition-all duration-300 ${
          isScrolled
            ? 'max-h-0 opacity-0 py-0'
            : 'max-h-12 opacity-100 py-2'
        }`}
        style={{ backgroundColor: primaryColor }}
      >
        <div className="flex items-center gap-4 xl:gap-6 font-medium min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <PhoneIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {storeFormData?.contactPhone || '+221 33 66 22'}
            </span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <EnvelopeIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {storeFormData?.contactEmail || `support@${storeFormData?.slug || 'store'}.com`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 xl:gap-6 shrink-0">
          <Link
            href="/babyecommerce/track-order"
            className="hover:underline flex items-center gap-1"
          >
            <TruckIcon className="h-4 w-4" />
            <span>Track Your Order</span>
          </Link>

          <div className="flex items-center cursor-pointer">
            <span>{storeFormData?.currency || '$ Dollar (US)'}</span>
            <ChevronDownIcon className="h-3 w-3 ml-1" />
          </div>
        </div>
      </div>

      {/* MAIN HEADER */}
      <div
        className={`max-w-7xl mx-auto w-full px-3 sm:px-4 md:px-5 lg:px-6 xl:px-8 2xl:px-10 flex items-center justify-between gap-2 sm:gap-3 lg:gap-4 transition-all duration-300 ${
          isScrolled
            ? 'py-1.5 sm:py-2'
            : 'py-2.5 sm:py-3 lg:py-4'
        }`}
      >

        {/* MOBILE MENU */}
        <button
          type="button"
          aria-label="Open menu"
          aria-expanded={isDrawerOpen}
          onClick={() => setIsDrawerOpen(true)}
          className="md:hidden shrink-0 p-1.5 sm:p-2 text-gray-800 dark:text-gray-200"
        >
          <Bars3Icon className="h-6 w-6 sm:h-7 sm:w-7" />
        </button>

        {/* LOGO */}
        <Link
          href="/"
          className="shrink min-w-0 max-w-[38%] sm:max-w-[30%] md:max-w-[150px] lg:max-w-[170px] xl:max-w-[190px]"
        >
          {logoUrl ? (
            <Image
              decoding="async"
              src={logoUrl}
              alt={name}
              width={120}
              height={40}
              className={`w-auto object-contain transition-all duration-300 ${
                isScrolled
                  ? 'h-9 sm:h-10 lg:h-11'
                  : 'h-11 sm:h-12 lg:h-14 xl:h-16'
              }`}
            />
          ) : (
            <h1
              className={`font-black text-gray-900 dark:text-white uppercase tracking-tighter truncate transition-all duration-300 ${
                isScrolled
                  ? 'text-base sm:text-lg lg:text-xl'
                  : 'text-lg sm:text-xl lg:text-2xl'
              }`}
            >
              <span style={{ color: primaryColor }}>●</span> {name}
            </h1>
          )}
        </Link>

        {/* DESKTOP SEARCH */}
        <div className="hidden md:flex flex-1 min-w-0 max-w-2xl items-center mx-1 lg:mx-3">
          <StoreHeaderSearch
            variant="pill"
            placeholder="Search for products..."
            className="w-full min-w-0 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl"
          />
        </div>

        {/* ACTIONS */}
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-2 lg:gap-3 xl:gap-4 shrink-0">

          {/* MOBILE SEARCH */}
          <div className="md:hidden shrink-0">
            <StoreHeaderSearch
              variant="button"
              className="p-1.5 sm:p-2 text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-900 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800"
            />
          </div>

          {/* WISHLIST */}
          <button
            type="button"
            aria-label="Wishlist"
            className="hidden sm:block shrink-0 p-1.5 sm:p-2 text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-900 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <HeartIcon className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>

          {/* CART */}
          <button
            type="button"
            aria-label={`Shopping cart, ${cart.length} items`}
            onClick={() => setIsCartOpen(true)}
            className="flex items-center gap-1.5 sm:gap-2 bg-gray-50 dark:bg-gray-900 p-1 md:p-1.5 md:pr-2.5 lg:pr-3 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-all shrink-0"
          >
            <div className="relative bg-gray-900 dark:bg-black text-white p-1.5 sm:p-2 rounded-lg">
              <ShoppingBagIcon className="h-5 w-5 sm:h-6 sm:w-6" />

              {cart.length > 0 && (
                <span className="absolute -top-2 -right-2 bg-blue-500 text-[10px] w-5 h-5 rounded-full flex items-center justify-center border-2 border-white dark:border-gray-900 font-bold">
                  {cart.length}
                </span>
              )}
            </div>

            <div className="hidden lg:block text-left whitespace-nowrap">
              <p className="text-[10px] text-gray-400 font-bold leading-none uppercase">
                Cart
              </p>
              <p className="text-sm font-bold text-gray-900 dark:text-white">
                $0.00
              </p>
            </div>
          </button>

          {/* USER */}
          <button
            type="button"
            aria-label="User account"
            onClick={handleUserAction}
            className="shrink-0"
          >
            {user?.image ? (
              <Image
                decoding="async"
                src={user.image}
                alt="User"
                width={40}
                height={40}
                className="w-8 h-8 sm:w-9 sm:h-9 lg:w-10 lg:h-10 object-cover rounded-xl border border-gray-200 dark:border-gray-700"
              />
            ) : (
              <div className="bg-gray-100 dark:bg-gray-800 p-1.5 sm:p-2 lg:p-2.5 rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
                <UserIcon className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
            )}
          </button>
        </div>
      </div>

      {/* DESKTOP NAVIGATION */}
      <div className="hidden md:block border-t border-gray-100 dark:border-gray-800">
        <div className="max-w-7xl mx-auto w-full px-3 lg:px-5 xl:px-8 2xl:px-10 flex items-center justify-between gap-2">

          <nav className="flex items-center min-w-0 flex-1 overflow-hidden">
            <Link
              href="/babyecommerce/products"
              className={`shrink-0 pr-3 lg:pr-4 xl:pr-6 text-xs lg:text-sm font-bold text-gray-800 dark:text-gray-200 border-r border-gray-100 dark:border-gray-800 mr-2 lg:mr-3 xl:mr-5 hover:text-gray-600 dark:hover:text-white transition-all duration-300 ${
                isScrolled ? 'py-2' : 'py-3 lg:py-4'
              }`}
            >
              All Categories
            </Link>

            {StoreCategory?.slice(0, 7).map((cat: IStoreCategory) => (
              <Link
                key={cat.id}
                href={categoryHref(cat)}
                title={cat.displayName || cat.category?.name}
                className={`min-w-0 truncate px-2 lg:px-2.5 xl:px-3 text-xs lg:text-sm font-semibold text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-all duration-300 ${
                  isScrolled ? 'py-2' : 'py-3 lg:py-4'
                }`}
              >
                {cat.displayName || cat.category?.name}
              </Link>
            ))}
          </nav>

          {/* HOT DEALS */}
          <div
            className={`flex items-center gap-1.5 shrink-0 font-bold text-xs lg:text-sm text-gray-900 dark:text-white transition-all duration-300 ${
              isScrolled ? 'py-2' : 'py-3 lg:py-4'
            }`}
          >
            <FireIcon className="h-4 w-4 lg:h-5 lg:w-5 text-orange-500 shrink-0" />

            <Link
              href="/babyecommerce/products?filter=hot-deals"
              className="hover:text-orange-600 whitespace-nowrap"
            >
              HOT DEALS
            </Link>
          </div>
        </div>
      </div>

      {/* MOBILE DRAWER */}
      <AnimatePresence>
        {isDrawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDrawerOpen(false)}
              className="fixed inset-0 bg-black/40 z-[60] backdrop-blur-sm md:hidden"
            />

            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 left-0 bottom-0 w-[min(85vw,320px)] bg-white dark:bg-gray-950 z-[70] shadow-2xl flex flex-col md:hidden"
            >
              <div className="p-4 sm:p-5 border-b border-gray-200 dark:border-gray-800 flex justify-between items-center bg-gray-50 dark:bg-gray-900">
                <span className="font-black text-lg dark:text-white">
                  MENU
                </span>

                <button
                  type="button"
                  aria-label="Close menu"
                  onClick={() => setIsDrawerOpen(false)}
                  className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full"
                >
                  <XMarkIcon className="h-6 w-6 dark:text-white" />
                </button>
              </div>

              <div className="flex-grow min-h-0 overflow-y-auto overscroll-contain p-4">
                <Link
                  href="/babyecommerce/products?filter=hot-deals"
                  onClick={() => setIsDrawerOpen(false)}
                  className="flex items-center gap-3 p-3 rounded-xl bg-orange-50 dark:bg-orange-900/20 text-orange-600 font-bold mb-4"
                >
                  <FireIcon className="h-6 w-6" />
                  <span>Hot Deals</span>
                </Link>

                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-3 mb-2">
                  Shop Categories
                </p>

                {StoreCategory?.map((cat: IStoreCategory) => (
                  <Link
                    key={cat.id}
                    href={categoryHref(cat)}
                    onClick={() => setIsDrawerOpen(false)}
                    className="block p-3 text-base font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg"
                  >
                    {cat.displayName || cat.category?.name}
                  </Link>
                ))}
              </div>

              <div className="shrink-0 p-4 sm:p-5 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 space-y-3">
                {user ? (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full py-3 rounded-xl font-bold bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-white"
                  >
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    className="w-full py-3 rounded-xl font-bold text-white shadow-lg"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Login / Sign Up
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* CART */}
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
