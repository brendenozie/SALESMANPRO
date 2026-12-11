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

export default function Header() {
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

  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [portalDropdown, setPortalDropdown] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 24);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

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
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${isScrolled
          ? "bg-white/90 dark:bg-gray-950/90 backdrop-blur-xl shadow-lg border-b border-gray-200/70 dark:border-gray-800/80"
          : "bg-gradient-to-b from-gray-950/85 via-gray-950/50 to-transparent"
        }`}
    >
      {/* UTILITY TOP BAR */}
      <div
        className={`hidden md:block border-b transition-colors duration-300 ${isScrolled
            ? "bg-gray-50/90 dark:bg-gray-900/90 border-gray-200/70 dark:border-gray-800 text-gray-600 dark:text-gray-300"
            : "bg-black/30 border-white/10 text-gray-200"
          }`}
      >
        <div className="max-w-7xl mx-auto px-6 py-1.5 flex items-center justify-between text-xs font-medium">
          <div className="flex items-center space-x-6">
            {contactPhone && (
              <a
                href={`tel:${contactPhone}`}
                className="flex items-center gap-1.5 hover:text-emerald-400 transition-colors"
              >
                <PhoneIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span>24/7 Leasing & Support: {contactPhone}</span>
              </a>
            )}
            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                className="flex items-center gap-1.5 hover:text-emerald-400 transition-colors"
              >
                <EnvelopeIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span>{contactEmail}</span>
              </a>
            )}
          </div>

          <div className="flex items-center space-x-5">
            <Link
              href="/propertymanagement/#maintenance"
              className="flex items-center gap-1.5 hover:text-emerald-400 transition-colors"
            >
              <WrenchScrewdriverIcon className="w-3.5 h-3.5 text-emerald-400" />
              <span>Maintenance Request</span>
            </Link>
            <span className="opacity-30">|</span>
            <Link
              href="/propertymanagement/#management-quote"
              className="flex items-center gap-1 text-emerald-400 font-semibold hover:underline"
            >
              <SparklesIcon className="w-3.5 h-3.5" />
              <span>Free Rental Valuation</span>
            </Link>
          </div>
        </div>
      </div>

      {/* MAIN NAVIGATION BAR */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between">
        {/* BRAND LOGO */}
        <Link href="/" className="flex items-center gap-3 group shrink-0">
          {logoUrl ? (
            <div className="relative h-12 w-36 flex items-center">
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
                className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-950 shadow-md"
                style={{ backgroundColor: primaryColor }}
              >
                <BuildingOffice2Icon className="w-6 h-6" />
              </div>
              <div className="flex flex-col">
                <span
                  className={`text-lg font-extrabold tracking-tight leading-none ${isScrolled ? "text-gray-900 dark:text-white" : "text-white"
                    }`}
                >
                  {name}
                </span>
                <span className="text-[10px] uppercase tracking-[0.2em] text-emerald-400 font-semibold mt-0.5">
                  Property Management
                </span>
              </div>
            </div>
          )}
        </Link>

        {/* DESKTOP LINKS */}
        <nav className="hidden lg:flex items-center space-x-7">
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={`relative text-sm font-semibold tracking-wide transition-colors py-2 group ${isScrolled
                  ? "text-gray-700 dark:text-gray-200 hover:text-emerald-600 dark:hover:text-emerald-400"
                  : "text-white/90 hover:text-white"
                }`}
            >
              {item.label}
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-400 scale-x-0 group-hover:scale-x-100 transition-transform origin-left rounded-full" />
            </Link>
          ))}
        </nav>

        {/* RIGHT ACTIONS: SEARCH + PORTAL DROPDOWN / USER */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:block">
            <StoreHeaderSearch
              variant="button"
              className={`p-2.5 rounded-xl border transition-colors ${isScrolled
                  ? "bg-gray-100 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200"
                  : "bg-white/10 border-white/15 text-white hover:bg-white/20 backdrop-blur-md"
                }`}
            />
          </div>

          {user ? (
            <div className="hidden md:flex items-center gap-2">
              <button
                onClick={handleUserAction}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border transition-all ${isScrolled
                    ? "bg-gray-100 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white hover:border-emerald-500"
                    : "bg-white/10 border-white/20 text-white hover:bg-white/20 backdrop-blur-md"
                  }`}
              >
                <UserCircleIcon className="w-5 h-5 text-emerald-400" />
                <span className="max-w-[120px] truncate">{user.name || "Dashboard"}</span>
              </button>
              <button
                onClick={handleSignOut}
                title="Logout"
                className="p-2 rounded-xl text-rose-400 hover:bg-rose-500/10 transition-colors"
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
                onClick={() => setPortalDropdown(!portalDropdown)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-gray-950 shadow-lg shadow-emerald-500/20 hover:brightness-110 transition-all"
                style={{ backgroundColor: primaryColor }}
              >
                <KeyIcon className="w-4 h-4" />
                <span>Resident & Owner Portal</span>
                <ChevronDownIcon className="w-4 h-4" />
              </button>

              <AnimatePresence>
                {portalDropdown && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-72 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-2xl p-2 z-50"
                  >
                    <button
                      onClick={() => handleGoogleSignIn("tenant")}
                      className="w-full flex items-start gap-3 p-3 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800/80 text-left transition-colors"
                    >
                      <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-500 mt-0.5">
                        <CreditCardIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-gray-900 dark:text-white">
                          Tenant Portal
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Pay rent online, view lease & submit repairs
                        </p>
                      </div>
                    </button>

                    <button
                      onClick={() => handleGoogleSignIn("owner")}
                      className="w-full flex items-start gap-3 p-3 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800/80 text-left transition-colors"
                    >
                      <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500 mt-0.5">
                        <ChartBarSquareIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-gray-900 dark:text-white">
                          Property Owner Portal
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Financial statements, occupancy & payouts
                        </p>
                      </div>
                    </button>

                    <div className="border-t border-gray-100 dark:border-gray-800 mt-1 pt-2 px-3 pb-1 flex items-center justify-between text-xs">
                      <span className="text-gray-500">New resident or landlord?</span>
                      <button
                        onClick={handleGoogleSignUp}
                        className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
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
            onClick={() => setMobileMenu(true)}
            aria-label="Open Navigation"
            className={`lg:hidden p-2.5 rounded-xl border ${isScrolled
                ? "border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white bg-gray-100 dark:bg-gray-900"
                : "border-white/20 text-white bg-white/10 backdrop-blur-md"
              }`}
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
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 lg:hidden"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className="fixed inset-y-0 right-0 w-80 max-w-[85vw] bg-white dark:bg-gray-950 border-l border-gray-200 dark:border-gray-800 shadow-2xl p-6 flex flex-col z-50 lg:hidden"
            >
              <div className="flex items-center justify-between pb-5 border-b border-gray-200 dark:border-gray-800">
                <span className="font-extrabold text-lg text-gray-900 dark:text-white">
                  {name}
                </span>
                <button
                  onClick={() => setMobileMenu(false)}
                  className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              <nav className="flex flex-col space-y-1 mt-6">
                {navItems.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setMobileMenu(false)}
                    className="px-3 py-3 rounded-xl text-base font-semibold text-gray-800 dark:text-gray-200 hover:bg-emerald-500/10 hover:text-emerald-600 transition-colors"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>

              <div className="mt-auto pt-6 border-t border-gray-200 dark:border-gray-800 space-y-3">
                {user ? (
                  <>
                    <button
                      onClick={() => {
                        setMobileMenu(false);
                        handleUserAction();
                      }}
                      className="w-full py-3 rounded-xl bg-emerald-500 text-gray-950 font-bold text-sm"
                    >
                      Go to Dashboard ({user.name || "Account"})
                    </button>
                    <button
                      onClick={handleSignOut}
                      className="w-full py-2.5 rounded-xl border border-rose-500/30 text-rose-500 font-semibold text-sm"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => handleGoogleSignIn("tenant")}
                      className="w-full py-3 rounded-xl bg-emerald-500 text-gray-950 font-bold text-sm flex items-center justify-center gap-2"
                    >
                      <CreditCardIcon className="w-4 h-4" />
                      <span>Tenant Portal Login</span>
                    </button>
                    <button
                      onClick={() => handleGoogleSignIn("owner")}
                      className="w-full py-3 rounded-xl bg-gray-900 dark:bg-gray-800 text-white font-semibold text-sm flex items-center justify-center gap-2"
                    >
                      <ChartBarSquareIcon className="w-4 h-4 text-amber-400" />
                      <span>Property Owner Login</span>
                    </button>
                    <button
                      onClick={handleGoogleSignUp}
                      className="w-full py-2 text-center text-xs font-semibold text-gray-500 hover:text-emerald-500"
                    >
                      Need an account? Register here
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}