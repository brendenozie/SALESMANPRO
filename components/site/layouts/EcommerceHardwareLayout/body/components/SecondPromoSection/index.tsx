'use client';

import React from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { EditableElement } from '@/components/site/EditableElement';
import {
  ArrowUpRightIcon,
  CpuChipIcon,
  SparklesIcon,
  ShieldCheckIcon,
  BoltIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/solid';
import { useStoreContext } from '@/contexts/StoreContext';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import { IPromotion } from '@/types/typings';

export interface SecondPromoSectionProps {
  promotions: IPromotion[];
}

export default function HardwareFeaturePromo({
  promotions,
}: SecondPromoSectionProps) {
  const resolveDestination = useThemeDestination();
  const { storeFormData } = useStoreContext();
  const primary = storeFormData?.themeSettings?.primaryColor || '#F59E0B';
  const secondary = storeFormData?.themeSettings?.secondaryColor || '#0EA5E9';

  const promo = promotions?.[1] || {
    title: 'Precision Site Systems',
    description:
      'Deploy industrial-grade performance across your entire workspace. Our reinforced power systems are engineered for zero-downtime operations in high-load environments.',
    ctaText: 'Secure Inventory',
    ctaLink: '/hardwareecommerce/products',
    bannerUrl: 'https://images.unsplash.com/photo-1581094288338-2314dddb7ecc',
  };

  const href = resolveDestination(
    promo.destination,
    promo.ctaLink || '/hardwareecommerce/products'
  );

  return (
    <section
      aria-label="Featured Hardware Technical Bulletin"
      className="relative w-full py-12 sm:py-18 lg:py-24 bg-white dark:bg-[#09090b] border-t border-zinc-100 dark:border-zinc-900 overflow-hidden transition-colors duration-300"
    >
      {/* Precision Blueprint Grid Overlay */}
      <div
        className="absolute inset-0 opacity-[0.03] dark:opacity-[0.055] pointer-events-none text-zinc-900 dark:text-white"
        style={{
          backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
          backgroundSize: '36px 36px',
        }}
      />

      {/* Ambient Brand Spotlight */}
      <div
        className="absolute -top-24 left-1/3 w-[340px] sm:w-[520px] h-[340px] sm:h-[520px] rounded-full blur-[130px] opacity-12 dark:opacity-20 pointer-events-none"
        style={{ backgroundColor: primary }}
      />

      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="relative rounded-2xl sm:rounded-3xl lg:rounded-[2.25rem] overflow-hidden bg-gradient-to-br from-zinc-50 via-white to-zinc-100/90 dark:from-zinc-900 dark:via-[#121215] dark:to-zinc-950 border border-zinc-200/90 dark:border-zinc-800/90 shadow-lg dark:shadow-2xl grid grid-cols-1 lg:grid-cols-12 items-stretch"
        >
          {/* Top Brand Accent Bar */}
          <div
            className="absolute top-0 inset-x-0 h-1 z-30"
            style={{ backgroundColor: primary }}
          />

          {/* =================================================================
              LEFT / TOP: INDUSTRIAL VISUAL STAGE (6 Cols on Desktop)
          ================================================================== */}
          <div className="lg:col-span-6 relative order-1 overflow-hidden group min-h-[260px] xs:min-h-[310px] sm:min-h-[380px] lg:min-h-[540px] xl:min-h-[600px] bg-zinc-950 border-b lg:border-b-0 lg:border-r border-zinc-200/80 dark:border-zinc-800/90">
            <EditableElement
              targetId="home.secondPromo.imageUrl"
              componentKey="SecondPromoSection"
              elementKey="imageUrl"
              label="Second Promo Image"
              fieldType="image"
              defaultValue={promo.bannerUrl}
              className="w-full h-full block"
            >
              <motion.img
                initial={{ scale: 1.08 }}
                whileInView={{ scale: 1 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                src={
                  promo.bannerUrl ||
                  'https://images.unsplash.com/photo-1581094288338-2314dddb7ecc'
                }
                alt={promo.title || 'Featured Hardware System'}
                className="w-full h-full object-cover object-center grayscale-[0.25] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-700"
              />
            </EditableElement>

            {/* Atmospheric Scrim for Crisp Badge Contrast */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/20 pointer-events-none" />

            {/* Top Telemetry Pill */}
            <div className="absolute top-4 left-4 sm:top-6 sm:left-6 z-20 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-950/75 backdrop-blur-md border border-white/15 font-mono text-[10px] font-bold uppercase tracking-widest text-white/90">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: primary }}
              />
              <span>SYS // FEATURE-02</span>
            </div>

            {/* Bottom-Docked System Status Telemetry Card */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ delay: 0.15, duration: 0.4 }}
              className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-auto z-20"
            >
              <div className="bg-zinc-950/85 dark:bg-zinc-950/90 backdrop-blur-md border border-white/15 rounded-xl sm:rounded-2xl p-3.5 sm:p-5 shadow-2xl flex items-center gap-3.5 sm:gap-4">
                <div className="relative flex-shrink-0">
                  <div
                    className="absolute inset-0 rounded-xl animate-ping opacity-25"
                    style={{ backgroundColor: primary }}
                  />
                  <div
                    className="relative w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center border border-white/10"
                    style={{ backgroundColor: `${primary}22` }}
                  >
                    <CpuChipIcon
                      className="w-5 h-5 sm:w-6 sm:h-6"
                      style={{ color: primary }}
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-400">
                      System Status
                    </span>
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: secondary }}
                    />
                  </div>
                  <p className="font-black text-base sm:text-xl text-white uppercase tracking-tight leading-tight">
                    Operational &amp; Ready
                  </p>
                </div>
              </div>
            </motion.div>
          </div>

          {/* =================================================================
              RIGHT / BOTTOM: TECHNICAL SPECS & COPY (6 Cols on Desktop)
          ================================================================== */}
          <div className="lg:col-span-6 order-2 p-6 sm:p-10 md:p-14 lg:p-16 xl:p-20 flex flex-col justify-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.45 }}
              className="max-w-xl"
            >
              {/* Technical Bulletin Pill */}
              <div
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.22em] mb-4 sm:mb-5"
                style={{
                  backgroundColor: `${primary}18`,
                  borderColor: `${primary}45`,
                  color: primary,
                }}
              >
                <SparklesIcon className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Technical Bulletin</span>
              </div>

              {/* Fluid Proportional Headline */}
              <EditableElement
                targetId="home.secondPromo.title"
                componentKey="SecondPromoSection"
                elementKey="title"
                label="Second Promo Title"
                defaultValue={promo.title}
              >
                <h2 className="text-[clamp(1.9rem,4.4vw,4rem)] font-black text-zinc-900 dark:text-white leading-[0.96] tracking-tight uppercase mb-4 sm:mb-6">
                  {promo.title}
                </h2>
              </EditableElement>

              {/* Description with Left Brand Accent */}
              <EditableElement
                targetId="home.secondPromo.description"
                componentKey="SecondPromoSection"
                elementKey="description"
                label="Second Promo Description"
                defaultValue={promo.description}
              >
                <p
                  className="text-xs sm:text-sm md:text-base text-zinc-600 dark:text-zinc-400 font-medium leading-relaxed border-l-4 pl-4 sm:pl-5 mb-6 sm:mb-8"
                  style={{ borderColor: primary }}
                >
                  {promo.description}
                </p>
              </EditableElement>

              {/* Compact Spec Highlights Row */}
              <div className="grid grid-cols-1 xs:grid-cols-2 gap-2.5 sm:gap-3 mb-7 sm:mb-9">
                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-zinc-100/80 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                  <ShieldCheckIcon
                    className="w-4 h-4 flex-shrink-0"
                    style={{ color: primary }}
                  />
                  <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                    ISO 9001 Compliant
                  </span>
                </div>

                <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-zinc-100/80 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                  <span className="relative flex h-2 w-2 flex-shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
                  </span>
                  <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                    Limited Stock: 14 Units
                  </span>
                </div>
              </div>

              {/* Action Row: Primary CTA + Secondary Quick Link */}
              <div className="flex flex-col xs:flex-row sm:flex-wrap items-stretch xs:items-center gap-3 sm:gap-4">
                <Link href={href} className="sm:flex-initial min-w-[180px]">
                  <motion.span
                    whileHover={{ scale: 1.015 }}
                    whileTap={{ scale: 0.985 }}
                    className="w-full inline-flex items-center justify-center gap-3 px-6 py-3.5 sm:px-8 sm:py-4 rounded-xl sm:rounded-2xl font-extrabold uppercase tracking-[0.14em] text-xs text-white shadow-md hover:shadow-xl transition-all cursor-pointer"
                    style={{ backgroundColor: primary }}
                  >
                    <WrenchScrewdriverIcon className="w-4 h-4 flex-shrink-0" />
                    <EditableElement
                      targetId="home.secondPromo.ctaText"
                      componentKey="SecondPromoSection"
                      elementKey="ctaText"
                      label="Second Promo CTA"
                      defaultValue={promo.ctaText || 'Secure Inventory'}
                      inline
                    >
                      <span>{promo.ctaText || 'Secure Inventory'}</span>
                    </EditableElement>
                    <ArrowUpRightIcon className="w-4 h-4 flex-shrink-0" />
                  </motion.span>
                </Link>

                <Link
                  href="/hardwareecommerce/specs"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 sm:px-6 sm:py-4 rounded-xl sm:rounded-2xl border border-zinc-300 dark:border-zinc-700/90 bg-white/70 dark:bg-zinc-900/70 text-zinc-800 dark:text-zinc-200 font-bold uppercase tracking-wider text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all"
                >
                  <BoltIcon
                    className="w-4 h-4 flex-shrink-0"
                    style={{ color: secondary }}
                  />
                  <span>View Spec Sheet</span>
                </Link>
              </div>
            </motion.div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}