'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { EditableElement } from '@/components/site/EditableElement';
import {
  ArrowUpRightIcon,
  FireIcon,
  ShieldCheckIcon,
  Cog8ToothIcon,
  BoltIcon,
  CheckBadgeIcon
} from '@heroicons/react/24/solid';
import { useStoreContext } from '@/contexts/StoreContext';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import { IPromotion } from '@/types/typings';

export interface SecondPromoSectionProps {
  promotions: IPromotion[];
}

export default function AutomotiveFeaturePromo({ promotions }: SecondPromoSectionProps) {
  const resolveDestination = useThemeDestination();
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  const promo = promotions?.[1] || {
    title: 'Peak Performance Tuning',
    description:
      'Unlock maximum horsepower and reliability with our premium aftermarket selection. Engineered for the streets, track-tested for durability, and built to push redline limits.',
    ctaText: 'Upgrade Ride',
    ctaLink: '/automotiveecommerce/products',
    bannerUrl:
      'https://images.unsplash.com/photo-1610647752706-3bb12232b3ab?q=80&w=2000&auto=format&fit=crop'
  };

  const destinationHref = resolveDestination(
    promo.destination,
    promo.ctaLink || '/automotiveecommerce/products'
  );

  return (
    <section
      style={{ '--primary-color': primaryColor } as React.CSSProperties}
      className="relative py-14 sm:py-20 lg:py-24 overflow-hidden bg-white dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900 transition-colors duration-300"
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px'
        }}
      />

      {/* Ambient Accent Glow */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] sm:w-[760px] h-[360px] sm:h-[460px] rounded-full blur-[160px] opacity-10 dark:opacity-20 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="relative rounded-2xl sm:rounded-3xl lg:rounded-[2.25rem] overflow-hidden bg-gradient-to-br from-zinc-50 via-white to-zinc-100/90 dark:from-[#0f0f12] dark:via-zinc-900/95 dark:to-[#09090b] shadow-2xl shadow-zinc-200/70 dark:shadow-black/60 border border-zinc-200/90 dark:border-zinc-800/90 group"
        >
          {/* Top Dynamic Accent Bar */}
          <div
            className="absolute top-0 inset-x-0 h-1 scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-700 ease-out z-30"
            style={{ backgroundColor: primaryColor }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[480px] lg:min-h-[540px]">
            {/* --- Left: Automotive Visual Stage --- */}
            <div className="relative lg:col-span-6 min-h-[260px] sm:min-h-[340px] lg:min-h-full overflow-hidden">
              <EditableElement
                targetId="home.secondPromo.imageUrl"
                componentKey="SecondPromoSection"
                elementKey="imageUrl"
                label="Second Promo Image"
                fieldType="image"
                defaultValue={promo.bannerUrl}
              >
                <motion.img
                  initial={{ scale: 1.06 }}
                  whileInView={{ scale: 1 }}
                  transition={{ duration: 1.2, ease: 'easeOut' }}
                  src={promo.bannerUrl}
                  alt={promo.title || 'Peak Performance Tuning'}
                  className="w-full h-full object-cover opacity-95 group-hover:scale-105 transition-transform duration-1000 ease-out"
                />
              </EditableElement>

              {/* Seamless Gradient Edge Blend */}
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-50 via-transparent to-black/20 dark:from-[#0f0f12] dark:via-transparent dark:to-black/30 lg:bg-gradient-to-l lg:from-zinc-50 lg:via-zinc-50/20 lg:to-transparent dark:lg:from-[#0f0f12] dark:lg:via-[#0f0f12]/25 dark:lg:to-transparent" />

              {/* Top-Left Live Telemetry Status Pill */}
              <div className="absolute top-4 left-4 sm:top-6 sm:left-6 z-20 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-950/80 backdrop-blur-md border border-white/15 text-white shadow-lg">
                <span
                  className="w-2 h-2 rounded-full animate-pulse"
                  style={{ backgroundColor: primaryColor }}
                />
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em]">
                  ECU // STAGE II READY
                </span>
              </div>

              {/* Floating Diagnostics Display Badge */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.25, duration: 0.5 }}
                className="hidden sm:flex items-center gap-3.5 absolute bottom-6 left-6 z-20 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl px-4 py-3 rounded-2xl border border-zinc-200/90 dark:border-zinc-700/80 shadow-xl"
              >
                <div className="relative flex-shrink-0">
                  <div
                    className="absolute inset-0 animate-ping opacity-30 rounded-xl"
                    style={{ backgroundColor: primaryColor }}
                  />
                  <div className="relative w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
                    <Cog8ToothIcon
                      className="w-5 h-5 animate-[spin_6s_linear_infinite]"
                      style={{ color: primaryColor }}
                    />
                  </div>
                </div>

                <div className="pr-2">
                  <p className="font-mono text-[9px] font-extrabold uppercase tracking-[0.22em] text-zinc-400 dark:text-zinc-500">
                    Diagnostics
                  </p>
                  <p className="font-black text-sm text-zinc-950 dark:text-white uppercase tracking-tight">
                    System Optimized
                  </p>
                </div>
              </motion.div>
            </div>

            {/* --- Right: Performance Specs & Conversion Engine --- */}
            <div className="relative lg:col-span-6 p-6 sm:p-10 md:p-14 lg:p-16 xl:p-20 flex flex-col justify-center z-20">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.6 }}
                className="max-w-xl"
              >
                {/* Eyebrow Badge */}
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 mb-5">
                  <FireIcon className="w-4 h-4 animate-pulse" style={{ color: primaryColor }} />
                  <span className="font-mono text-[10px] sm:text-xs font-black uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
                    Garage Highlight
                  </span>
                </div>

                {/* Headline */}
                <EditableElement
                  targetId="home.secondPromo.title"
                  componentKey="SecondPromoSection"
                  elementKey="title"
                  label="Second Promo Title"
                  defaultValue={promo.title}
                >
                  <h2 className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white leading-[0.96] tracking-tight uppercase mb-4 sm:mb-5">
                    {promo.title}
                  </h2>
                </EditableElement>

                {/* Description */}
                <EditableElement
                  targetId="home.secondPromo.description"
                  componentKey="SecondPromoSection"
                  elementKey="description"
                  label="Second Promo Description"
                  defaultValue={promo.description}
                >
                  <p
                    className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 font-medium leading-relaxed border-l-2 pl-4 sm:pl-5 mb-6 sm:mb-7"
                    style={{ borderColor: primaryColor }}
                  >
                    {promo.description}
                  </p>
                </EditableElement>

                {/* Quick Engineering Spec Pills */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3 mb-7 sm:mb-8">
                  <div className="px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-zinc-900/75 border border-zinc-200/80 dark:border-zinc-800/80">
                    <span className="block font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                      Certification
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      <ShieldCheckIcon className="w-4 h-4 flex-shrink-0" style={{ color: primaryColor }} />
                      OEM+ Track Spec
                    </span>
                  </div>

                  <div className="px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-zinc-900/75 border border-zinc-200/80 dark:border-zinc-800/80">
                    <span className="block font-mono text-[9px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                      Allocation
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      <BoltIcon className="w-4 h-4 flex-shrink-0" style={{ color: primaryColor }} />
                      In-Stock Dispatch
                    </span>
                  </div>
                </div>

                {/* Primary CTA + Assurance */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                  <Link href={destinationHref} className="sm:w-auto">
                    <motion.span
                      whileHover={{ scale: 1.02, y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-7 sm:px-9 py-4 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-extrabold text-xs uppercase tracking-[0.18em] shadow-lg shadow-zinc-950/15 dark:shadow-white/10 hover:opacity-95 transition-all cursor-pointer group/btn"
                    >
                      <EditableElement
                        targetId="home.secondPromo.ctaText"
                        componentKey="SecondPromoSection"
                        elementKey="ctaText"
                        label="Second Promo CTA"
                        defaultValue={promo.ctaText}
                        inline
                      >
                        <span>{promo.ctaText || 'Upgrade Ride'}</span>
                      </EditableElement>
                      <ArrowUpRightIcon
                        className="w-4 h-4 transition-transform duration-300 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5"
                        style={{ color: primaryColor }}
                      />
                    </motion.span>
                  </Link>

                  <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 px-1">
                    <CheckBadgeIcon className="w-4 h-4 flex-shrink-0" style={{ color: primaryColor }} />
                    <span>Precision Fitment Guaranteed</span>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}