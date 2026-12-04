"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bars3BottomLeftIcon,
  XMarkIcon,
  PhoneIcon,
  EnvelopeIcon,
  GlobeAltIcon,
  ArrowRightOnRectangleIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/contexts/EditableContentContext";
import { useRouter } from "next/navigation";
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
    <header className="sticky top-0 z-50 w-full bg-white/90 dark:bg-gray-950/90 backdrop-blur-xl border-b border-gray-200/80 dark:border-gray-800/80 transition-colors">
      {/* Top Utility Bar */}
      <div className="hidden md:flex justify-between items-center max-w-7xl mx-auto px-6 py-2 text-xs text-gray-600 dark:text-gray-400 border-b border-gray-100 dark:border-gray-900">
        <div className="flex items-center gap-6">
          {contactPhone && (
            <a
              href={`tel:${contactPhone}`}
              className="flex items-center gap-1.5 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
            >
              <PhoneIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{contactPhone}</span>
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

        {socialLinks && socialLinks.length > 0 && (
          <div className="flex items-center gap-3">
            <span className="text-gray-500 dark:text-gray-500">Connect</span>
            <div className="flex items-center gap-2">
              {socialLinks.map((link: { channel: string; url: string }) => (
                <Link
                  key={link.channel}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={link.channel}
                  className="p-1 rounded-md text-gray-600 dark:text-gray-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                >
                  <GlobeAltIcon className="w-4 h-4" />
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main Navbar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 md:h-20 flex items-center justify-between gap-4">
        {/* Brand Logo */}
        <motion.div
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.35 }}
          className="shrink-0"
        >
          <Link href="/" className="flex items-center gap-2.5 focus:outline-none">
            {logoUrl ? (
              <Image
                decoding="async"
                src={logoUrl}
                alt={name}
                width={156}
                height={48}
                className="object-contain h-10 md:h-12 w-auto"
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
                  <span className="text-xl md:text-2xl font-extrabold tracking-tight text-gray-900 dark:text-white">
                    {val}
                  </span>
                )}
              </EditableElement>
            )}
          </Link>
        </motion.div>

        {/* Desktop Navigation */}
        <nav className="hidden lg:flex items-center gap-7" aria-label="Main Navigation">
          {navItems.map((item, idx) => (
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
                  className="group relative py-1 text-sm font-semibold tracking-wide text-gray-700 dark:text-gray-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                >
                  <span>{val}</span>
                  <span className="absolute left-0 bottom-0 h-0.5 w-0 bg-emerald-600 dark:bg-emerald-400 transition-all duration-300 group-hover:w-full" />
                </Link>
              )}
            </EditableElement>
          ))}
        </nav>

        {/* Right Actions: Search + Auth + Mobile Toggle */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <StoreHeaderSearch
            variant="button"
            buttonClassName="p-2.5 rounded-xl bg-gray-100 dark:bg-gray-800/90 text-gray-700 dark:text-gray-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-600 dark:hover:text-emerald-400 border border-gray-200/70 dark:border-gray-700/70 transition-colors"
            iconClassName="w-5 h-5"
            placeholder="Search listings, properties..."
          />

          <div className="hidden sm:flex items-center gap-2">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={handleUserAction}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-100 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                >
                  <UserCircleIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="max-w-[120px] truncate">{user.name || "Profile"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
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
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-800 dark:text-gray-100 border border-gray-300 dark:border-gray-700 hover:border-emerald-500 dark:hover:border-emerald-400 transition-colors"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={handleGoogleSignUp}
                  style={{ backgroundColor: primaryColor }}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-950 hover:opacity-90 transition-opacity"
                >
                  Register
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
            className="lg:hidden p-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-100 border border-gray-200/70 dark:border-gray-700/70 transition-colors"
          >
            {mobileMenu ? (
              <XMarkIcon className="w-6 h-6" />
            ) : (
              <Bars3BottomLeftIcon className="w-6 h-6" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer + Backdrop */}
      <AnimatePresence>
        {mobileMenu && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenu(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-xs z-40 lg:hidden"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              aria-label="Mobile Navigation"
              className="fixed inset-y-0 right-0 w-72 max-w-[85vw] bg-white dark:bg-gray-950 border-l border-gray-200 dark:border-gray-800 shadow-2xl p-6 flex flex-col z-50 lg:hidden"
            >
              <div className="flex items-center justify-between pb-4 border-b border-gray-100 dark:border-gray-800">
                <span className="text-base font-bold text-gray-900 dark:text-white">
                  {name}
                </span>
                <button
                  type="button"
                  aria-label="Close navigation drawer"
                  onClick={() => setMobileMenu(false)}
                  className="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              <nav className="flex flex-col gap-1.5 mt-6">
                {navItems.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleLinkClick(item.path)}
                    className="w-full text-left px-3.5 py-3 rounded-xl text-base font-semibold text-gray-800 dark:text-gray-100 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                  >
                    {item.label}
                  </button>
                ))}
              </nav>

              {/* Mobile Auth Footer */}
              <div className="mt-auto pt-5 border-t border-gray-100 dark:border-gray-800 flex flex-col gap-2.5">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={handleUserAction}
                      className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white text-left"
                    >
                      {user.name || "Profile"}
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 text-left"
                    >
                      Logout
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-gray-900 dark:text-white border border-gray-300 dark:border-gray-700"
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      onClick={handleGoogleSignUp}
                      style={{ backgroundColor: primaryColor }}
                      className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-gray-950"
                    >
                      Register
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