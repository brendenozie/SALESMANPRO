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
  GlobeAltIcon,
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
  const user = session?.user as { role?: string; name?: string } | undefined;

  const [mobileMenu, setMobileMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const isHomePage = pathname === "/";
  const isTransparentHeroState = isHomePage && !scrolled;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (mobileMenu) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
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

  const handleLinkClick = (path: string) => {
    setMobileMenu(false);
    router.push(path);
  };

  return (
    <header
      className={`${
        isHomePage ? "fixed" : "sticky"
      } top-0 left-0 right-0 z-50 w-full transition-all duration-300 ${
        isTransparentHeroState
          ? "bg-gray-950/55 backdrop-blur-xl border-b border-white/10 text-white"
          : "bg-white/95 dark:bg-gray-950/95 backdrop-blur-2xl border-b border-gray-200/80 dark:border-white/10 text-gray-900 dark:text-white shadow-lg shadow-gray-950/5 dark:shadow-black/30"
      }`}
    >
      {/* Top Architectural Utility Strip (Collapses smoothly on scroll for extra viewport space) */}
      <div
        className={`hidden md:block overflow-hidden transition-all duration-300 border-b ${
          scrolled
            ? "max-h-0 opacity-0 border-transparent"
            : "max-h-10 opacity-100 border-white/10 bg-gray-950/80 text-gray-300"
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 h-9 flex items-center justify-between text-xs">
          <div className="flex items-center gap-6">
            {contactPhone && (
              <a
                href={`tel:${contactPhone}`}
                className="inline-flex items-center gap-1.5 hover:text-emerald-400 transition-colors font-medium"
              >
                <PhoneIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span>{contactPhone}</span>
              </a>
            )}
            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                className="inline-flex items-center gap-1.5 hover:text-emerald-400 transition-colors font-medium"
              >
                <EnvelopeIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span>{contactEmail}</span>
              </a>
            )}
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/realestate/contact"
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400 hover:text-emerald-300 transition-colors"
            >
              <CalendarDaysIcon className="w-3.5 h-3.5" />
              <span>Book a Private Viewing</span>
            </Link>

            {socialLinks && socialLinks.length > 0 && (
              <div className="flex items-center gap-1 pl-4 border-l border-white/10">
                {socialLinks.map((link: { channel: string; url: string }) => (
                  <Link
                    key={link.channel}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={link.channel}
                    className="p-1.5 rounded-full text-gray-400 hover:text-emerald-400 hover:bg-white/10 transition-colors"
                  >
                    <GlobeAltIcon className="w-3.5 h-3.5" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Navigation Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 md:h-20 flex items-center justify-between gap-3">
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
                  <span
                    className={`text-lg sm:text-xl md:text-2xl font-black tracking-tight transition-colors ${
                      isTransparentHeroState
                        ? "text-white"
                        : "text-gray-900 dark:text-white"
                    }`}
                  >
                    {val}
                  </span>
                )}
              </EditableElement>
            )}
          </Link>
        </motion.div>

        {/* Desktop Floating Pill Navigation */}
        <nav
          className={`hidden lg:flex items-center gap-1 p-1.5 rounded-full border transition-all duration-300 ${
            isTransparentHeroState
              ? "bg-white/[0.08] border-white/15 backdrop-blur-xl"
              : "bg-gray-100/85 dark:bg-white/[0.06] border-gray-200/80 dark:border-white/10"
          }`}
          aria-label="Main Navigation"
        >
          {navItems.map((item, idx) => {
            const isActive = pathname === item.path;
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
                    className={`relative px-4 py-1.5 rounded-full text-sm font-semibold tracking-wide transition-all duration-200 ${
                      isActive
                        ? isTransparentHeroState
                          ? "bg-emerald-500 text-gray-950 font-bold shadow-xs"
                          : "bg-white dark:bg-gray-900 text-emerald-600 dark:text-emerald-400 shadow-xs"
                        : isTransparentHeroState
                        ? "text-gray-200 hover:text-white hover:bg-white/10"
                        : "text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/5"
                    }`}
                  >
                    {val}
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
              className={`sm:hidden p-2.5 rounded-full border transition-colors ${
                isTransparentHeroState
                  ? "bg-white/10 text-emerald-400 border-white/15 hover:bg-white/20"
                  : "bg-gray-100 dark:bg-white/10 text-emerald-600 dark:text-emerald-400 border-gray-200/80 dark:border-white/10"
              }`}
            >
              <PhoneIcon className="w-5 h-5" />
            </a>
          )}

          {/* Global Listing Search Trigger */}
          <StoreHeaderSearch
            variant="button"
            buttonClassName={`p-2.5 rounded-full border transition-colors ${
              isTransparentHeroState
                ? "bg-white/10 text-white border-white/15 hover:bg-emerald-500 hover:text-gray-950 hover:border-emerald-400"
                : "bg-gray-100/90 dark:bg-white/10 text-gray-700 dark:text-gray-200 border-gray-200/80 dark:border-white/10 hover:bg-emerald-500/15 hover:text-emerald-600 dark:hover:text-emerald-400"
            }`}
            iconClassName="w-5 h-5"
            placeholder="Search listings, neighborhoods..."
          />

          {/* Desktop / Tablet Auth Controls */}
          <div className="hidden sm:flex items-center gap-2">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={handleUserAction}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${
                    isTransparentHeroState
                      ? "bg-white/10 text-white border-white/15 hover:bg-white/20"
                      : "bg-gray-100 dark:bg-white/10 text-gray-900 dark:text-white border-gray-200/80 dark:border-white/10 hover:bg-gray-200 dark:hover:bg-white/15"
                  }`}
                >
                  <UserCircleIcon className="w-4 h-4 text-emerald-400" />
                  <span className="max-w-[120px] truncate">{user.name || "Profile"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-semibold transition-colors ${
                    isTransparentHeroState
                      ? "text-red-300 hover:bg-red-500/20"
                      : "text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                  }`}
                >
                  <ArrowRightOnRectangleIcon className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
                    isTransparentHeroState
                      ? "text-gray-100 hover:bg-white/10"
                      : "text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={handleGoogleSignUp}
                  style={{ backgroundColor: primaryColor }}
                  className="px-5 py-2 rounded-full text-sm font-extrabold text-gray-950 shadow-lg shadow-emerald-500/25 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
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
            className={`lg:hidden p-2.5 rounded-full border transition-colors ${
              isTransparentHeroState
                ? "bg-white/10 text-white border-white/15 hover:bg-white/20"
                : "bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-gray-100 border-gray-200/80 dark:border-white/10"
            }`}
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
              className="fixed inset-0 bg-gray-950/70 backdrop-blur-xs z-40 lg:hidden"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 340 }}
              aria-label="Mobile Navigation"
              className="fixed inset-y-0 right-0 w-[86vw] max-w-sm bg-white dark:bg-gray-950 border-l border-gray-200 dark:border-white/10 shadow-2xl flex flex-col z-50 lg:hidden text-gray-900 dark:text-white"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 dark:border-white/10">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-base font-black tracking-tight">{name}</span>
                </div>
                <button
                  type="button"
                  aria-label="Close navigation drawer"
                  onClick={() => setMobileMenu(false)}
                  className="p-2 rounded-full bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-white/15"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Drawer Content */}
              <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6">
                {/* Primary Nav List */}
                <nav className="flex flex-col gap-1.5">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname === item.path;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => handleLinkClick(item.path)}
                        className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl text-sm font-semibold transition-all ${
                          isActive
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold"
                            : "text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/5"
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon
                            className={`w-5 h-5 ${
                              isActive
                                ? "text-emerald-500"
                                : "text-gray-400 dark:text-gray-500"
                            }`}
                          />
                          <span>{item.label}</span>
                        </span>
                        <ChevronRightIcon className="w-4 h-4 opacity-40" />
                      </button>
                    );
                  })}
                </nav>

                {/* Book Viewing CTA Card */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-gray-900 to-gray-950 text-white border border-white/10 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                    <CalendarDaysIcon className="w-4 h-4" />
                    <span>Private Consultations</span>
                  </div>
                  <p className="text-xs text-gray-300 leading-relaxed">
                    Schedule an in-person or virtual property tour with our senior advisors.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleLinkClick("/realestate/contact")}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-gray-950 text-xs font-extrabold transition-colors"
                  >
                    Schedule a Viewing
                  </button>
                </div>

                {/* Direct Contact Actions */}
                {(contactPhone || contactEmail) && (
                  <div className="space-y-2">
                    <p className="px-1 text-[11px] font-bold uppercase tracking-widest text-gray-400">
                      Direct Desk
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {contactPhone && (
                        <a
                          href={`tel:${contactPhone}`}
                          className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 text-xs font-semibold text-gray-800 dark:text-gray-200"
                        >
                          <PhoneIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span>{contactPhone}</span>
                        </a>
                      )}
                      {contactEmail && (
                        <a
                          href={`mailto:${contactEmail}`}
                          className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 text-xs font-semibold text-gray-800 dark:text-gray-200"
                        >
                          <EnvelopeIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span className="truncate">{contactEmail}</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile Auth Footer */}
              <div className="p-5 border-t border-gray-100 dark:border-white/10 bg-gray-50/70 dark:bg-gray-900/50 flex flex-col gap-2.5">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={handleUserAction}
                      className="w-full py-3 px-4 rounded-xl text-sm font-semibold bg-white dark:bg-white/10 text-gray-900 dark:text-white border border-gray-200 dark:border-white/10 flex items-center justify-center gap-2"
                    >
                      <UserCircleIcon className="w-4 h-4 text-emerald-500" />
                      <span>{user.name || "Profile"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 flex items-center justify-center gap-2"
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
                      className="py-3 px-4 rounded-xl text-sm font-semibold text-gray-900 dark:text-white bg-white dark:bg-white/10 border border-gray-300 dark:border-white/15"
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={handleGoogleSignUp}
                      style={{ backgroundColor: primaryColor }}
                      className="py-3 px-4 rounded-xl text-sm font-extrabold text-gray-950 shadow-md shadow-emerald-500/20"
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