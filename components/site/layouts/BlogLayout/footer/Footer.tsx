'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  EnvelopeIcon, 
  MapPinIcon, 
  PhoneIcon, 
  BuildingOfficeIcon 
} from '@heroicons/react/24/outline';
import { useStoreContext } from '@/contexts/StoreContext';
import { useBlogHref } from '@/components/blog/useBlogHref';
import NewsletterForm from '@/components/blog/NewsletterForm';

export default function Footer() {
  const { storeFormData } = useStoreContext() || {};
  const { 
    name = '', 
    description = '', 
    socialLinks = [], 
    themeSettings = null,
    contactEmail,
    contactPhone,
    address: legacyAddress,
    addresses = [],
  } = storeFormData || {};

  const globalPhone = contactPhone || storeFormData?.phone || '';
  const globalEmail = contactEmail || storeFormData?.email || '';
  const fallbackAddress = legacyAddress || '';

  // Extract up to 3 addresses for the regional showcase. 
  const regionalAddresses = addresses?.length > 0 
    ? addresses.slice(0, 3) 
    : !fallbackAddress ? [] : [{
        label: "Office",
        address: fallbackAddress,
        contactPhone: globalPhone,
        contactEmail: globalEmail
      }];

  // State management
  const [activeNodeIdx, setActiveNodeIdx] = useState(0);
  const to = useBlogHref();

  const selectedBranch = regionalAddresses[activeNodeIdx] || regionalAddresses[0];
  const primaryColor = themeSettings?.primaryColor || "#f97316";

  const navItems = [
    { label: 'Home', href: to('/') },
    { label: 'Articles', href: to('/blog/listings') },
    { label: 'Topics', href: to('/blog/categories') },
    { label: 'About', href: to('/blog/about') },
    { label: 'Contact', href: to('/blog/contact') },
    { label: 'Privacy', href: to('/blog/privacypolicy') },
  ];

  return (
    <footer className="w-full bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 pt-24 pb-12 px-4 sm:px-6 lg:px-8 border-t border-slate-200 dark:border-slate-900 font-sans relative overflow-hidden">
      <div className="max-w-7xl mx-auto">
        
        {/* ===== STRUCTURAL COLUMNS MATRIX ===== */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-12 pb-16 border-b border-slate-200 dark:border-slate-900">
          
          {/* Column 1: Core Platform Profile (3/12 Span) */}
          <div className="md:col-span-3 flex flex-col items-start">
            <h3 className="text-sm font-bold tracking-wider text-slate-900 dark:text-white uppercase mb-4">
              About {name}
            </h3>
            {description && (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm mb-6 line-clamp-6">{description}</p>
            )}

            {/* Quick Contact Info */}
            <div className="space-y-2 text-xs font-mono">
              {globalPhone && <a 
                href={`tel:${globalPhone}`} 
                className="flex items-center gap-2 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <PhoneIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
                <span>{globalPhone}</span>
              </a>}
              {globalEmail && <a 
                href={`mailto:${globalEmail}`} 
                className="flex items-center gap-2 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <EnvelopeIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
                <span>{globalEmail}</span>
              </a>}
            </div>
          </div>

          {/* Column 2: Index Tree Navigation (2/12 Span) */}
          <div className="md:col-span-2 flex flex-col items-start">
            <h3 className="text-sm font-bold tracking-wider text-slate-900 dark:text-white uppercase mb-4">
              Explore
            </h3>
            <ul className="space-y-2.5 text-xs">
              {navItems.map((item) => (
                <li key={item.label}>
                  <Link 
                    href={item.href} 
                    className="hover:text-slate-900 dark:hover:text-white transition-colors tracking-wide font-medium"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Regional Addresses / System Nodes Showcase (3/12 Span) */}
          {regionalAddresses.length > 0 && <div className="md:col-span-3 flex flex-col items-start">
            <h3 className="text-sm font-bold tracking-wider text-slate-900 dark:text-white uppercase mb-4 flex items-center gap-1.5">
              <BuildingOfficeIcon className="w-4 h-4" style={{ color: primaryColor }} />
              <span>Visit us</span>
            </h3>

            {/* Node Switcher Tabs */}
            {regionalAddresses.length > 1 && (
              <div className="flex gap-1.5 mb-3 overflow-x-auto pb-1 max-w-full">
                {regionalAddresses.map((loc, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActiveNodeIdx(idx)}
                    className={`text-[10px] font-mono px-2 py-0.5 rounded border transition-all cursor-pointer whitespace-nowrap ${
                      activeNodeIdx === idx
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-700'
                        : 'bg-white dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-900 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                  >
                    {loc.label || `Location ${idx + 1}`}
                  </button>
                ))}
              </div>
            )}

            {/* Node Details Box */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeNodeIdx}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15 }}
                className="w-full p-3 bg-slate-50/60 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded space-y-2 text-xs"
              >
                <div className="flex items-start gap-2 text-slate-700 dark:text-slate-300">
                  <MapPinIcon className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color: primaryColor }} />
                  <span className="leading-relaxed font-mono text-[11px]">
                    {selectedBranch?.address || selectedBranch?.location || fallbackAddress}
                  </span>
                </div>

                {(selectedBranch?.contactPhone || globalPhone) && (
                  <a
                    href={`tel:${selectedBranch?.contactPhone || globalPhone}`}
                    className="flex items-center gap-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors text-[11px] font-mono"
                  >
                    <PhoneIcon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    <span>{selectedBranch?.contactPhone || globalPhone}</span>
                  </a>
                )}
              </motion.div>
            </AnimatePresence>
          </div>}

          {/* Column 4: Ingestion Pipeline & Channel Links (4/12 Span) */}
          <div className="md:col-span-4 flex flex-col items-start">
            <h3 className="text-sm font-bold tracking-wider text-slate-900 dark:text-white uppercase mb-4">
              Newsletter
            </h3>

            <div className="w-full mb-6">
              <NewsletterForm source="blog_footer" buttonColor={primaryColor} />
            </div>

            {/* External Social Nodes */}
            {Array.isArray(socialLinks) && socialLinks.length > 0 && (
              <div className="w-full">
                <div className="text-[10px] font-mono tracking-widest text-slate-500 dark:text-slate-400 uppercase mb-3">
                  Follow us
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {socialLinks.map((link: any, index: number) => (
                    <a
                      key={link?.channel || index}
                      href={link?.url || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 px-3 rounded border border-slate-200 dark:border-slate-900 bg-white dark:bg-slate-950 hover:border-slate-200 dark:hover:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors"
                    >
                      {link?.channel ? String(link.channel).toUpperCase() : 'Link'}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

        </div>

        {/* ===== METADATA ATTRIBUTION GRID ROW ===== */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tracking-wide order-2 sm:order-1">
            &copy; {new Date().getFullYear()} {name}
          </div>
          
          <div className="flex items-center gap-2 px-3 h-7 border border-slate-200 dark:border-slate-900 bg-white dark:bg-slate-950 rounded text-center order-1 sm:order-2">
            <span className="text-[9px] font-mono tracking-widest text-slate-500 dark:text-slate-400 uppercase">
              Powered by
            </span>
            <a 
              href="https://salesmanpro.store" 
              target="_blank"
              rel="noopener noreferrer"
              className="text-[9px] font-bold tracking-wider uppercase transition-colors"
              style={{ color: primaryColor }}
            >
              salesmanpro.store
            </a>
          </div>
        </div>

      </div>
    </footer>
  );
}