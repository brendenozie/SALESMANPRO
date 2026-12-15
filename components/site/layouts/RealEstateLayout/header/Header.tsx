"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bars3BottomRightIcon,
  XMarkIcon,
  PhoneIcon,
  EnvelopeIcon,
  ArrowRightOnRectangleIcon,
  UserCircleIcon,
  HomeModernIcon,
  BuildingOffice2Icon,
  UserGroupIcon,
  InformationCircleIcon,
  NewspaperIcon,
  ChatBubbleLeftRightIcon,
  CalendarDaysIcon,
  ChevronRightIcon,
  SunIcon,
  MoonIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/contexts/EditableContentContext";
import { useRouter, usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import StoreHeaderSearch from "@/components/search/StoreHeaderSearch";

const defaultStoreData = {
  name: "DreamNest Realty",
  slug: "dreamnest",
  logoUrl: "/logos/dreamnest-logo.png",
  contactPhone: "+254 712 345 678",
  contactEmail: "info@dreamnest.com",
  socialLinks: [
    { channel: "facebook", url: "https://facebook.com/dreamnestrealty" },
    { channel: "twitter", url: "https://twitter.com/dreamnestrealty" },
    { channel: "instagram", url: "https://instagram.com/dreamnestrealty" },
  ],
  themeSettings: {
    primaryColor: "#10B981",
    secondaryColor: "#F59E0B",
  },
};

const navItems = [
  { label: "Home", path: "/", icon: HomeModernIcon },
  { label: "Listings", path: "/realestate/listings", icon: BuildingOffice2Icon },
  { label: "Agents", path: "/#agents", icon: UserGroupIcon },
  { label: "About", path: "/realestate/about", icon: InformationCircleIcon },
  { label: "Blog", path: "/realestate/blog", icon: NewspaperIcon },
  { label: "Contact", path: "/realestate/contact", icon: ChatBubbleLeftRightIcon },
];

export default function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const { storeFormData } = useStoreContext();

  const {
    name,
    logoUrl,
    contactPhone,
    contactEmail,
    socialLinks,
    themeSettings,
  } = { ...defaultStoreData, ...storeFormData };

  const primaryColor = themeSettings?.primaryColor || "#10B981";
  const { data: session } = useSession();
  const user = session?.user as { role?: string; name?: string; email?: string } | undefined;

  const [mobileMenu, setMobileMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  const isHomePage = pathname === "/";
  const isHeroOverlay = isHomePage && !scrolled;

  // Initialize & synchronize Light/Dark mode
  useEffect(() => {
    setMounted(true);
    const savedTheme = localStorage.getItem("theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const shouldBeDark = savedTheme ? savedTheme === "dark" : prefersDark;
    setIsDark(shouldBeDark);
    document.documentElement.classList.toggle("dark", shouldBeDark);
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    localStorage.setItem("theme", nextDark ? "dark" : "light");
  };

  // Scroll listener
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock body scroll & handle Escape key when mobile drawer is open
  useEffect(() => {
    document.body.style.overflow = mobileMenu ? "hidden" : "";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileMenu) setMobileMenu(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenu]);

  const handleGoogleSignIn = () => {
    const authUrl = new URL("https://auth.salesmanpro.store/signin");
    authUrl.searchParams.set("callbackUrl", window.location.origin);
    window.location.href = authUrl.toString();
  };

  const handleGoogleSignUp = () => {
    const authUrl = new URL("https://auth.salesmanpro.store/signup");
    authUrl.searchParams.set("callbackUrl", window.location.origin);
    window.location.href = authUrl.toString();
  };

  const handleUserAction = () => {
    setMobileMenu(false);
    if (!user) return handleGoogleSignIn();
    if (user.role?.toLowerCase() === "admin") {
      router.push("/dashboards");
    } else {
      router.push("/realestate/profile");
    }
  };

  const handleSignOut = () => {
    setMobileMenu(false);
    const returnTo = window.location.origin;
    signOut({
      redirect: true,
      callbackUrl: `/logout?returnTo=${encodeURIComponent(returnTo)}`,
    });
  };

  const handleNavigate = (path: string) => {
    setMobileMenu(false);
    router.push(path);
  };

  const isNavItemActive = (path: string) => {
    if (path === "/") return pathname === "/";
    if (path.startsWith("/#")) return false;
    return pathname === path || pathname?.startsWith(`${path}/`);
  };

  return (
    <header
      className={`${
        isHomePage ? "fixed" : "sticky"
      } top-0 left-0 right-0 z-50 w-full transition-all duration-300 ${
        isHeroOverlay
          ? "bg-white/80 dark:bg-zinc-950/75 backdrop-blur-xl border-b border-zinc-200/70 dark:border-white/10 text-zinc-900 dark:text-white"
          : "bg-white/95 dark:bg-zinc-950/95 backdrop-blur-2xl border-b border-zinc-200 dark:border-zinc-800/90 text-zinc-900 dark:text-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.35)]"
      }`}
    >
      {/* Top Utility Strip (Collapses smoothly on scroll) */}
      <div
        className={`hidden md:block overflow-hidden transition-all duration-300 border-b ${
          scrolled
            ? "max-h-0 opacity-0 border-transparent"
            : "max-h-10 opacity-100 border-zinc-200/70 dark:border-white/10 bg-zinc-50/90 dark:bg-zinc-900/70 text-zinc-600 dark:text-zinc-300"
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 h-9 flex items-center justify-between text-xs">
          <div className="flex items-center gap-6">
            {contactPhone && (
              <a
                href={`tel:${contactPhone}`}
                className="inline-flex items-center gap-1.5 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors font-medium"
              >
                <PhoneIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{contactPhone}</span>
              </a>
            )}
            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                className="inline-flex items-center gap-1.5 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors font-medium"
              >
                <EnvelopeIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{contactEmail}</span>
              </a>
            )}
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/realestate/contact"
              className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors"
            >
              <CalendarDaysIcon className="w-3.5 h-3.5" />
              <span>Book a Private Viewing</span>
            </Link>

            {socialLinks && socialLinks.length > 0 && (
              <div className="flex items-center gap-2 pl-4 border-l border-zinc-200 dark:border-white/10">
                {socialLinks.map((link: { channel: string; url: string }) => (
                  <Link
                    key={link.channel}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={link.channel}
                    className="px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize text-zinc-500 dark:text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-zinc-200/60 dark:hover:bg-white/10 transition-colors"
                  >
                    {link.channel}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Navigation Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 md:h-[76px] flex items-center justify-between gap-3">
        {/* Brand Logo */}
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35 }}
          className="shrink-0"
        >
          <Link href="/" className="flex items-center gap-2.5 group focus:outline-none">
            {logoUrl ? (
              <Image
                decoding="async"
                src={logoUrl}
                alt={name}
                width={160}
                height={48}
                className="object-contain h-9 sm:h-10 md:h-11 w-auto transition-transform duration-300 group-hover:scale-[1.02]"
                priority
              />
            ) : (
              <EditableElement
                targetId="header.storeName"
                componentKey="Header"
                elementKey="storeName"
                label="Store / Brand Name"
                defaultValue={name}
                inline
              >
                {(val) => (
                  <span className="flex items-center gap-2 text-lg sm:text-xl md:text-2xl font-black tracking-tight text-zinc-900 dark:text-white transition-colors">
                    <span
                      style={{ backgroundColor: primaryColor }}
                      className="w-2.5 h-2.5 rounded-full inline-block"
                    />
                    {val}
                  </span>
                )}
              </EditableElement>
            )}
          </Link>
        </motion.div>

        {/* Desktop Pill Navigation with Animated Active Pill */}
        <nav
          className="hidden lg:flex items-center gap-1 p-1.5 rounded-full bg-zinc-100/90 dark:bg-white/[0.06] border border-zinc-200/80 dark:border-white/10 transition-all duration-300"
          aria-label="Main Navigation"
        >
          {navItems.map((item, idx) => {
            const active = isNavItemActive(item.path);
            return (
              <EditableElement
                key={item.label}
                targetId={`header.nav.${idx}.label`}
                componentKey="Header"
                elementKey={`nav.${idx}.label`}
                label={`Nav ${item.label}`}
                defaultValue={item.label}
                inline
              >
                {(val) => (
                  <Link
                    href={item.path}
                    className={`relative px-4 py-1.5 rounded-full text-sm font-semibold tracking-wide transition-colors duration-200 ${
                      active
                        ? "text-zinc-950 dark:text-zinc-950 font-bold"
                        : "text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="header-active-pill"
                        transition={{ type: "spring", stiffness: 380, damping: 32 }}
                        style={{ backgroundColor: primaryColor }}
                        className="absolute inset-0 rounded-full shadow-sm -z-10"
                      />
                    )}
                    <span className="relative z-10">{val}</span>
                  </Link>
                )}
              </EditableElement>
            );
          })}
        </nav>

        {/* Right Actions Cluster */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Quick Call Button on Mobile */}
          {contactPhone && (
            <a
              href={`tel:${contactPhone}`}
              aria-label="Call agency"
              className="sm:hidden p-2.5 rounded-full bg-zinc-100 dark:bg-white/10 text-emerald-600 dark:text-emerald-400 border border-zinc-200 dark:border-white/15 hover:border-emerald-500 transition-colors"
            >
              <PhoneIcon className="w-5 h-5" />
            </a>
          )}

          {/* Search Modal Trigger */}
          <StoreHeaderSearch
            variant="button"
            buttonClassName="p-2.5 rounded-full bg-zinc-100 dark:bg-white/10 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-white/15 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
            iconClassName="w-5 h-5"
            placeholder="Search listings, neighborhoods..."
          />

          {/* Light / Dark Mode Switcher */}
          {mounted && (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="p-2.5 rounded-full bg-zinc-100 dark:bg-white/10 text-zinc-700 dark:text-amber-300 border border-zinc-200 dark:border-white/15 hover:border-emerald-500 transition-all cursor-pointer active:scale-95"
            >
              {isDark ? (
                <SunIcon className="w-5 h-5" />
              ) : (
                <MoonIcon className="w-5 h-5" />
              )}
            </button>
          )}

          {/* Desktop Auth / Profile Actions */}
          <div className="hidden sm:flex items-center gap-2">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={handleUserAction}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold bg-zinc-100 dark:bg-white/10 text-zinc-900 dark:text-white border border-zinc-200 dark:border-white/15 hover:bg-zinc-200/80 dark:hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <UserCircleIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="max-w-[120px] truncate">{user.name || "Profile"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Logout"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                >
                  <ArrowRightOnRectangleIcon className="w-4 h-4" />
                  <span className="hidden xl:inline">Logout</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="px-4 py-2 rounded-full text-sm font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={handleGoogleSignUp}
                  style={{ backgroundColor: primaryColor }}
                  className="px-5 py-2 rounded-full text-sm font-extrabold text-zinc-950 shadow-sm hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
                >
                  Get Started
                </button>
              </>
            )}
          </div>

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            aria-label={mobileMenu ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenu}
            onClick={() => setMobileMenu((prev) => !prev)}
            className="lg:hidden p-2.5 rounded-full bg-zinc-100 dark:bg-white/10 text-zinc-800 dark:text-zinc-100 border border-zinc-200 dark:border-white/15 hover:border-emerald-500 transition-colors cursor-pointer"
          >
            {mobileMenu ? (
              <XMarkIcon className="w-5 h-5" />
            ) : (
              <Bars3BottomRightIcon className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenu && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenu(false)}
              className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs z-40 lg:hidden"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 340 }}
              aria-label="Mobile Navigation"
              className="fixed inset-y-0 right-0 w-[86vw] max-w-sm bg-white dark:bg-zinc-950 border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col z-50 lg:hidden text-zinc-900 dark:text-white"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-100 dark:border-zinc-800">
                <div className="flex items-center gap-2.5">
                  <span
                    style={{ backgroundColor: primaryColor }}
                    className="w-2.5 h-2.5 rounded-full"
                  />
                  <span className="text-base font-black tracking-tight">{name}</span>
                </div>
                <div className="flex items-center gap-2">
                  {mounted && (
                    <button
                      type="button"
                      onClick={toggleTheme}
                      aria-label="Toggle color theme"
                      className="p-2 rounded-full bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-amber-300"
                    >
                      {isDark ? <SunIcon className="w-4 h-4" /> : <MoonIcon className="w-4 h-4" />}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Close navigation drawer"
                    onClick={() => setMobileMenu(false)}
                    className="p-2 rounded-full bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Drawer Scrollable Body */}
              <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6">
                <nav className="flex flex-col gap-1.5">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = isNavItemActive(item.path);
                    return (
                      <Link
                        key={item.label}
                        href={item.path}
                        onClick={() => setMobileMenu(false)}
                        className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl text-sm font-semibold transition-all ${
                          active
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold"
                            : "text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon
                            className={`w-5 h-5 ${
                              active
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-zinc-400 dark:text-zinc-500"
                            }`}
                          />
                          <span>{item.label}</span>
                        </span>
                        <ChevronRightIcon className="w-4 h-4 opacity-40" />
                      </Link>
                    );
                  })}
                </nav>

                {/* Private Consultation Card */}
                <div className="p-4 rounded-2xl bg-emerald-50/90 dark:bg-zinc-900 text-zinc-900 dark:text-white border border-emerald-200/80 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    <SparklesIcon className="w-4 h-4" />
                    <span>Private Consultations</span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    Schedule an in-person or virtual property tour with our senior advisors.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleNavigate("/realestate/contact")}
                    style={{ backgroundColor: primaryColor }}
                    className="w-full py-2.5 px-4 rounded-xl text-zinc-950 text-xs font-extrabold hover:brightness-105 transition-all cursor-pointer"
                  >
                    Schedule a Viewing
                  </button>
                </div>

                {/* Direct Contact Desk */}
                {(contactPhone || contactEmail) && (
                  <div className="space-y-2">
                    <p className="px-1 text-[11px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                      Direct Desk
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {contactPhone && (
                        <a
                          href={`tel:${contactPhone}`}
                          className="flex items-center gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                        >
                          <PhoneIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>{contactPhone}</span>
                        </a>
                      )}
                      {contactEmail && (
                        <a
                          href={`mailto:${contactEmail}`}
                          className="flex items-center gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                        >
                          <EnvelopeIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span className="truncate">{contactEmail}</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Drawer Footer */}
              <div className="p-5 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/70 flex flex-col gap-2.5">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={handleUserAction}
                      className="w-full py-3 px-4 rounded-xl text-sm font-semibold bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white border border-zinc-200 dark:border-zinc-700 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <UserCircleIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>{user.name || "Profile"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ArrowRightOnRectangleIcon className="w-4 h-4" />
                      <span>Logout</span>
                    </button>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      className="py-3 px-4 rounded-xl text-sm font-semibold text-zinc-900 dark:text-white bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 cursor-pointer"
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={handleGoogleSignUp}
                      style={{ backgroundColor: primaryColor }}
                      className="py-3 px-4 rounded-xl text-sm font-extrabold text-zinc-950 shadow-sm cursor-pointer"
                    >
                      Get Started
                    </button>
                  </div>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}