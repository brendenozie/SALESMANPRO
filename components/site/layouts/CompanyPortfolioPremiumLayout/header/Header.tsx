"use client";

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronRightIcon,
  UserIcon,
  Bars3Icon,
  XMarkIcon,
  ArrowRightIcon,
  ArrowRightOnRectangleIcon,
} from '@heroicons/react/24/outline';
import { useRouter } from 'next/navigation';
import { useStateContext } from '@/contexts/ContextProvider';
import { useStoreContext } from '@/contexts/StoreContext';
import { useSession, signOut } from 'next-auth/react';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';
import { EditableElement } from '@/components/site/EditableElement';

const navLinks = [
  { name: "About", path: "/companyprofile/about" },
  { name: "Services", path: "/companyprofile/services" },
  // { name: "How We Work", path: "/companyprofile/how-we-work" },
  // { name: "Industries", path: "/companyprofile/industries" },
  { name: "Contact", path: "/companyprofile/contact" },
];

const defaultTickerItems = [
  "GOLD PURCHASING",
  "COPPER CATHODE SUPPLY",
  "PRECIOUS METALS",
  "INDUSTRIAL METALS",
  "GLOBAL METALS TRADING",
  "METALS SOURCING & PROCUREMENT",
  "KENYA & INTERNATIONAL MARKETS",
  "TRUSTED TRADE PARTNERSHIPS",
];

