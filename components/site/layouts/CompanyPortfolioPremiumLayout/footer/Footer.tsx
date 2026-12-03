'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { useStoreContext } from '@/contexts/StoreContext';
import {
  EnvelopeIcon,
  PhoneIcon,
  MapPinIcon,
  ArrowRightIcon,
  GlobeAltIcon,
  ArrowTopRightOnSquareIcon,
  CheckIcon,
} from '@heroicons/react/24/outline';

const SocialIcon = ({ channel }: { channel: any }) => {
  return <GlobeAltIcon className="w-4 h-4" />;
};

function TopZigzagBorder({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
      <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="footer-zigzag-top" width="14" height="7" patternUnits="userSpaceOnUse">
            <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#footer-zigzag-top)" />
      </svg>
    </div>
  );
}

export default function Footer() {
  const { storeFormData } = useStoreContext();
  const [email, setEmail] = useState('');
  const [isSubscribed, setIsSubscribed] = useState(false);

  const {
    name = 'Aurum',
    slug,
    logoUrl,
    description,
    contactEmail,
    contactPhone,
    socialLinks = [],
    address: legacyAddress,
    addresses = [],
    themeSettings = {},
  } = (storeFormData || {}) as any;

  const goldAccent = themeSettings?.primaryColor || '#EAB308';
  const storeQuery = `?store=${slug || 'aurum'}`;

  const regionalAddresses =
    addresses?.length > 0
      ? addresses.slice(0, 3)
      : [
          {
            label: 'Nairobi Headquarters',
            address: legacyAddress || 'Riverside Drive, Nairobi, Kenya',
            contactPhone: contactPhone,
            contactEmail: contactEmail || 'partnerships@aurum.co.ke',
            isMain: true,
          },
        ];

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setIsSubscribed(true);
    setEmail('');
    setTimeout(() => setIsSubscribed(false), 4500);
  };

  const navItems = [
    { label: 'About Us', href: `/companyprofile/about${storeQuery}` },
    { label: 'Services', href: `/companyprofile/services${storeQuery}` },
    { label: 'Insights & Briefings', href: `/companyprofile/blog${storeQuery}` },
    { label: 'Privacy Policy', href: `/companyprofile/privacy${storeQuery}` },
    { label: 'Terms of Service', href: `/companyprofile/terms${storeQuery}` },
  ];

  return (
    <footer className="relative w-full bg-[#060504] text-white font-sans overflow-hidden">
      {/* Top Decorative Gold Zigzag Filigree Border */}
      <TopZigzagBorder color={goldAccent} />

      {/* Subtle Ambient Gold Radial Glow */}
      <div
        className="absolute top-0 right-0 w-[460px] h-[460px] rounded-full opacity-[0.06] blur-[140px] -translate-y-1/3 translate-x-1/3 pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${goldAccent} 0%, transparent 70%)`,
        }}
      />

      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 pt-16 sm:pt-20 pb-10 relative z-10">
        {/* MAIN 4-COLUMN FOOTER GRID */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-12 pb-14 sm:pb-16 border-b border-amber-500/15">
          {/* Column 1: Brand Identity, Narrative & Social Channels */}
          <div className="space-y-5">
            <Link href={`/${storeQuery}`} className="inline-flex items-center gap-3 group">
              {logoUrl ? (
                <div className="relative w-10 h-10 shrink-0 overflow-hidden rounded-[6px] border border-amber-500/20 bg-[#0D0906] p-1">
                  <Image
                    src={logoUrl}
                    alt={name}
                    fill
                    sizes="40px"
                    className="object-contain"
                  />
                </div>
              ) : (
                <div
                  className="w-9 h-9 rounded-[6px] flex items-center justify-center font-serif font-bold text-[#0A0A0A] text-base shrink-0"
                  style={{ backgroundColor: goldAccent }}
                >
                  {name
                    .split(' ')
                    .map((w: string) => w[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
              )}
              <span className="font-serif text-xl sm:text-2xl font-normal text-[#F5F5F0] group-hover:text-white transition-colors tracking-tight">
                {name}
              </span>
            </Link>

            <p className="text-zinc-400 text-xs sm:text-[13.5px] leading-[1.78] font-normal max-w-xs">
              {description ||
                'Structured capital partnerships, trade finance, and financial instrument sourcing across East and Southern Africa — investing alongside outcomes, never as lenders.'}
            </p>

            {Array.isArray(socialLinks) && socialLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {socialLinks.map((s: any, i: number) => {
                  const url = typeof s === 'string' ? s : s?.url || '#';
                  const channelLabel = typeof s === 'string' ? 'Social' : s?.channel || 'Channel';
                  return (
                    <motion.a
                      key={i}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      whileHover={{ y: -2 }}
                      aria-label={`Visit ${channelLabel}`}
                      className="w-9 h-9 rounded-[4px] bg-[#0D0906] border border-amber-500/20 hover:border-amber-400/60 flex items-center justify-center text-zinc-400 hover:text-amber-300 transition-colors"
                    >
                      <SocialIcon channel={channelLabel} />
                    </motion.a>
                  );
                })}
              </div>
            )}
          </div>

          {/* Column 2: Navigation Links */}
          <div>
            <div className="flex items-center gap-2.5 mb-6">
              <span className="w-4 h-[1.5px]" style={{ backgroundColor: goldAccent }} />
              <h4
                className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em]"
                style={{ color: goldAccent }}
              >
                Navigation
              </h4>
            </div>

            <ul className="space-y-3.5 text-xs sm:text-[13.5px] text-zinc-400">
              {navItems.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="group inline-flex items-center gap-2 text-zinc-400 hover:text-white transition-colors"
                  >
                    <ArrowRightIcon
                      className="w-3 h-3 opacity-0 -translate-x-1.5 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200"
                      style={{ color: goldAccent }}
                    />
                    <span>{link.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Regional Hubs & Desk Contact */}
          <div>
            <div className="flex items-center gap-2.5 mb-6">
              <span className="w-4 h-[1.5px]" style={{ backgroundColor: goldAccent }} />
              <h4
                className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em]"
                style={{ color: goldAccent }}
              >
                Regional Hubs
              </h4>
            </div>

            <div className="space-y-5">
              {regionalAddresses.map((loc: any, idx: number) => {
                const label = loc?.label || (idx === 0 ? 'Headquarters' : `Hub 0${idx + 1}`);
                const fullAddress = typeof loc === 'string' ? loc : loc?.address;
                const phone = loc?.contactPhone || contactPhone;
                const emailAddr = loc?.contactEmail || contactEmail;
                const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  fullAddress || ''
                )}`;

                return (
                  <div
                    key={idx}
                    className="pl-3.5 border-l border-amber-500/25 hover:border-amber-400/60 transition-colors group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <h5 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-200 flex items-center gap-2">
                        <span className="truncate">{label}</span>
                        {(loc?.isMain || idx === 0) && (
                          <span
                            className="px-1.5 py-0.5 rounded-[3px] text-[8px] font-semibold border border-amber-500/30 bg-amber-500/10 shrink-0"
                            style={{ color: goldAccent }}
                          >
                            HQ
                          </span>
                        )}
                      </h5>

                      {fullAddress && (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open location in Google Maps"
                          className="font-mono text-[9px] uppercase tracking-wider text-zinc-500 hover:text-amber-300 inline-flex items-center gap-1 transition-colors shrink-0"
                        >
                          <span>Map</span>
                          <ArrowTopRightOnSquareIcon className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <ul className="space-y-2 text-xs text-zinc-400">
                      {fullAddress && (
                        <li className="flex items-start gap-2">
                          <MapPinIcon
                            className="w-3.5 h-3.5 shrink-0 mt-0.5"
                            style={{ color: goldAccent }}
                          />
                          <span className="leading-relaxed text-zinc-300">{fullAddress}</span>
                        </li>
                      )}

                      {phone && (
                        <li className="flex items-center gap-2">
                          <PhoneIcon
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: goldAccent }}
                          />
                          <a
                            href={`tel:${phone}`}
                            className="hover:text-white transition-colors"
                          >
                            {phone}
                          </a>
                        </li>
                      )}

                      {emailAddr && (
                        <li className="flex items-center gap-2 min-w-0">
                          <EnvelopeIcon
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: goldAccent }}
                          />
                          <a
                            href={`mailto:${emailAddr}`}
                            className="hover:text-white transition-colors truncate"
                          >
                            {emailAddr}
                          </a>
                        </li>
                      )}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Column 4: Briefings & Dispatch Signup */}
          <div>
            <div className="flex items-center gap-2.5 mb-6">
              <span className="w-4 h-[1.5px]" style={{ backgroundColor: goldAccent }} />
              <h4
                className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em]"
                style={{ color: goldAccent }}
              >
                Market Briefings
              </h4>
            </div>

            <p className="text-zinc-400 text-xs sm:text-[13.5px] mb-5 leading-[1.75] font-normal">
              Receive periodic deal notes, capital structuring insights, and regional briefings.
            </p>

            <form onSubmit={handleNewsletterSubmit} className="relative">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                aria-label="Newsletter Email Address"
                className="w-full h-11 sm:h-12 bg-[#0D0906] border border-amber-500/20 focus:border-amber-400 rounded-[4px] pl-3.5 pr-12 text-xs sm:text-sm text-white placeholder:text-zinc-600 focus:outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={isSubscribed}
                aria-label="Subscribe to Briefings"
                style={{ backgroundColor: isSubscribed ? '#059669' : goldAccent }}
                className="absolute right-1.5 top-1.5 bottom-1.5 px-3 rounded-[3px] text-[#0A0A0A] hover:brightness-110 transition-all flex items-center justify-center"
              >
                {isSubscribed ? (
                  <CheckIcon className="w-4 h-4 stroke-[2.5] text-white" />
                ) : (
                  <ArrowRightIcon className="w-4 h-4 stroke-[2.5]" />
                )}
              </button>
            </form>

            {isSubscribed && (
              <p className="text-[11px] font-mono text-emerald-400 mt-2.5">
                Subscribed to market briefings.
              </p>
            )}

            <div className="mt-5 pt-4 border-t border-amber-500/10 flex items-center gap-2">
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: goldAccent }}
              />
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                Desk Operations Active
              </span>
            </div>
          </div>
        </div>

        {/* BOTTOM LEGAL & ATTRIBUTION BAR */}
        <div className="pt-7 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 text-center sm:text-left">
            &copy; {new Date().getFullYear()} {name}. All Rights Reserved.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-6 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
            <Link href={`/companyprofile/faq${storeQuery}`} className="hover:text-amber-300 transition-colors">
              FAQ
            </Link>
            <Link href={`/companyprofile/sitemap.xml${storeQuery}`} className="hover:text-amber-300 transition-colors">
              Sitemap
            </Link>
            <span className="inline-flex items-center gap-1.5 text-zinc-600">
              <span>Powered by</span>
              <a
                href="https://salesmanpro.store"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-amber-300 transition-colors"
                style={{ color: `${goldAccent}CC` }}
              >
                salesmanpro.store
              </a>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}