'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronRightIcon,
  UserIcon,
  PhoneIcon,
  ArrowRightOnRectangleIcon,
  Bars3Icon,
  XMarkIcon,
  EnvelopeIcon,
} from '@heroicons/react/24/outline';
import { useRouter } from 'next/navigation';
import { useStoreContext } from '@/contexts/StoreContext';
import { useSession, signOut } from 'next-auth/react';
import StoreHeaderSearch from '@/components/search/StoreHeaderSearch';
import { EditableElement } from '@/contexts/EditableContentContext';
import { useStoreUrl } from '@/components/site/services/useServiceBooking';

const imageLoader = ({ src, width, quality }: { src: string; width: number; quality?: number }) => 
  `${src}?w=${width}&q=${quality || 75}`;

// Every entry is a page that exists.
const navLinks = [
  { name: "Home", path: "/" },
  { name: "Services", path: "/logistics/services" },
  { name: "Book", path: "/logistics/book" },
  { name: "Track", path: "/logistics/trackorder" },
  { name: "About", path: "/logistics/about" },
  { name: "Blog", path: "/logistics/blog" },
  { name: "Contact Us", path: "/logistics/contact" },
];

export default function Navbar() {
  const { storeFormData } = useStoreContext();
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user as { role?: string; name?: string } | undefined;

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const storeUrl = useStoreUrl();
  const { slug, name, tagline, logoUrl, socialLinks = [], themeSettings = {} } = storeFormData || {};
  const { contactPhone, contactEmail } = (storeFormData || {}) as any;
  const primaryColor = themeSettings?.primaryColor || '#f7941d';

  /* =========================
     AUTH & SCROLL LOGIC
  ========================== */
  const handleGoogleSignIn = useCallback(() => {
    const authUrl = new URL('https://auth.salesmanpro.store/signin');
    authUrl.searchParams.set('callbackUrl', window.location.origin);
    window.location.href = authUrl.toString();
  }, []);

  const handleUserAction = useCallback(() => {
    if (!user) return handleGoogleSignIn();
    user.role?.toLowerCase() === 'admin' ? router.push('/dashboards') : router.push(storeUrl('/logistics/profile'));
  }, [user, router, handleGoogleSignIn, storeUrl]);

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
    return navLinks.map((link) => ({ id: link.name, label: link.name, href: storeUrl(link.path) }));
  }, [storeUrl]);

  return (
    <header className={`w-full font-sans sticky top-0 z-50 bg-white dark:bg-slate-950 transition-all ${scrolled ? 'shadow-lg' : ''}`}>
      {/* 1. TOP BAR (DESKTOP) */}
      <div className="bg-[#111111] text-white text-[12px] py-2.5 px-6 hidden lg:block border-b border-white/5">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-6">
            {contactPhone && <a href={`tel:${contactPhone}`} className="flex items-center gap-2 group">
              <PhoneIcon className="text-orange-500 h-3.5 w-3.5" />
              <span className="font-medium text-gray-400">Call: <span className="text-white group-hover:text-orange-500 transition-colors">{contactPhone}</span></span>
            </a>}
            {contactPhone && contactEmail && <div className="h-3 w-[1px] bg-gray-700" />}
            {contactEmail && <a href={`mailto:${contactEmail}`} className="flex items-center gap-2 group">
              <EnvelopeIcon className="text-orange-500 h-3.5 w-3.5" />
              <span className="font-medium text-gray-400">Email: <span className="text-white group-hover:text-orange-500 transition-colors">{contactEmail}</span></span>
            </a>}
          </div>

          <div className="flex items-center gap-5">
            <div className="flex items-center gap-3.5">
              {socialLinks.map((s: any) => (
                <a key={s.channel} href={s.url} target="_blank" rel="noreferrer" className="text-gray-400 hover:text-orange-500 transition-colors uppercase font-bold text-[10px]">
                  {s.channel}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 2. MAIN NAVIGATION */}
      <nav className="bg-white dark:bg-slate-900 border-b border-gray-100 dark:border-slate-800 h-20 lg:h-24 w-full">
        <div className="flex items-stretch justify-between h-full w-full">
          
          {/* SLANTED BRANDING BOX - Fixed for responsive shrinking */}
          <Link
            href={storeUrl('/')}
            className="relative flex items-center bg-gradient-to-r from-[#f7941d] to-[#e07d10] pl-4 pr-10 sm:pl-6 sm:pr-16 lg:pl-8 lg:pr-14 xl:pl-10 xl:pr-24 text-white shrink min-w-0 max-w-[75%] md:max-w-[50%] lg:max-w-none group overflow-hidden transition-all duration-500 ease-in-out select-none"
            style={{ clipPath: 'polygon(0 0, 100% 0, 85% 100%, 0% 100%)' }}
          >
            {/* Premium Hover Glow Effect */}
            <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-out" />

            {/* Animated Bottom Accent Line */}
            <div className="absolute bottom-0 left-0 h-[4px] w-0 bg-white group-hover:w-[75%] transition-all duration-500 ease-in-out" />

            <div className="flex items-center gap-2 sm:gap-4 lg:gap-5 relative z-10 transform group-hover:scale-[1.01] transition-transform duration-300 min-w-0 shrink">
              
              {/* Logo Icon Container */}
              {logoUrl && (
                <div className="relative w-10 h-8 sm:w-20 sm:h-12 md:w-28 md:h-14 lg:w-32 lg:h-16 shrink-0 filter drop-shadow-md transition-transform duration-300 group-hover:rotate-[-2deg]">
                  <Image decoding="async" 
                    src={logoUrl} 
                    alt={name || 'Logo'} 
                    fill 
                    priority
                    sizes="(max-width: 640px) 40px, (max-width: 768px) 80px, (max-width: 1024px) 112px, 128px" 
                    className="object-contain" 
                  />
                </div>
              )}

              {/* Typography Stack */}
              <div className="flex flex-col justify-center border-l border-white/20 pl-2 sm:pl-4 py-1 min-w-0">
                <span className="text-sm sm:text-lg xl:text-2xl font-extrabold italic tracking-tight uppercase leading-none drop-shadow-sm truncate block">
                  {name || 'Transportation'}
                </span>
                <span className="text-[8px] sm:text-[9px] lg:text-[10px] font-black uppercase text-orange-100 mt-1 block leading-none tracking-wider max-w-[12ch] sm:max-w-[28ch] truncate">
                  <EditableElement targetId="global.header.tagline" componentKey="Header" elementKey="tagline" label="Header Tagline" defaultValue={tagline || 'Logistics & Delivery'} inline>
                    {(val) => <>{val || tagline || 'Logistics & Delivery'}</>}
                  </EditableElement>
                </span>
              </div>
            </div>
          </Link>

          {/* DESKTOP NAV LINKS */}
          <div className="hidden lg:flex items-center flex-grow justify-center px-2 xl:px-4">
            <ul className="flex items-center gap-4 xl:gap-7">
              {dynamicNavLinks.map((link) => (
                <li key={link.id}>
                  <Link href={link.href} className="text-[13px] whitespace-nowrap font-extrabold uppercase tracking-tight text-slate-800 dark:text-white hover:text-orange-500 transition-colors flex items-center gap-0.5">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* ACTION ICONS */}
          <div className="flex items-center justify-end gap-2 sm:gap-5 px-4 sm:px-6 shrink-0">
            <StoreHeaderSearch
              variant="button"
              className="p-1 text-gray-500 dark:text-slate-400 hover:text-orange-500 transition-colors"
            />
            
            <div className="h-6 w-[1px] bg-gray-200 dark:bg-slate-700 hidden sm:block" />

            <div className="hidden lg:block">
              {user ? (
                <button type="button" onClick={handleUserAction} aria-label="My shipments"><UserIcon className="w-6 h-6 text-gray-800 dark:text-white hover:text-orange-500 transition-colors" /></button>
              ) : (
                <button onClick={handleGoogleSignIn} className="text-[11px] font-black uppercase border-2 border-slate-900 dark:border-white px-5 py-2 hover:bg-slate-900 hover:text-white dark:hover:bg-white dark:hover:text-slate-900 transition-all tracking-widest">
                  Login
                </button>
              )}
            </div>

            <button aria-label="Open menu" onClick={() => setIsMenuOpen(true)} className="lg:hidden p-2 text-slate-900 dark:text-white hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg">
              <Bars3Icon className="w-7 h-7" />
            </button>
          </div>
        </div>
      </nav>

      {/* 3. MOBILE DRAWER */}
      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsMenuOpen(false)} className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm lg:hidden z-[50]" />
            <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 28, stiffness: 200 }} className="fixed right-0 top-0 h-full w-[85%] max-w-xs bg-white dark:bg-slate-900 z-[60] shadow-2xl flex flex-col">
              
              <div className="p-6 flex justify-between items-center bg-slate-50 dark:bg-slate-800/60 border-b">
                <div className="flex flex-col">
                  <span className="text-xl font-black italic text-orange-500 uppercase leading-none truncate max-w-[180px]">{name}</span>
                  <span className="text-[9px] font-bold text-slate-400 tracking-widest">MENU</span>
                </div>
                <button aria-label="Close menu" onClick={() => setIsMenuOpen(false)} className="p-2 hover:rotate-90 transition-transform">
                  <XMarkIcon className="w-6 h-6 text-slate-400" />
                </button>
              </div>

              <div className="flex-grow overflow-y-auto py-2">
                {dynamicNavLinks.map((link, idx) => (
                  <Link key={link.id} href={link.href} onClick={() => setIsMenuOpen(false)} className="flex items-center justify-between px-8 py-4.5 border-b border-gray-50 dark:border-slate-800 active:bg-orange-50 transition-colors">
                    <motion.span initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.04 }} className="text-sm font-bold uppercase tracking-tight text-slate-700 dark:text-slate-300">
                      {link.label}
                    </motion.span>
                    <ChevronRightIcon className="w-4 h-4 text-orange-500" />
                  </Link>
                ))}
              </div>

              <div className="p-8 bg-[#111111] text-white space-y-5">
                {user ? (
                  <div className="space-y-4">
                    <button onClick={handleUserAction} className="flex items-center gap-3 text-orange-500 text-sm font-black uppercase">
                      <UserIcon className="w-5 h-5" /> Account Profile
                    </button>
                    <button onClick={()=> {
                        const returnTo = window.location.origin;

                        signOut({
                          redirect: true,
                          callbackUrl: `/logout?returnTo=${encodeURIComponent(returnTo)}`,
                        });
                      }} 
                      className="flex items-center gap-3 text-red-400 text-sm font-black uppercase">
                      <ArrowRightOnRectangleIcon className="w-5 h-5" /> Sign Out
                    </button>
                  </div>
                ) : (
                  <button onClick={handleGoogleSignIn} className="w-full bg-orange-500 hover:bg-orange-600 py-4 font-black uppercase text-sm tracking-tighter transition-colors">
                    Access Portal
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}