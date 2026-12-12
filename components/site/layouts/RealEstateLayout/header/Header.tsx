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
  { label: "Home", path: "/" },
  { label: "Listings", path: "/realestate/listings" },
  { label: "Agents", path: "/#agents" },
  { label: "About", path: "/realestate/about" },
  { label: "Blog", path: "/realestate/blog" },
  { label: "Contact", path: "/realestate/contact" },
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

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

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
      className={`sticky top-0 z-50 w-full transition-all duration-300 ${scrolled
          ? "bg-white/95 dark:bg-gray-950/95 backdrop-blur-2xl shadow-lg shadow-gray-950/5 dark:shadow-black/30 border-b border-gray-200/80 dark:border-white/10"
          : "bg-white/85 dark:bg-gray-950/85 backdrop-blur-xl border-b border-gray-200/60 dark:border-white/10"
        }`}
    >
      {/* Top Architectural Contact Ribbon */}
      <div className="hidden md:block bg-gray-950 text-gray-300 border-b border-white/10">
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
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] uppercase tracking-widest text-gray-400">
              <SparklesIcon className="w-3.5 h-3.5 text-emerald-400" />
              Schedule a Private Viewing
            </span>

            {socialLinks && socialLinks.length > 0 && (
              <div className="flex items-center gap-1.5 pl-4 border-l border-white/10">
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 md:h-20 flex items-center justify-between gap-4">
        {/* Brand Identity */}
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35 }}
          className="shrink-0"
        >
          <Link href="/" className="flex items-center gap-3 group focus:outline-none">
            {logoUrl ? (
              <Image
                decoding="async"
                src={logoUrl}
                alt={name}
                width={160}
                height={48}
                className="object-contain h-10 md:h-11 w-auto transition-transform duration-300 group-hover:scale-[1.02]"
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
                  <span className="text-xl md:text-2xl font-black tracking-tight text-gray-900 dark:text-white">
                    {val}
                  </span>
                )}
              </EditableElement>
            )}
          </Link>
        </motion.div>

        {/* Desktop Pill Navigation */}
        <nav
          className="hidden lg:flex items-center gap-1 p-1.5 rounded-full bg-gray-100/80 dark:bg-white/5 border border-gray-200/70 dark:border-white/10"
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
                    className={`relative px-4 py-1.5 rounded-full text-sm font-semibold tracking-wide transition-all duration-200 ${isActive
                        ? "bg-white dark:bg-gray-900 text-emerald-600 dark:text-emerald-400 shadow-xs"
                        : "text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/5"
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
        <div className="flex items-center gap-2.5 sm:gap-3">
          <StoreHeaderSearch
            variant="button"
            buttonClassName="p-2.5 rounded-full bg-gray-100/90 dark:bg-white/5 text-gray-700 dark:text-gray-200 hover:bg-emerald-500/15 hover:text-emerald-600 dark:hover:text-emerald-400 border border-gray-200/80 dark:border-white/10 transition-colors"
            iconClassName="w-5 h-5"
            placeholder="Search listings, neighborhoods..."
          />

          <div className="hidden sm:flex items-center gap-2">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={handleUserAction}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold bg-gray-100 dark:bg-white/10 text-gray-900 dark:text-white hover:bg-gray-200 dark:hover:bg-white/15 border border-gray-200/70 dark:border-white/10 transition-colors"
                >
                  <UserCircleIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="max-w-[120px] truncate">{user.name || "Profile"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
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
                  className="px-4 py-2 rounded-full text-sm font-semibold text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={handleGoogleSignUp}
                  style={{ backgroundColor: primaryColor }}
                  className="px-5 py-2 rounded-full text-sm font-bold text-gray-950 shadow-md shadow-emerald-500/20 hover:brightness-105 active:scale-[0.98] transition-all"
                >
                  Get Started
                </button>
              </>
            )}
          </div>

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            aria-label={mobileMenu ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenu}
            onClick={() => setMobileMenu((prev) => !prev)}
            className="lg:hidden p-2.5 rounded-full bg-gray-100 dark:bg-white/10 text-gray-800 dark:text-gray-100 border border-gray-200/80 dark:border-white/10 transition-colors"
          >
            {mobileMenu ? (
              <XMarkIcon className="w-5 h-5" />
            ) : (
              <Bars3BottomRightIcon className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenu && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenu(false)}
              className="fixed inset-0 bg-gray-950/60 backdrop-blur-xs z-40 lg:hidden"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
              aria-label="Mobile Navigation"
              className="fixed inset-y-0 right-0 w-80 max-w-[88vw] bg-white dark:bg-gray-950 border-l border-gray-200 dark:border-white/10 shadow-2xl p-6 flex flex-col z-50 lg:hidden"
            >
              <div className="flex items-center justify-between pb-5 border-b border-gray-100 dark:border-white/10">
                <span className="text-base font-extrabold tracking-tight text-gray-900 dark:text-white">
                  {name}
                </span>
                <button
                  type="button"
                  aria-label="Close navigation drawer"
                  onClick={() => setMobileMenu(false)}
                  className="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              <nav className="flex flex-col gap-1 mt-6">
                {navItems.map((item) => {
                  const isActive = pathname === item.path;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => handleLinkClick(item.path)}
                      className={`w-full text-left px-4 py-3 rounded-xl text-base font-semibold transition-colors ${isActive
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/5"
                        }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </nav>

              {/* Quick Contact Block in Mobile Drawer */}
              {(contactPhone || contactEmail) && (
                <div className="mt-6 p-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 space-y-2.5 text-xs">
                  <p className="font-semibold uppercase tracking-wider text-gray-400">
                    Direct Desk
                  </p>
                  {contactPhone && (
                    <a
                      href={`tel:${contactPhone}`}
                      className="flex items-center gap-2 text-gray-700 dark:text-gray-200 font-medium"
                    >
                      <PhoneIcon className="w-4 h-4 text-emerald-500" />
                      <span>{contactPhone}</span>
                    </a>
                  )}
                  {contactEmail && (
                    <a
                      href={`mailto:${contactEmail}`}
                      className="flex items-center gap-2 text-gray-700 dark:text-gray-200 font-medium"
                    >
                      <EnvelopeIcon className="w-4 h-4 text-emerald-500" />
                      <span className="truncate">{contactEmail}</span>
                    </a>
                  )}
                </div>
              )}

              {/* Mobile Auth Footer */}
              <div className="mt-auto pt-5 border-t border-gray-100 dark:border-white/10 flex flex-col gap-2.5">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={handleUserAction}
                      className="w-full py-3 px-4 rounded-xl text-sm font-semibold bg-gray-100 dark:bg-white/10 text-gray-900 dark:text-white flex items-center gap-2"
                    >
                      <UserCircleIcon className="w-4 h-4 text-emerald-500" />
                      <span>{user.name || "Profile"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 flex items-center gap-2"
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
                      className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-gray-900 dark:text-white border border-gray-300 dark:border-white/15"
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={handleGoogleSignUp}
                      style={{ backgroundColor: primaryColor }}
                      className="w-full py-3 px-4 rounded-xl text-sm font-bold text-gray-950"
                    >
                      Get Started
                    </button>
                  </>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}