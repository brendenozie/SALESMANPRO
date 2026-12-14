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
  BuildingOffice2Icon,
  KeyIcon,
  UserCircleIcon,
  ArrowRightOnRectangleIcon,
  ChevronDownIcon,
  WrenchScrewdriverIcon,
  CreditCardIcon,
  ChartBarSquareIcon,
  SunIcon,
  MoonIcon,
  ArrowUpRightIcon,
} from "@heroicons/react/24/outline";
import { SparklesIcon } from "@heroicons/react/24/solid";
import { useStoreContext } from "@/contexts/StoreContext";
import { useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import StoreHeaderSearch from "@/components/search/StoreHeaderSearch";

const defaultStoreData = {
  name: "DreamNest Management",
  slug: "dreamnest",
  logoUrl: "/logos/dreamnest-logo.png",
  contactPhone: "+254 712 345 678",
  contactEmail: "leasing@dreamnest.com",
  themeSettings: {
    primaryColor: "#10B981",
    secondaryColor: "#F59E0B",
  },
};

interface HeaderProps {
  /** Optional external theme control; syncs with documentElement `dark` class if omitted */
  theme?: "light" | "dark";
  onThemeToggle?: () => void;
}

export default function Header({ theme: controlledTheme, onThemeToggle }: HeaderProps) {
  const router = useRouter();
  const { storeFormData } = useStoreContext();
  const { data: session } = useSession();

  const {
    name,
    logoUrl,
    contactPhone,
    contactEmail,
    themeSettings,
  } = { ...defaultStoreData, ...storeFormData };

  const primaryColor = themeSettings?.primaryColor || "#10B981";
  const user = session?.user as { role?: string; name?: string; email?: string } | undefined;

  // --- Theme State ---
  const [internalDark, setInternalDark] = useState<boolean>(true);
  const isDark = controlledTheme ? controlledTheme === "dark" : internalDark;

  useEffect(() => {
    if (controlledTheme) return;
    const root = document.documentElement;
    if (root.classList.contains("dark")) {
      setInternalDark(true);
    } else if (root.classList.contains("light")) {
      setInternalDark(false);
    }
  }, [controlledTheme]);

  const handleToggleTheme = () => {
    if (onThemeToggle) {
      onThemeToggle();
      return;
    }
    setInternalDark((prev) => {
      const next = !prev;
      const root = document.documentElement;
      root.classList.toggle("dark", next);
      root.classList.toggle("light", !next);
      return next;
    });
  };

  // --- Navigation & UI States ---
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [portalDropdown, setPortalDropdown] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 24);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    document.body.style.overflow = mobileMenu ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenu]);

  const handleGoogleSignIn = (roleHint?: string) => {
    const authUrl = new URL("https://auth.salesmanpro.store/signin");
    authUrl.searchParams.set("callbackUrl", `${window.location.origin}`);
    if (roleHint) authUrl.searchParams.set("role", roleHint);
    window.location.href = authUrl.toString();
  };

  const handleGoogleSignUp = () => {
    const authUrl = new URL("https://auth.salesmanpro.store/signup");
    authUrl.searchParams.set("callbackUrl", `${window.location.origin}`);
    window.location.href = authUrl.toString();
  };

  const handleUserAction = () => {
    if (!user) return handleGoogleSignIn();
    if (user.role?.toLowerCase() === "admin") {
      router.push(`/dashboards`);
    } else {
      router.push(`/propertymanagement/profile`);
    }
  };

  const handleSignOut = () => {
    const returnTo = window.location.origin;
    signOut({
      redirect: true,
      callbackUrl: `/logout?returnTo=${encodeURIComponent(returnTo)}`,
    });
  };

  const navItems = [
    { label: "Properties", href: "/propertymanagement/#listings" },
    { label: "Management Services", href: "/propertymanagement/#services" },
    { label: "Our Agents", href: "/propertymanagement/#agents" },
    { label: "About", href: "/propertymanagement/#about" },
    { label: "Contact", href: "/propertymanagement/#contact" },
  ];

  return (
    <header
      className={`${
        isDark ? "dark" : ""
      } fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
        isScrolled
          ? "bg-white/90 dark:bg-gray-950/90 backdrop-blur-2xl shadow-[0_10px_35px_-10px_rgba(15,23,42,0.08)] dark:shadow-[0_10px_35px_-10px_rgba(0,0,0,0.75)] border-b border-slate-200/80 dark:border-white/10"
          : "bg-stone-50/75 dark:bg-gradient-to-b dark:from-gray-950/90 dark:via-gray-950/55 dark:to-transparent backdrop-blur-md dark:backdrop-blur-none border-b border-slate-200/50 dark:border-transparent"
      }`}
    >
      {/* UTILITY TOP BAR */}
      <div
        className={`hidden md:block border-b transition-colors duration-300 ${
          isScrolled
            ? "bg-slate-50/90 dark:bg-gray-900/80 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-gray-300"
            : "bg-white/60 dark:bg-black/35 border-slate-200/60 dark:border-white/10 text-slate-700 dark:text-gray-200"
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 py-1.5 flex items-center justify-between text-xs font-medium">
          <div className="flex items-center space-x-6">
            {contactPhone && (
              <a
                href={`tel:${contactPhone}`}
                className="flex items-center gap-1.5 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
              >
                <PhoneIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>24/7 Leasing & Support: {contactPhone}</span>
              </a>
            )}
            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                className="flex items-center gap-1.5 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
              >
                <EnvelopeIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{contactEmail}</span>
              </a>
            )}
          </div>

          <div className="flex items-center space-x-5">
            <Link
              href="/propertymanagement/#maintenance"
              className="flex items-center gap-1.5 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
            >
              <WrenchScrewdriverIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Maintenance Request</span>
            </Link>
            <span className="text-slate-300 dark:text-white/20">|</span>
            <Link
              href="/propertymanagement/#management-quote"
              className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
            >
              <SparklesIcon className="w-3.5 h-3.5" />
              <span>Free Rental Valuation</span>
            </Link>
          </div>
        </div>
      </div>

      {/* MAIN NAVIGATION BAR */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-18 sm:h-20 flex items-center justify-between gap-4">
        {/* BRAND LOGO */}
        <Link href="/" className="flex items-center gap-3 group shrink-0">
          {logoUrl ? (
            <div className="relative h-11 sm:h-12 w-32 sm:w-36 flex items-center">
              <Image
                decoding="async"
                src={logoUrl}
                alt={name}
                fill
                className="object-contain object-left"
                priority
              />
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white dark:text-gray-950 shadow-md transition-transform group-hover:scale-105"
                style={{ backgroundColor: primaryColor }}
              >
                <BuildingOffice2Icon className="w-6 h-6" />
              </div>
              <div className="flex flex-col">
                <span className="text-lg font-black tracking-tight leading-none text-slate-900 dark:text-white">
                  {name}
                </span>
                <span className="text-[10px] uppercase tracking-[0.2em] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">
                  Property Management
                </span>
              </div>
            </div>
          )}
        </Link>

        {/* DESKTOP NAVIGATION LINKS */}
        <nav
          aria-label="Primary Navigation"
          onMouseLeave={() => setHoveredNav(null)}
          className="hidden lg:flex items-center gap-1"
        >
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              onMouseEnter={() => setHoveredNav(item.label)}
              className="relative px-3.5 py-2 rounded-xl text-sm font-semibold tracking-wide text-slate-700 dark:text-gray-200 hover:text-emerald-700 dark:hover:text-white transition-colors"
            >
              {hoveredNav === item.label && (
                <motion.span
                  layoutId="headerNavPill"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-emerald-500/10 dark:bg-white/10 -z-10"
                />
              )}
              {item.label}
            </Link>
          ))}
        </nav>

        {/* RIGHT ACTIONS: THEME + SEARCH + PORTAL DROPDOWN / USER */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* LIGHT / DARK MODE TOGGLE */}
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
            title={`Switch to ${isDark ? "light" : "dark"} mode`}
            className="p-2.5 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.07] hover:bg-slate-100 dark:hover:bg-white/15 text-slate-700 dark:text-gray-200 backdrop-blur-md transition-all cursor-pointer"
          >
            {isDark ? (
              <SunIcon className="w-5 h-5 text-amber-400" />
            ) : (
              <MoonIcon className="w-5 h-5 text-emerald-600" />
            )}
          </button>

          {/* HEADER SEARCH TRIGGER */}
          <div className="hidden sm:block">
            <StoreHeaderSearch
              variant="button"
              className="p-2.5 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.07] hover:bg-slate-100 dark:hover:bg-white/15 text-slate-700 dark:text-gray-200 backdrop-blur-md transition-all"
            />
          </div>

          {user ? (
            <div className="hidden md:flex items-center gap-2">
              <button
                type="button"
                onClick={handleUserAction}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-bold border border-slate-200/90 dark:border-white/15 bg-white/90 dark:bg-white/[0.08] text-slate-900 dark:text-white hover:border-emerald-500 dark:hover:border-emerald-400 backdrop-blur-md transition-all cursor-pointer"
              >
                <UserCircleIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <span className="max-w-[120px] truncate">{user.name || "Dashboard"}</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                title="Logout"
                aria-label="Logout"
                className="p-2.5 rounded-xl border border-rose-200/70 dark:border-rose-500/20 bg-rose-50/70 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <ArrowRightOnRectangleIcon className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <div
              className="hidden md:block relative"
              onMouseEnter={() => setPortalDropdown(true)}
              onMouseLeave={() => setPortalDropdown(false)}
            >
              <button
                type="button"
                aria-expanded={portalDropdown}
                onClick={() => setPortalDropdown(!portalDropdown)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-extrabold text-white dark:text-gray-950 shadow-lg shadow-emerald-600/20 dark:shadow-emerald-500/25 hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer"
                style={{ backgroundColor: primaryColor }}
              >
                <KeyIcon className="w-4 h-4" />
                <span>Resident & Owner Portal</span>
                <ChevronDownIcon
                  className={`w-4 h-4 transition-transform duration-200 ${
                    portalDropdown ? "rotate-180" : ""
                  }`}
                />
              </button>

              <AnimatePresence>
                {portalDropdown && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className="absolute right-0 mt-2 w-80 rounded-2xl bg-white/95 dark:bg-gray-900/95 backdrop-blur-2xl border border-slate-200/90 dark:border-white/15 shadow-2xl p-2 z-50"
                  >
                    <button
                      type="button"
                      onClick={() => handleGoogleSignIn("tenant")}
                      className="w-full flex items-start gap-3 p-3 rounded-xl hover:bg-slate-100/90 dark:hover:bg-white/[0.06] text-left transition-colors group cursor-pointer"
                    >
                      <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0">
                        <CreditCardIcon className="w-5 h-5" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-between">
                          <span>Tenant Portal</span>
                          <ArrowUpRightIcon className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-emerald-500 transition-opacity" />
                        </p>
                        <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                          Pay rent online, view lease & submit repairs
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleGoogleSignIn("owner")}
                      className="w-full flex items-start gap-3 p-3 rounded-xl hover:bg-slate-100/90 dark:hover:bg-white/[0.06] text-left transition-colors group cursor-pointer"
                    >
                      <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0">
                        <ChartBarSquareIcon className="w-5 h-5" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center justify-between">
                          <span>Property Owner Portal</span>
                          <ArrowUpRightIcon className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-amber-500 transition-opacity" />
                        </p>
                        <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                          Financial statements, occupancy & payouts
                        </p>
                      </div>
                    </button>

                    <div className="border-t border-slate-200/80 dark:border-white/10 mt-1.5 pt-2.5 px-3 pb-1 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-gray-400">
                        New resident or landlord?
                      </span>
                      <button
                        type="button"
                        onClick={handleGoogleSignUp}
                        className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Create Account →
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* MOBILE DRAWER TOGGLE */}
          <button
            type="button"
            onClick={() => setMobileMenu(true)}
            aria-label="Open Navigation"
            className="lg:hidden p-2.5 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/80 dark:bg-white/[0.07] text-slate-900 dark:text-white backdrop-blur-md transition-colors cursor-pointer"
          >
            <Bars3BottomRightIcon className="w-6 h-6" />
          </button>
        </div>
      </div>

      {/* MOBILE SLIDE-OVER DRAWER */}
      <AnimatePresence>
        {mobileMenu && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenu(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 lg:hidden"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="fixed inset-y-0 right-0 w-80 max-w-[86vw] bg-stone-50 dark:bg-gray-950 border-l border-slate-200 dark:border-white/10 shadow-2xl p-6 flex flex-col z-50 lg:hidden overflow-y-auto"
            >
              {/* DRAWER HEADER */}
              <div className="flex items-center justify-between pb-5 border-b border-slate-200/80 dark:border-white/10">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-white dark:text-gray-950"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <BuildingOffice2Icon className="w-5 h-5" />
                  </div>
                  <span className="font-black text-base text-slate-900 dark:text-white">
                    {name}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Close Navigation"
                  onClick={() => setMobileMenu(false)}
                  className="p-2 rounded-xl bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-gray-200 cursor-pointer"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              {/* MOBILE QUICK SEARCH & THEME ROW */}
              <div className="mt-4 flex items-center gap-2 sm:hidden">
                <div className="flex-1">
                  <StoreHeaderSearch
                    variant="button"
                    className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06] text-slate-700 dark:text-gray-200 flex items-center justify-center gap-2 text-xs font-semibold"
                  />
                </div>
              </div>

              {/* NAVIGATION LINKS */}
              <nav className="flex flex-col space-y-1 mt-5">
                {navItems.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setMobileMenu(false)}
                    className="px-3.5 py-3 rounded-xl text-base font-bold text-slate-800 dark:text-gray-200 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors flex items-center justify-between"
                  >
                    <span>{item.label}</span>
                    <ArrowUpRightIcon className="w-4 h-4 opacity-40" />
                  </Link>
                ))}
              </nav>

              {/* UTILITY SHORTCUTS */}
              <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-white/10 space-y-2 text-xs">
                <Link
                  href="/propertymanagement/#maintenance"
                  onClick={() => setMobileMenu(false)}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-gray-300 font-semibold"
                >
                  <WrenchScrewdriverIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Submit Maintenance Request</span>
                </Link>
                <Link
                  href="/propertymanagement/#management-quote"
                  onClick={() => setMobileMenu(false)}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 font-bold"
                >
                  <SparklesIcon className="w-4 h-4" />
                  <span>Free Rental Valuation</span>
                </Link>
              </div>

              {/* AUTH / PORTAL ACTIONS */}
              <div className="mt-auto pt-6 border-t border-slate-200/80 dark:border-white/10 space-y-2.5">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenu(false);
                        handleUserAction();
                      }}
                      className="w-full py-3 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-gray-950 font-extrabold text-sm shadow-md cursor-pointer"
                    >
                      Go to Dashboard ({user.name || "Account"})
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full py-2.5 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 font-semibold text-sm cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleGoogleSignIn("tenant")}
                      className="w-full py-3 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white dark:text-gray-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
                    >
                      <CreditCardIcon className="w-4 h-4" />
                      <span>Tenant Portal Login</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGoogleSignIn("owner")}
                      className="w-full py-3 rounded-xl bg-slate-900 dark:bg-white/10 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ChartBarSquareIcon className="w-4 h-4 text-amber-400" />
                      <span>Property Owner Login</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGoogleSignUp}
                      className="w-full py-2 text-center text-xs font-semibold text-slate-500 dark:text-gray-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                    >
                      Need an account? Register here →
                    </button>
                  </>
                )}

                {contactPhone && (
                  <a
                    href={`tel:${contactPhone}`}
                    className="pt-2 flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 dark:text-gray-400"
                  >
                    <PhoneIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{contactPhone}</span>
                  </a>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}