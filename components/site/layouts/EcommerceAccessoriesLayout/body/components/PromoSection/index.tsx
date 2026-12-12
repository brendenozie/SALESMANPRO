'use client';

import React from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { EditableElement } from '@/components/site/EditableElement';
import {
  BoltIcon,
  ArrowUpRightIcon,
  SparklesIcon,
  CheckBadgeIcon,
  WrenchScrewdriverIcon
} from '@heroicons/react/24/solid';
import { useStoreContext } from '@/contexts/StoreContext';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { resolveContentDestination } from '@/lib/website-builder/destination-registry';
import { IPromotion } from '@/types/typings';

export default function AutomotivePromoSection({ promotions }: { promotions: IPromotion[] }) {
  const { storeFormData } = useStoreContext();
  const { buildUrl, tenantSlug } = useEditableContent();
  const primary = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  const resolvePromoHref = (promo: IPromotion) => {
    const resolved = resolveContentDestination({
      destination: promo.destination,
      legacyCtaLink: promo.ctaLink,
      category: storeFormData?.category,
      variant: storeFormData?.variant,
      tenantSlug: tenantSlug || storeFormData?.slug
    });
    return resolved.url || buildUrl(resolved.relativePath);
  };

  if (!promotions || promotions.length === 0) return null;

  /* -------------------------------------------------------------------------- */
  /* SINGLE PROMO: FLAGSHIP PERFORMANCE FEATURE BANNER                          */
  /* -------------------------------------------------------------------------- */
  if (promotions.length === 1) {
    const promo = promotions[0];
    const idx = 0;

    return (
      <section
        style={{ '--promo-accent': primary } as React.CSSProperties}
        className="relative py-12 sm:py-16 lg:py-24 bg-white dark:bg-[#09090b] overflow-hidden border-t border-zinc-200/80 dark:border-zinc-900 transition-colors duration-300"
      >
        {/* Subtle Architectural Dot Grid */}
        <div
          className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
            backgroundSize: '32px 32px'
          }}
        />

        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="relative rounded-2xl sm:rounded-3xl lg:rounded-[2.25rem] overflow-hidden bg-gradient-to-br from-zinc-100 via-zinc-50 to-white dark:from-[#0f0f12] dark:via-zinc-900/95 dark:to-[#09090b] border border-zinc-200/90 dark:border-zinc-800/90 shadow-2xl shadow-zinc-200/70 dark:shadow-black/60 grid grid-cols-1 lg:grid-cols-12 min-h-[480px] lg:min-h-[540px] group"
          >
            {/* Dynamic Top Hover Border Line */}
            <div
              className="absolute top-0 inset-x-0 h-1 origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-700 ease-out z-30"
              style={{ backgroundColor: primary }}
            />

            {/* Ambient Accent Glow */}
            <div
              className="absolute -bottom-28 -left-24 w-[320px] sm:w-[480px] h-[320px] sm:h-[480px] rounded-full opacity-15 dark:opacity-20 blur-[120px] pointer-events-none z-0"
              style={{ backgroundColor: primary }}
            />

            {/* Left Column: Editorial Content & Action */}
            <div className="relative z-20 lg:col-span-6 p-6 sm:p-10 md:p-14 lg:p-16 xl:p-20 flex flex-col justify-center order-2 lg:order-1">
              {/* Eyebrow Badge */}
              <div className="inline-flex items-center gap-2.5 self-start px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-zinc-950/90 border border-zinc-200/80 dark:border-zinc-800 shadow-sm mb-5">
                <BoltIcon className="w-4 h-4" style={{ color: primary }} />
                <span className="font-mono text-[10px] sm:text-xs font-black uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
                  Featured Performance Kit
                </span>
              </div>

              {/* Headline */}
              <h2 className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white leading-[0.96] tracking-tight uppercase mb-4 sm:mb-5">
                <EditableElement
                  targetId={`home.promo.secondary.${idx}.title`}
                  componentKey="PromoSection"
                  elementKey={`secondary.${idx}.title`}
                  label={`Promo ${idx + 2} Title`}
                  defaultValue={promo.title}
                >
                  {promo.title}
                </EditableElement>
              </h2>

              {/* Description */}
              {promo.description && (
                <p
                  className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 max-w-xl font-medium leading-relaxed border-l-2 pl-4 sm:pl-5 mb-6 sm:mb-8"
                  style={{ borderColor: primary }}
                >
                  <EditableElement
                    targetId={`home.promo.secondary.${idx}.description`}
                    componentKey="PromoSection"
                    elementKey={`secondary.${idx}.description`}
                    label={`Promo ${idx + 2} Description`}
                    defaultValue={promo.description}
                  >
                    {promo.description}
                  </EditableElement>
                </p>
              )}

              {/* Micro Assurance Row */}
              <div className="flex flex-wrap items-center gap-4 sm:gap-6 mb-7 sm:mb-9 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckBadgeIcon className="w-4 h-4" style={{ color: primary }} />
                  Direct Bolt-On Spec
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <WrenchScrewdriverIcon className="w-4 h-4" style={{ color: primary }} />
                  Dyno & Track Validated
                </span>
              </div>

              {/* Primary CTA */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Link href={resolvePromoHref(promo)} className="sm:w-auto">
                  <motion.span
                    whileHover={{ scale: 1.02, y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-7 sm:px-9 py-4 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-extrabold text-xs uppercase tracking-[0.18em] shadow-lg shadow-zinc-950/15 dark:shadow-white/10 hover:opacity-95 transition-all cursor-pointer group/btn"
                  >
                    <EditableElement
                      targetId={`home.promo.secondary.${idx}.ctaText`}
                      componentKey="PromoSection"
                      elementKey={`secondary.${idx}.ctaText`}
                      label={`Promo ${idx + 2} CTA`}
                      defaultValue={promo.ctaText}
                      inline
                    >
                      <span>{promo.ctaText || 'Explore Performance Kit'}</span>
                    </EditableElement>
                    <ArrowUpRightIcon
                      className="w-4 h-4 transition-transform duration-300 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5"
                      style={{ color: primary }}
                    />
                  </motion.span>
                </Link>
              </div>
            </div>

            {/* Right Column: Visual Stage */}
            <div className="relative lg:col-span-6 min-h-[260px] sm:min-h-[340px] lg:min-h-full overflow-hidden order-1 lg:order-2">
              <img
                src={
                  promo.bannerUrl ||
                  'https://images.unsplash.com/photo-1581244276891-6bc618f3a697'
                }
                alt={promo.title || 'Featured Automotive Promotion'}
                className="absolute inset-0 w-full h-full object-cover scale-105 group-hover:scale-100 transition-transform duration-1000 ease-out"
              />

              {/* Subtle Edge Vignette for Seamless Transition */}
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-100 via-transparent to-black/20 dark:from-[#0f0f12] dark:via-transparent dark:to-black/30 lg:bg-gradient-to-r lg:from-zinc-100 lg:via-zinc-100/20 lg:to-transparent dark:lg:from-[#0f0f12] dark:lg:via-[#0f0f12]/25 dark:lg:to-transparent" />

              {/* Floating Telemetry Status Pill */}
              <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-950/80 backdrop-blur-md border border-white/15 text-white shadow-lg">
                <span
                  className="w-2 h-2 rounded-full animate-pulse"
                  style={{ backgroundColor: primary }}
                />
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
                  SYS.SPEC // ACTIVE
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    );
  }

  /* -------------------------------------------------------------------------- */
  /* MULTI PROMO: PROPORTIONAL MOTORSPORT BENTO GRID                            */
  /* -------------------------------------------------------------------------- */
  const displayed = promotions.slice(0, 3);
  const isTwoItems = displayed.length === 2;

  return (
    <section
      style={{ '--promo-accent': primary } as React.CSSProperties}
      className="relative py-14 sm:py-20 lg:py-24 bg-zinc-50/70 dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px'
        }}
      />

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 sm:mb-12 gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 mb-3.5">
              <SparklesIcon className="w-3.5 h-3.5" style={{ color: primary }} />
              <span className="font-mono text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
                Curated Component Systems
              </span>
            </div>

            <h2 className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white uppercase tracking-tight leading-[0.96]">
              Performance{' '}
              <span style={{ color: primary }}>
                Kits & Series
              </span>
            </h2>
          </div>

          <span className="font-mono text-xs font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
            {String(displayed.length).padStart(2, '0')} Featured Campaigns
          </span>
        </div>

        {/* Adaptive Bento Grid */}
        <div
          className={
            isTwoItems
              ? 'grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6'
              : 'grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6'
          }
        >
          {displayed.map((item, index) => {
            const isHeroTile = !isTwoItems && index === 0;

            // Proportional column spans:
            // - 2 items: 50% / 50%
            // - 3 items: Hero tile spans 6 cols on lg, secondary tiles span 3 cols each (12 cols total on 1 row!)
            const colSpanClass = isTwoItems
              ? 'h-[380px] sm:h-[440px] lg:h-[500px]'
              : isHeroTile
                ? 'lg:col-span-6 h-[400px] sm:h-[460px] lg:h-[540px]'
                : 'lg:col-span-3 h-[360px] sm:h-[420px] lg:h-[540px]';

            return (
              <motion.article
                key={item.id || index}
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.08, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                viewport={{ once: true, amount: 0.15 }}
                className={`relative rounded-2xl sm:rounded-3xl overflow-hidden group border border-zinc-200/90 dark:border-zinc-800/90 bg-zinc-900 shadow-lg hover:shadow-2xl hover:shadow-zinc-950/20 dark:hover:shadow-black/70 transition-all duration-500 flex flex-col justify-between ${colSpanClass}`}
              >
                {/* Background Image */}
                <img
                  src={
                    item.bannerUrl ||
                    'https://images.unsplash.com/photo-1530124566582-a618bc2615ad'
                  }
                  alt={item.title || 'Automotive Promotion'}
                  className="absolute inset-0 w-full h-full object-cover brightness-[0.72] group-hover:brightness-[0.82] group-hover:scale-105 transition-all duration-1000 ease-out"
                />

                {/* Legibility Gradient Vignette */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-black/15" />

                {/* Top Accent Border on Hover */}
                <div
                  className="absolute top-0 inset-x-0 h-1 scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-500 z-20"
                  style={{ backgroundColor: primary }}
                />

                {/* Top Telemetry Row */}
                <div className="relative z-10 flex items-center justify-between p-5 sm:p-7">
                  <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: primary }}
                    />
                    SYS-{String(index + 1).padStart(2, '0')}
                  </span>

                  <Link
                    href={resolvePromoHref(item)}
                    aria-label={item.title || 'Open promotion'}
                    className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md border border-white/20 flex items-center justify-center text-white group-hover:bg-white group-hover:text-zinc-950 transition-all duration-300"
                  >
                    <ArrowUpRightIcon className="w-4 h-4" />
                  </Link>
                </div>

                {/* Bottom Content Dock */}
                <div className="relative z-10 p-5 sm:p-7 lg:p-8 flex flex-col justify-end">
                  <div className="flex items-center gap-2.5 mb-3">
                    <span
                      className="w-6 h-0.5 rounded-full"
                      style={{ backgroundColor: primary }}
                    />
                    <span
                      className="font-mono text-[10px] font-black uppercase tracking-[0.24em]"
                      style={{ color: primary }}
                    >
                      System Spotlight
                    </span>
                  </div>

                  <h3
                    className={`font-black text-white leading-[1.02] tracking-tight uppercase mb-3 ${isHeroTile || isTwoItems
                        ? 'text-2xl sm:text-4xl lg:text-5xl'
                        : 'text-2xl sm:text-3xl'
                      }`}
                  >
                    <EditableElement
                      targetId={`home.promo.items.${index}.title`}
                      componentKey="PromoSection"
                      elementKey={`items.${index}.title`}
                      label={`Promo ${index + 1} Title`}
                      defaultValue={item.title}
                    >
                      {item.title}
                    </EditableElement>
                  </h3>

                  {item.description && (
                    <p className="text-zinc-300 text-xs sm:text-sm mb-5 line-clamp-2 font-medium leading-relaxed max-w-lg">
                      <EditableElement
                        targetId={`home.promo.items.${index}.description`}
                        componentKey="PromoSection"
                        elementKey={`items.${index}.description`}
                        label={`Promo ${index + 1} Description`}
                        defaultValue={item.description}
                      >
                        {item.description}
                      </EditableElement>
                    </p>
                  )}

                  <div>
                    <Link
                      href={resolvePromoHref(item)}
                      className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-white text-zinc-950 font-extrabold text-[11px] uppercase tracking-[0.16em] shadow-md hover:opacity-95 transition-all active:scale-95 group/link"
                    >
                      <EditableElement
                        targetId={`home.promo.items.${index}.ctaText`}
                        componentKey="PromoSection"
                        elementKey={`items.${index}.ctaText`}
                        label={`Promo ${index + 1} CTA`}
                        defaultValue={item.ctaText}
                        inline
                      >
                        <span>{item.ctaText || 'Explore Series'}</span>
                      </EditableElement>
                      <ArrowUpRightIcon
                        className="w-3.5 h-3.5 transition-transform duration-300 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5"
                        style={{ color: primary }}
                      />
                    </Link>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}