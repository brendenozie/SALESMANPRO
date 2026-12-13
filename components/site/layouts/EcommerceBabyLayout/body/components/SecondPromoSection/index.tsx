'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  TicketIcon,
  ArrowRightIcon,
  CursorArrowRaysIcon,
  SparklesIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';

import { EditableElement } from '@/components/site/EditableElement';
import { useStoreContext } from '@/contexts/StoreContext';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import { IPromotion } from '@/types/typings';

export interface SecondPromoSectionProps {
  promotions: IPromotion[];
}

const FALLBACK_BANNER =
  'https://images.unsplash.com/photo-1522771917743-28b90c0db61b?auto=format&fit=crop&w=1200&q=80';

export default function SecondPromoSection({ promotions }: SecondPromoSectionProps) {
  const resolveDestination = useThemeDestination();
  const { storeFormData } = useStoreContext();

  const primary = storeFormData?.themeSettings?.primaryColor || '#FF8FA3';
  const secondary = storeFormData?.themeSettings?.secondaryColor || '#70D6FF';

  const promo = promotions?.[1] || {
    title: 'Sweet Weekend Surprises',
    description:
      'Wrap your little ones in love with our organic cotton essentials. This weekend only, enjoy a special treat on us with every bundle purchase.',
    ctaText: 'Claim My Offer',
    ctaLink: '/babyecommerce/products',
    bannerUrl: FALLBACK_BANNER,
  };

  const destinationHref = resolveDestination(
    promo.destination,
    promo.ctaLink || '/babyecommerce/products'
  );

  return (
    <section
      aria-label="Weekend Special Promotion"
      className="relative py-14 sm:py-20 lg:py-28 overflow-hidden bg-white dark:bg-zinc-950 transition-colors duration-500"
    >
      {/* Ambient Dual-Tone Atmospheric Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute top-1/2 left-[20%] -translate-y-1/2 w-[320px] sm:w-[500px] lg:w-[680px] h-[320px] sm:h-[500px] lg:h-[680px] blur-[120px] sm:blur-[150px] opacity-20 dark:opacity-15 rounded-full"
          style={{ backgroundColor: secondary }}
        />
        <div
          className="absolute top-1/3 right-[15%] w-[280px] sm:w-[440px] h-[280px] sm:h-[440px] blur-[110px] opacity-20 dark:opacity-10 rounded-full"
          style={{ backgroundColor: primary }}
        />
      </div>

      <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-50px' }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="relative rounded-[2rem] sm:rounded-[3rem] lg:rounded-[3.5rem] overflow-hidden bg-zinc-50/90 dark:bg-zinc-900/90 border border-zinc-200/75 dark:border-zinc-800 shadow-xl shadow-zinc-200/40 dark:shadow-none"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* --- Visual Portal (Top on Mobile, Left 6 Cols on Desktop) --- */}
            <div className="lg:col-span-6 relative order-1 overflow-hidden group aspect-[16/11] sm:aspect-[16/9] lg:aspect-auto lg:min-h-[560px] xl:min-h-[620px] bg-zinc-200 dark:bg-zinc-800">
              {/* Soft Blend Edge on Desktop */}
              <div className="hidden lg:block absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-white dark:from-zinc-900 to-transparent pointer-events-none" />
              <div className="lg:hidden absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-white dark:from-zinc-900 to-transparent pointer-events-none" />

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
                  viewport={{ once: true }}
                  transition={{ duration: 1.2, ease: 'easeOut' }}
                  src={promo.bannerUrl || FALLBACK_BANNER}
                  alt={promo.title || 'Weekend Surprise Offer'}
                  className="w-full h-full object-cover transition-transform duration-1000 ease-out group-hover:scale-105"
                />
              </EditableElement>

              {/* Floating Urgency Pill */}
              <motion.div
                initial={{ opacity: 0, y: -12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.2, duration: 0.5 }}
                className="absolute top-4 left-4 sm:top-7 sm:left-7 lg:top-9 lg:left-9 z-20"
              >
                <div className="bg-white/92 dark:bg-zinc-900/90 backdrop-blur-xl px-4 py-2.5 sm:px-5 sm:py-3.5 rounded-2xl sm:rounded-3xl shadow-lg border border-white/60 dark:border-zinc-700/70 flex items-center gap-3 sm:gap-3.5">
                  <div className="relative shrink-0">
                    <span
                      className="absolute inset-0 rounded-full animate-ping opacity-25"
                      style={{ backgroundColor: primary }}
                    />
                    <div
                      className="relative p-2 sm:p-2.5 rounded-xl"
                      style={{ backgroundColor: `${primary}1A` }}
                    >
                      <TicketIcon className="w-4 h-4 sm:w-5 sm:h-5" style={{ color: primary }} />
                    </div>
                  </div>
                  <div>
                    <p className="text-[9px] sm:text-[10px] font-extrabold text-zinc-400 dark:text-zinc-500 uppercase tracking-[0.2em]">
                      Valid Until
                    </p>
                    <p className="font-black text-zinc-900 dark:text-white text-xs sm:text-sm lg:text-base leading-tight">
                      Sunday Midnight
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* --- Editorial Content (Bottom on Mobile, Right 6 Cols on Desktop) --- */}
            <div className="lg:col-span-6 p-6 sm:p-10 md:p-14 lg:p-16 xl:p-20 flex flex-col justify-center order-2 relative bg-white dark:bg-zinc-900">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.1 }}
                className="max-w-xl space-y-5 sm:space-y-7"
              >
                {/* Eyebrow Badge */}
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-50 dark:bg-zinc-800/90 border border-zinc-200/70 dark:border-zinc-700 shadow-2xs">
                  <SparklesIcon className="w-4 h-4" style={{ color: primary }} />
                  <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.24em] text-zinc-600 dark:text-zinc-300">
                    Exclusive Collection
                  </span>
                </div>

                {/* Fluid Headline */}
                <EditableElement
                  targetId="home.secondPromo.title"
                  componentKey="SecondPromoSection"
                  elementKey="title"
                  label="Second Promo Title"
                  defaultValue={promo.title}
                >
                  <h2 className="text-[clamp(2rem,4.2vw,4rem)] font-black text-zinc-900 dark:text-white leading-[0.98] tracking-tight">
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
                  <p className="text-sm sm:text-base lg:text-lg text-zinc-500 dark:text-zinc-400 font-medium leading-relaxed">
                    {promo.description}
                  </p>
                </EditableElement>

                {/* Primary CTA + Trust Badges */}
                <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7">
                  <Link href={destinationHref} className="w-full sm:w-auto shrink-0">
                    <motion.button
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      className="w-full sm:w-auto px-7 sm:px-9 py-4 sm:py-4.5 text-white rounded-2xl font-extrabold text-xs sm:text-sm uppercase tracking-wider shadow-xl flex items-center justify-center gap-3 group transition-all duration-300 cursor-pointer"
                      style={{
                        background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                        boxShadow: `0 16px 32px -10px ${primary}66`,
                      }}
                    >
                      <span>
                        <EditableElement
                          targetId="home.secondPromo.ctaText"
                          componentKey="SecondPromoSection"
                          elementKey="ctaText"
                          label="Second Promo CTA"
                          defaultValue={promo.ctaText}
                          inline
                        >
                          {promo.ctaText || 'Claim My Offer'}
                        </EditableElement>
                      </span>
                      <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1.5" />
                    </motion.button>
                  </Link>

                  {/* Compact Trust & Scarcity Metadata */}
                  <div className="flex flex-row sm:flex-col justify-between sm:justify-center gap-3 sm:gap-1.5 border-t sm:border-t-0 sm:border-l border-zinc-100 dark:border-zinc-800 pt-4 sm:pt-0 sm:pl-6">
                    <div className="flex items-center gap-2 text-zinc-900 dark:text-white">
                      <ShieldCheckIcon className="w-4 h-4 shrink-0" style={{ color: secondary }} />
                      <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider">
                        Certified Organic
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
                      <CursorArrowRaysIcon className="w-4 h-4 shrink-0" style={{ color: primary }} />
                      <span className="text-[11px] sm:text-xs font-semibold">
                        14 bundles left
                      </span>
                    </div>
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