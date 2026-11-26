'use client';

import React, { useState } from "react";
import Link from "next/link";
import {
  AcademicCapIcon,
  Bars3Icon,
  XMarkIcon,
  PhoneIcon,
  EnvelopeIcon,
  UserCircleIcon,
  ArrowRightIcon,
} from "@heroicons/react/24/outline";
import { useStoreContext } from "@/contexts/StoreContext";
import { useEditableContent } from "@/contexts/EditableContentContext";

export default function SchoolHeader() {
  const { storeFormData } = useStoreContext();
  const { buildUrl } = useEditableContent();
  const [mobileOpen, setMobileOpen] = useState(false);

  const schoolName = storeFormData?.name || "Institutional Academy";
  const tagline = storeFormData?.tagline || "Excellence in Character & Scholarship";
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#1E3A8A";
  const accentColor = storeFormData?.themeSettings?.secondaryColor || "#D97706";
  const logoUrl = storeFormData?.logoUrl;
  const slug = storeFormData?.slug || "";

  const navItems = [
    { label: "Home", href: buildUrl("/") },
    { label: "Academics", href: "#academics" },
    { label: "Admissions", href: "#admissions" },
    { label: "Portals", href: "#portals" },
    { label: "Notices", href: "#notices" },
    { label: "Contact", href: buildUrl("/courses/contact") },
  ];

  return (
    <header className="sticky top-0 z-50 w-full backdrop-blur-xl bg-white/95 dark:bg-slate-950/95 border-b border-slate-200/80 dark:border-slate-800/80 shadow-sm">
      {/* Top Institutional Utility Strip */}
      <div
        className="w-full text-white text-xs"
        style={{ backgroundColor: primaryColor }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-white/90">
            {storeFormData?.contactPhone && (
              <a
                href={`tel:${storeFormData.contactPhone}`}
                className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
              >
                <PhoneIcon className="w-3.5 h-3.5" />
                <span>{storeFormData.contactPhone}</span>
              </a>
            )}
            {storeFormData?.contactEmail && (
              <a
                href={`mailto:${storeFormData.contactEmail}`}
                className="hidden sm:inline-flex items-center gap-1.5 hover:text-white transition-colors"
              >
                <EnvelopeIcon className="w-3.5 h-3.5" />
                <span>{storeFormData.contactEmail}</span>
              </a>
            )}
          </div>

          <div className="flex items-center gap-4 font-medium">
            <Link href="/school" className="hover:underline text-amber-200">
              Parent &amp; Student Portal
            </Link>
            <span className="opacity-40">|</span>
            <Link
              href={slug ? `/admin/${slug}` : "/signin"}
              className="inline-flex items-center gap-1 hover:underline text-white"
            >
              <UserCircleIcon className="w-4 h-4" />
              <span>Staff Login</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Main Navigation Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
        <Link href={buildUrl("/")} className="flex items-center gap-3 min-w-0 group">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={schoolName}
              className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shadow-sm shrink-0"
            />
          ) : (
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-md shrink-0"
              style={{ backgroundColor: primaryColor }}
            >
              <AcademicCapIcon className="w-6 h-6" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
              {schoolName}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate hidden sm:block">
              {tagline}
            </p>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-7">
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="text-sm font-semibold text-slate-700 dark:text-slate-300 hover:text-blue-800 dark:hover:text-amber-400 transition-colors"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <Link
            href="/school"
            className="px-4 py-2.5 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Portals
          </Link>
          <Link
            href={buildUrl("/courses/contact")}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl text-white shadow-md hover:opacity-95 transition-all"
            style={{ backgroundColor: accentColor }}
          >
            <span>Apply Now</span>
            <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
          aria-label="Toggle school navigation"
        >
          {mobileOpen ? <XMarkIcon className="w-6 h-6" /> : <Bars3Icon className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-5 space-y-3">
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-semibold text-slate-800 dark:text-slate-200"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-3 flex flex-col gap-2.5 border-t border-slate-200 dark:border-slate-800">
            <Link
              href="/school"
              onClick={() => setMobileOpen(false)}
              className="w-full text-center py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
            >
              Parent &amp; Student Portal
            </Link>
            <Link
              href={buildUrl("/courses/contact")}
              onClick={() => setMobileOpen(false)}
              className="w-full text-center py-2.5 rounded-xl text-white text-sm font-bold"
              style={{ backgroundColor: primaryColor }}
            >
              Apply for Admission
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
