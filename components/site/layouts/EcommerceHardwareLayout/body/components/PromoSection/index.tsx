'use client';

import React from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { EditableElement } from '@/components/site/EditableElement';
import {
  ArrowUpRightIcon,
  BoltIcon,
  Square3Stack3DIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/solid';
import { useStoreContext } from '@/contexts/StoreContext';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import { IPromotion } from '@/types/typings';

export default function HardwarePromoSection({
  promotions,
}: {
  promotions: IPromotion[];
}) {
  const { storeFormData } = useStoreContext();
  const resolveDestination = useThemeDestination();
  const primary = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  if (!promotions || promotions.length === 0) return null;

  // =========================================================================
  // 1. SINGLE PROMO: FLAGSHIP INDUSTRIAL SPOTLIGHT BANNER
  // =========================================================================
  if (promotions.length === 1) {
    const promo = promotions[0];
    const idx = 0;
    const href = resolveDestination(
      promo.destination,
      promo.ctaLink || '/hardwareecommerce/products'
    );

    return (
      <section
        aria-label="Featured Hardware Promotion"
        className="w-full py-12 sm:py-16 lg:py-24 bg-white dark:bg-[#09090b] border-t border-zinc-100 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
      >
        <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="group relative rounded-2xl sm:rounded-3xl lg:rounded-[2.25rem] overflow-hidden bg-gradient-to-br from-zinc-50 via-white to-zinc-100/90 dark:from-zinc-900 dark:via-[#121215] dark:to-zinc-950 border border-zinc-200/90 dark:border-zinc-800/90 shadow-lg dark:shadow-2xl grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[440px] sm:min-h-[500px] lg:min-h-[540px]"
          >
            {/* Top Brand Accent Bar */}
            <div
              className="absolute top-0 inset-x-0 h-1 z-30"
              style={{ backgroundColor: primary }}
            />

            {/* Precision Blueprint Grid Overlay */}
            <div
              className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none text-zinc-900 dark:text-white"
              style={{
                backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
                backgroundSize: '36px 36px',
              }}
            />

            {/* Ambient Spotlight */}
            <div
              className="absolute -left-20 -bottom-20 w-[300px] sm:w-[440px] h-[300px] sm:h-[440px] rounded-full blur-[110px] opacity-15 dark:opacity-20 pointer-events-none"
              style={{ backgroundColor: primary }}
            />

            {/* --- LEFT COPY & CTA COLUMN --- */}
            <div className="lg:col-span-7 order-2 lg:order-1 relative z-20 p-6 sm:p-10 md:p-14 lg:p-16 xl:p-20 flex flex-col justify-center">
              {/* Eyebrow Pill */}
              <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-zinc-200/70 dark:bg-zinc-800/80 border border-zinc-300/60 dark:border-zinc-700/70 mb-4 sm:mb-5">
                <BoltIcon
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0"
                  style={{ color: primary }}
                />
                <span className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.24em] text-zinc-700 dark:text-zinc-300">
                  Project Ready Solution
                </span>
              </div>

              {/* Fluid Proportional Headline */}
              <h2 className="text-[clamp(1.9rem,4.6vw,4.25rem)] font-black text-zinc-900 dark:text-white leading-[0.96] tracking-tight uppercase mb-4 sm:mb-5">
                <EditableElement
                  targetId={`home.promo.secondary.${idx}.title`}
                  componentKey="PromoSection"
                  elementKey={`secondary.${idx}.title`}
                  label={`Promo ${idx + 1} Title`}
                  defaultValue={promo.title}
                >
                  {promo.title}
                </EditableElement>
              </h2>

              {/* Description */}
              <p className="text-xs sm:text-sm md:text-base text-zinc-600 dark:text-zinc-400 max-w-xl font-medium leading-relaxed mb-6 sm:mb-8">
                <EditableElement
                  targetId={`home.promo.secondary.${idx}.description`}
                  componentKey="PromoSection"
                  elementKey={`secondary.${idx}.description`}
                  label={`Promo ${idx + 1} Description`}
                  defaultValue={promo.description}
                >
                  {promo.description}
                </EditableElement>
              </p>

              {/* Trust Badges + CTA */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
                <Link href={href} className="w-full sm:w-auto">
                  <motion.span
                    whileHover={{ scale: 1.015 }}
                    whileTap={{ scale: 0.985 }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3.5 sm:px-8 sm:py-4 rounded-xl sm:rounded-2xl font-extrabold uppercase tracking-[0.14em] text-xs text-white shadow-md hover:shadow-xl transition-all cursor-pointer"
                    style={{ backgroundColor: primary }}
                  >
                    <EditableElement
                      targetId={`home.promo.secondary.${idx}.ctaText`}
                      componentKey="PromoSection"
                      elementKey={`secondary.${idx}.ctaText`}
                      label={`Promo ${idx + 1} CTA`}
                      defaultValue={promo.ctaText}
                      inline
                    >
                      <span>{promo.ctaText || 'Get Quote'}</span>
                    </EditableElement>
                    <ArrowUpRightIcon className="w-4 h-4 flex-shrink-0" />
                  </motion.span>
                </Link>

                <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-zinc-500 dark:text-zinc-400">
                  <ShieldCheckIcon
                    className="w-4 h-4 flex-shrink-0"
                    style={{ color: primary }}
                  />
                  <span>Contractor &amp; Bulk Ready</span>
                </div>
              </div>
            </div>

            {/* --- RIGHT VISUAL STAGE --- */}
            <div className="lg:col-span-5 order-1 lg:order-2 relative min-h-[240px] sm:min-h-[320px] lg:min-h-full overflow-hidden bg-zinc-900">
              <Image
                src={
                  promo.bannerUrl ||
                  'https://images.unsplash.com/photo-1581244276891-6bc618f3a697'
                }
                alt={promo.title || 'Hardware Promotion'}
                fill
                sizes="(max-width: 1024px) 100vw, 45vw"
                className="object-cover object-center grayscale-[0.25] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-700 ease-out"
              />
              {/* Seamless Edge Blend Gradient */}
              <div className="hidden lg:block absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-zinc-50 dark:from-[#121215] to-transparent pointer-events-none" />
              <div className="lg:hidden absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-zinc-50 dark:from-[#121215] to-transparent pointer-events-none" />

              {/* Telemetry Tag */}
              <div className="absolute top-4 right-4 z-20 px-3 py-1 rounded-full bg-zinc-950/75 backdrop-blur-md border border-white/15 font-mono text-[10px] font-bold uppercase tracking-widest text-white/90">
                SPEC // 01
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    );
  }

  // =========================================================================
  // 2. MULTI PROMO: ADAPTIVE BENTO GRID (2 OR 3 ITEMS)
  // =========================================================================
  const displayed = promotions.slice(0, 3);
  const isTwoItems = displayed.length === 2;

  return (
    <section
      aria-label="Department Spotlights"
      className="w-full py-12 sm:py-16 lg:py-24 bg-white dark:bg-[#09090b] border-t border-zinc-100 dark:border-zinc-900 transition-colors duration-300"
    >
      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 sm:gap-5 lg:gap-6">
          {displayed.map((item, index) => {
            const isFeatured = index === 0;
            const href = resolveDestination(
              item.destination,
              item.ctaLink || '/hardwareecommerce/products'
            );

            // Balanced column spans for 2-item vs 3-item layouts
            const colSpanClass = isTwoItems
              ? 'md:col-span-1 lg:col-span-6'
              : isFeatured
                ? 'md:col-span-2 lg:col-span-6'
                : 'md:col-span-1 lg:col-span-3';

            return (
              <motion.article
                key={item.id || index}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.4, delay: index * 0.08 }}
                className={`group relative rounded-2xl sm:rounded-3xl overflow-hidden border border-zinc-200/90 dark:border-zinc-800/90 bg-zinc-950 shadow-md hover:shadow-2xl transition-all duration-300 hover:-translate-y-1 min-h-[380px] sm:min-h-[440px] lg:min-h-[520px] xl:min-h-[560px] flex flex-col justify-between ${colSpanClass}`}
              >
                {/* Top Hover Accent Line */}
                <div
                  className="absolute top-0 inset-x-0 h-1 origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 z-30"
                  style={{ backgroundColor: primary }}
                />

                {/* Background Photography */}
                <Image
                  src={
                    item.bannerUrl ||
                    'https://images.unsplash.com/photo-1530124566582-a618bc2615ad'
                  }
                  alt={item.title || 'Hardware Spotlight'}
                  fill
                  sizes={
                    isFeatured
                      ? '(max-width: 1024px) 100vw, 50vw'
                      : '(max-width: 768px) 100vw, 25vw'
                  }
                  className="object-cover object-center grayscale-[0.2] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-700 ease-out"
                />

                {/* Multi-Stop Readability Scrim */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-black/15 pointer-events-none" />

                {/* Top Telemetry & Icon Header */}
                <div className="relative z-20 flex items-center justify-between p-5 sm:p-7">
                  <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/90">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: primary }}
                    />
                    {String(index + 1).padStart(2, '0')} // SPOTLIGHT
                  </span>

                  <span className="w-9 h-9 rounded-xl bg-black/50 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/75 group-hover:text-white transition-colors">
                    <Square3Stack3DIcon className="w-4 h-4" />
                  </span>
                </div>

                {/* Bottom Docked Copy & CTA */}
                <div className="relative z-20 p-5 sm:p-7 lg:p-8 flex flex-col items-start">
                  <div className="flex items-center gap-2.5 mb-2.5 sm:mb-3">
                    <span
                      className="h-0.5 w-6 rounded-full"
                      style={{ backgroundColor: primary }}
                    />
                    <span
                      className="font-mono text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.24em]"
                      style={{ color: primary }}
                    >
                      Department Spotlight
                    </span>
                  </div>

                  <h3
                    className={`font-black text-white leading-[0.98] tracking-tight uppercase mb-3 ${isFeatured
                        ? 'text-[clamp(1.75rem,3.4vw,3.25rem)]'
                        : 'text-[clamp(1.5rem,2.4vw,2.35rem)]'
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

                  <p className="text-zinc-300 text-xs sm:text-sm font-medium leading-relaxed line-clamp-2 max-w-md mb-5 sm:mb-6">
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

                  <Link
                    href={href}
                    className="group/btn w-full sm:w-auto inline-flex items-center justify-between sm:justify-start gap-3 px-5 py-3 sm:px-6 sm:py-3.5 rounded-xl bg-white text-zinc-950 font-extrabold text-xs uppercase tracking-[0.14em] shadow-md hover:shadow-xl transition-all"
                  >
                    <EditableElement
                      targetId={`home.promo.items.${index}.ctaText`}
                      componentKey="PromoSection"
                      elementKey={`items.${index}.ctaText`}
                      label={`Promo ${index + 1} CTA`}
                      defaultValue={item.ctaText}
                      inline
                    >
                      <span>{item.ctaText || 'View Series'}</span>
                    </EditableElement>
                    <span
                      className="w-6 h-6 rounded-lg flex items-center justify-center text-white transition-transform duration-200 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5"
                      style={{ backgroundColor: primary }}
                    >
                      <ArrowUpRightIcon className="w-3.5 h-3.5" />
                    </span>
                  </Link>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}