export default function Navbar() {
  const { cart } = useStateContext();
  const { storeFormData } = useStoreContext();
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user as { role?: string; name?: string } | undefined;

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const {
    slug,
    name,
    tagline,
    logoUrl,
    themeSettings = {},
  } = storeFormData || {};

  // Warm Gold / Amber Signature Accent matching reference
  const systemAccent = themeSettings?.primaryColor || '#EAB308';

  const handleGoogleSignIn = useCallback(() => {
    const authUrl = new URL('https://auth.salesmanpro.store/signin');
    authUrl.searchParams.set('callbackUrl', window.location.origin);
    window.location.href = authUrl.toString();
  }, []);

  const handleUserAction = useCallback(() => {
    if (!user) return handleGoogleSignIn();
    user.role?.toLowerCase() === 'admin'
      ? router.push('/dashboards')
      : router.push('/companyprofile/profile');
  }, [user, router, handleGoogleSignIn]);

  useEffect(() => {
    let ticking = false;
    let lastScrolled = false;
    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const isScrolled = window.scrollY > 20;
          if (isScrolled !== lastScrolled) {
            lastScrolled = isScrolled;
            setScrolled(isScrolled);
          }
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const dynamicNavLinks = useMemo(() => {
    const storeParam = slug || 'auruj';
    return navLinks.map((link) => ({
      id: link.name,
      label: link.name,
      href: `${link.path}?store=${storeParam}`,
    }));
  }, [slug]);

  const partnerHref = `/companyprofile/contact?store=${slug || 'aurum'}`;

  return (
    <header className="w-full font-sans sticky top-0 z-50 select-none">
      {/* 1. MAIN PITCH-BLACK NAVIGATION BAR */}
      <nav
        className={`w-full transition-all duration-300 ${scrolled
            ? 'bg-[#050505]/95 backdrop-blur-md shadow-[0_10px_30px_rgba(0,0,0,0.85)]'
            : 'bg-[#050505]'
          }`}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 h-20 lg:h-[88px] flex items-center justify-between gap-4">

          {/* BRAND LOGO & WORDMARK */}
          <Link
            href={`/?store=${slug || 'aurum'}`}
            className="flex items-center gap-3 group shrink-0 min-w-0"
          >
            {logoUrl ? (
              <div className="relative w-10 h-10 sm:w-12 sm:h-12 shrink-0 overflow-hidden transition-transform duration-300 group-hover:scale-105">
                <Image
                  decoding="async"
                  src={logoUrl}
                  alt={name || 'aurum'}
                  fill
                  priority
                  sizes="48px"
                  className="object-contain"
                />
              </div>
            ) : (
              /* Fallback Stylized Brand Mark matching reference */
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center font-black text-black text-lg tracking-tighter shadow-md transition-transform duration-300 group-hover:scale-105"
                  style={{ backgroundColor: systemAccent }}
                >
                  OB
                </div>
              </div>
            )}

            <div className="flex flex-col justify-center min-w-0">
              <span className="text-base sm:text-xl font-extrabold tracking-tight text-white leading-none group-hover:text-zinc-200 transition-colors truncate">
                {name || 'aurum'}
              </span>
              {tagline && (
                <span className="hidden sm:block text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-400 mt-1 truncate">
                  {tagline}
                </span>
              )}
            </div>
          </Link>

          {/* CENTER/RIGHT DESKTOP LINKS */}
          <div className="hidden lg:flex items-center gap-7 xl:gap-9 ml-auto mr-4">
            {dynamicNavLinks.map((link) => (
              <Link
                key={link.id}
                href={link.href}
                className="relative py-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-zinc-400 hover:text-white transition-colors group"
              >
                {link.label}
                <span
                  className="absolute bottom-0 left-0 w-0 h-[2px] transition-all duration-300 group-hover:w-full"
                  style={{ backgroundColor: systemAccent }}
                />
              </Link>
            ))}
          </div>

          {/* RIGHT ACTION CLUSTER */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            {/* Search Trigger */}
            <StoreHeaderSearch
              variant="button"
              className="p-2 text-zinc-400 hover:text-white transition-colors rounded-md hover:bg-zinc-900"
            />

            {/* Optional Subtle Auth Link on Desktop */}
            <div className="hidden xl:block">
              {user ? (
                <button
                  onClick={handleUserAction}
                  className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-zinc-400 hover:text-white px-2.5 py-2 rounded transition-colors"
                >
                  <UserIcon className="w-3.5 h-3.5" style={{ color: systemAccent }} />
                  <span className="max-w-[100px] truncate">{user.name || 'Portal'}</span>
                </button>
              ) : (
                <button
                  onClick={handleGoogleSignIn}
                  className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 hover:text-white px-2 py-2 transition-colors"
                >
                  Login
                </button>
              )}
            </div>

            {/* SIGNATURE AMBER-GOLD CTA BUTTON (Desktop & Tablet) */}
            <Link
              href={partnerHref}
              style={{ backgroundColor: systemAccent }}
              className="hidden sm:inline-flex items-center gap-2.5 px-5 lg:px-7 py-3 lg:py-3.5 rounded-[4px] text-[#0A0A0A] font-mono font-bold text-[11px] lg:text-xs uppercase tracking-[0.16em] hover:brightness-110 active:scale-[0.98] transition-all shadow-lg group"
            >
              <span>Partner With Us</span>
              <ArrowRightIcon className="w-3.5 h-3.5 stroke-[2.5] transition-transform duration-200 group-hover:translate-x-1" />
            </Link>

            {/* MOBILE MENU TRIGGER */}
            <button
              onClick={() => setIsMenuOpen(true)}
              aria-label="Open Navigation Menu"
              className="lg:hidden p-2 text-zinc-300 hover:text-white hover:bg-zinc-900 rounded-md transition-colors"
            >
              <Bars3Icon className="w-6 h-6" />
            </button>
          </div>
        </div>
      </nav>

      {/* 2. SIGNATURE AMBER-GOLD CONTINUOUS MARQUEE TICKER STRIP */}
      <div
        style={{ backgroundColor: systemAccent }}
        className="w-full overflow-hidden py-2 sm:py-2.5 text-[#0A0A0A] border-y border-black/10 relative group"
      >
        <div className="flex w-max animate-marquee group-hover:[animation-play-state:paused]">
          {/* Duplicated track for seamless infinite loop */}
          {[...defaultTickerItems, ...defaultTickerItems].map((item, idx) => {
            const tickerIndex = idx % defaultTickerItems.length;
            return (
              <div key={idx} className="flex items-center shrink-0">
                <EditableElement
                  targetId={`company-portfolio.home.header.ticker${tickerIndex}`}
                  componentKey="Header"
                  elementKey={`ticker${tickerIndex}`}
                  label={`Ticker Item #${tickerIndex + 1}`}
                  type="text"
                  defaultValue={item}
                  inline
                >
                  {(val) => (
                    <span className="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.22em] px-4 sm:px-6">
                      {val}
                    </span>
                  )}
                </EditableElement>
                <span className="w-1.5 h-1.5 rounded-full bg-black/40 shrink-0" />
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. MOBILE SLIDE-OVER DRAWER */}
      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMenuOpen(false)}
              className="fixed inset-0 bg-black/85 backdrop-blur-sm lg:hidden z-[60]"
            />

            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 240 }}
              className="fixed right-0 top-0 h-full w-[85%] max-w-sm bg-[#050505] border-l border-zinc-800/80 z-[70] shadow-2xl flex flex-col justify-between"
            >
              {/* Drawer Header */}
              <div>
                <div className="px-6 h-20 flex justify-between items-center border-b border-zinc-900">
                  <span className="text-base font-extrabold tracking-tight text-white truncate">
                    {name || 'Aurum'}
                  </span>
                  <button
                    onClick={() => setIsMenuOpen(false)}
                    aria-label="Close Menu"
                    className="p-2 text-zinc-400 hover:text-white bg-zinc-900/70 rounded-md transition-colors"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>

                {/* Drawer Navigation Links */}
                <div className="py-6 px-4 space-y-1.5">
                  {dynamicNavLinks.map((link, idx) => (
                    <Link
                      key={link.id}
                      href={link.href}
                      onClick={() => setIsMenuOpen(false)}
                      className="flex items-center justify-between px-4 py-3.5 rounded-md hover:bg-zinc-900/80 transition-colors group"
                    >
                      <motion.span
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.04 }}
                        className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-300 group-hover:text-white"
                      >
                        {link.label}
                      </motion.span>
                      <ChevronRightIcon
                        className="w-4 h-4 text-zinc-600 group-hover:translate-x-0.5 transition-all"
                        style={{ color: systemAccent }}
                      />
                    </Link>
                  ))}
                </div>
              </div>

              {/* Drawer Bottom Actions */}
              <div className="p-6 border-t border-zinc-900 bg-zinc-950/60 space-y-3">
                <Link
                  href={partnerHref}
                  onClick={() => setIsMenuOpen(false)}
                  style={{ backgroundColor: systemAccent }}
                  className="flex items-center justify-center gap-2 w-full py-3.5 rounded-[4px] text-[#0A0A0A] font-mono font-bold text-xs uppercase tracking-[0.16em] shadow-md"
                >
                  <span>Partner With Us</span>
                  <ArrowRightIcon className="w-4 h-4 stroke-[2.5]" />
                </Link>

                {user ? (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      onClick={() => {
                        setIsMenuOpen(false);
                        handleUserAction();
                      }}
                      className="flex items-center justify-center gap-2 border border-zinc-800 bg-zinc-900/60 py-2.5 rounded-[4px] text-zinc-200 font-mono text-[11px] uppercase tracking-wider"
                    >
                      <UserIcon className="w-3.5 h-3.5" style={{ color: systemAccent }} />
                      <span className="truncate">{user.name || 'Account'}</span>
                    </button>
                    <button
                      onClick={() => {
                        const returnTo = window.location.origin;
                        signOut({
                          redirect: true,
                          callbackUrl: `/logout?returnTo=${encodeURIComponent(returnTo)}`,
                        });
                      }}
                      className="flex items-center justify-center gap-2 border border-red-950/60 bg-red-950/20 py-2.5 rounded-[4px] text-red-400 font-mono text-[11px] uppercase tracking-wider"
                    >
                      <ArrowRightOnRectangleIcon className="w-3.5 h-3.5" />
                      <span>Logout</span>
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      handleGoogleSignIn();
                    }}
                    className="w-full py-2.5 border border-zinc-800 hover:border-zinc-700 rounded-[4px] text-zinc-300 hover:text-white font-mono text-[11px] uppercase tracking-widest transition-colors"
                  >
                    Client Login
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Marquee Keyframes */}
      <style jsx>{`
        @keyframes marquee {
          0% {
            transform: translateX(0%);
          }
          100% {
            transform: translateX(-50%);
          }
        }
        .animate-marquee {
          animation: marquee 32s linear infinite;
        }
      `}</style>
    </header>
  );
}