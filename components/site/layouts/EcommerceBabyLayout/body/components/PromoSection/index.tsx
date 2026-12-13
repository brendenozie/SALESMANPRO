'use client';

import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRightIcon,
  GiftIcon,
  SparklesIcon,
  TagIcon,
} from '@heroicons/react/24/outline';
import Link from 'next/link';

import { EditableElement } from '@/components/site/EditableElement';
import { useStoreContext } from '@/contexts/StoreContext';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import { IPromotion } from '@/types/typings';

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80';

export default function PromoSection({ promotions }: { promotions: IPromotion[] }) {
  const { storeFormData } = useStoreContext();
  const resolveDestination = useThemeDestination();

  const primary = storeFormData?.themeSettings?.primaryColor || '#FF8FA3';
  const secondary = storeFormData?.themeSettings?.secondaryColor || '#70D6FF';

  if (!promotions || promotions.length === 0) return null;

  // --- CASE 1: SINGLE SPOTLIGHT HERO BANNER ---
  if (promotions.length === 1) {
    const promo = promotions[0];
    const href = resolveDestination(promo.destination, promo.ctaLink || '/babyecommerce/products');

    return (
      <section className="relative py-14 sm:py-20 lg:py-28 bg-white dark:bg-zinc-950 overflow-hidden transition-colors duration-500">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12">
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="relative rounded-[2rem] sm:rounded-[3rem] lg:rounded-[3.5rem] bg-zinc-50/90 dark:bg-zinc-900/90 border border-zinc-200/70 dark:border-zinc-800 p-6 sm:p-10 md:p-14 lg:p-16 xl:p-20 overflow-hidden shadow-xl shadow-zinc-200/40 dark:shadow-none"
          >
            {/* Ambient Dual-Tone Glow */}
            <div
              className="absolute -top-24 -right-24 w-[280px] sm:w-[450px] lg:w-[600px] h-[280px] sm:h-[450px] lg:h-[600px] rounded-full blur-[100px] sm:blur-[130px] opacity-25 dark:opacity-15 pointer-events-none"
              style={{ backgroundColor: primary }}
            />
            <div
              className="absolute -bottom-24 -left-24 w-[250px] sm:w-[400px] h-[250px] sm:h-[400px] rounded-full blur-[100px] opacity-20 dark:opacity-10 pointer-events-none"
              style={{ backgroundColor: secondary }}
            />

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-8 sm:gap-12 lg:gap-14">
              {/* Text Column */}
              <div className="lg:col-span-6 space-y-5 sm:space-y-7 text-center lg:text-left order-2 lg:order-1">
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white dark:bg-zinc-800/90 border border-zinc-200/70 dark:border-zinc-700 shadow-xs"
                >
                  <GiftIcon className="w-4 h-4" style={{ color: primary }} />
                  <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.24em] text-zinc-600 dark:text-zinc-300">
                    Limited Treasures
                  </span>
                </motion.div>

                <h2 className="text-[clamp(2rem,4.2vw,4rem)] font-black text-zinc-900 dark:text-white leading-[0.98] tracking-tight">
                  <EditableElement
                    targetId="home.promo.primary.0.title"
                    componentKey="PromoSection"
                    elementKey="primary.0.title"
                    label="Promo 1 Title"
                    defaultValue={promo.title}
                  >
                    {promo.title}
                  </EditableElement>
                </h2>

                <p className="text-sm sm:text-base lg:text-lg text-zinc-600 dark:text-zinc-400 max-w-xl mx-auto lg:mx-0 font-medium leading-relaxed">
                  <EditableElement
                    targetId="home.promo.primary.0.description"
                    componentKey="PromoSection"
                    elementKey="primary.0.description"
                    label="Promo 1 Description"
                    defaultValue={promo.description}
                  >
                    {promo.description}
                  </EditableElement>
                </p>

                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-2">
                  <Link href={href} className="w-full sm:w-auto">
                    <motion.button
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.97 }}
                      className="group w-full sm:w-auto inline-flex items-center justify-center gap-3 py-4 px-8 sm:px-10 rounded-2xl text-white font-bold text-xs sm:text-sm tracking-wide shadow-lg transition-all duration-300"
                      style={{
                        background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                        boxShadow: `0 16px 32px -10px ${primary}66`,
                      }}
                    >
                      <span className="uppercase tracking-wider">
                        <EditableElement
                          targetId="home.promo.primary.0.ctaText"
                          componentKey="PromoSection"
                          elementKey="primary.0.ctaText"
                          label="Promo 1 CTA"
                          defaultValue={promo.ctaText}
                          inline
                        >
                          {promo.ctaText || 'Claim Offer'}
                        </EditableElement>
                      </span>
                      <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1.5" />
                    </motion.button>
                  </Link>
                </div>
              </div>

              {/* Visual Column */}
              <div className="lg:col-span-6 w-full order-1 lg:order-2">
                <div className="relative mx-auto max-w-2xl lg:max-w-none group">
                  {/* Decorative Offset Frame (Hidden on smallest screens to preserve edge padding) */}
                  <div
                    className="hidden sm:block absolute inset-0 rounded-[2rem] lg:rounded-[2.75rem] border-2 translate-x-3 translate-y-3 lg:translate-x-5 lg:translate-y-5 transition-transform duration-500 group-hover:translate-x-2 group-hover:translate-y-2 pointer-events-none"
                    style={{ borderColor: `${primary}40` }}
                  />

                  <div className="relative aspect-[16/11] sm:aspect-[16/10] lg:aspect-[5/4] max-h-[540px] w-full overflow-hidden rounded-[1.75rem] sm:rounded-[2.25rem] lg:rounded-[2.75rem] shadow-2xl bg-zinc-200 dark:bg-zinc-800">
                    <img
                      src={promo.bannerUrl || FALLBACK_IMAGE}
                      alt={promo.title || 'Featured Promotion'}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    );
  }

  // --- CASE 2: MULTI-PROMO ADAPTIVE BENTO SHOWCASE (2 OR 3 ITEMS) ---
  const displayed = promotions.slice(0, 3);
  const count = displayed.length;

  return (
    <section className="relative py-14 sm:py-20 lg:py-28 bg-white dark:bg-zinc-950 overflow-hidden transition-colors duration-500">
      <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5 sm:gap-7 lg:gap-8">
          {displayed.map((item, index) => {
            // Dynamic proportional column spans based on total promo count
            let colSpanClass = 'md:col-span-1 lg:col-span-6';
            let heightClass = 'min-h-[380px] sm:min-h-[440px] lg:min-h-[540px]';

            if (count === 3) {
              if (index === 0) {
                colSpanClass = 'md:col-span-2 lg:col-span-7';
                heightClass = 'min-h-[420px] sm:min-h-[480px] lg:min-h-[600px]';
              } else if (index === 1) {
                colSpanClass = 'md:col-span-1 lg:col-span-5';
                heightClass = 'min-h-[380px] sm:min-h-[440px] lg:min-h-[600px]';
              } else {
                colSpanClass = 'md:col-span-1 lg:col-span-12';
                heightClass = 'min-h-[360px] sm:min-h-[420px] lg:min-h-[440px]';
              }
            }

            const isWideCard = (count === 3 && index === 2) || (count === 3 && index === 0);
            const href = resolveDestination(item.destination, item.ctaLink || '/babyecommerce/products');

            return (
              <motion.article
                key={index}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ delay: index * 0.1, duration: 0.55, ease: 'easeOut' }}
                className={`relative overflow-hidden rounded-[2rem] sm:rounded-[2.5rem] lg:rounded-[3rem] group shadow-lg hover:shadow-2xl transition-all duration-500 flex flex-col justify-end ${colSpanClass} ${heightClass}`}
              >
                {/* Background Image */}
                <img
                  src={item.bannerUrl || FALLBACK_IMAGE}
                  alt={item.title || 'Collection Spotlight'}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-1000 ease-out group-hover:scale-105"
                />

                {/* Multi-layered Cinematic Scrim for Guaranteed Text Legibility */}
                <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/40 to-black/10 transition-opacity duration-500 group-hover:opacity-95" />

                {/* Top Corner Pill */}
                <div className="absolute top-5 left-5 sm:top-7 sm:left-7 z-10">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/35 backdrop-blur-md border border-white/15 text-white">
                    {index === 0 ? (
                      <SparklesIcon className="w-3.5 h-3.5" style={{ color: primary }} />
                    ) : (
                      <TagIcon className="w-3.5 h-3.5" style={{ color: secondary }} />
                    )}
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-white/90">
                      {index === 0 ? 'Featured Spotlight' : 'Special Edit'}
                    </span>
                  </div>
                </div>

                {/* Floating Glass Content Card */}
                <div className="relative z-10 m-3.5 sm:m-6 lg:m-8 p-5 sm:p-7 lg:p-9 rounded-[1.5rem] sm:rounded-[2rem] bg-white/10 dark:bg-zinc-950/35 backdrop-blur-xl border border-white/20 shadow-2xl">
                  <div
                    className={`flex flex-col ${
                      isWideCard && count === 3 && index === 2
                        ? 'lg:flex-row lg:items-end lg:justify-between lg:gap-8'
                        : ''
                    }`}
                  >
                    <div className="space-y-2.5 sm:space-y-3 max-w-xl">
                      <h3 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white leading-[1.05] tracking-tight">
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
                        <p className="text-white/80 text-xs sm:text-sm lg:text-base line-clamp-2 font-medium leading-relaxed">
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
                    </div>

                    <div className="pt-5 lg:pt-6 shrink-0">
                      <Link
                        href={href}
                        className="inline-flex items-center gap-2.5 group/btn"
                      >
                        <span className="px-5 sm:px-7 py-3 sm:py-3.5 rounded-xl sm:rounded-2xl bg-white text-zinc-950 font-extrabold text-xs uppercase tracking-wider shadow-md transition-colors duration-300 group-hover/btn:bg-zinc-900 group-hover/btn:text-white">
                          <EditableElement
                            targetId={`home.promo.items.${index}.ctaText`}
                            componentKey="PromoSection"
                            elementKey={`items.${index}.ctaText`}
                            label={`Promo ${index + 1} CTA`}
                            defaultValue={item.ctaText}
                            inline
                          >
                            {item.ctaText || 'Discover'}
                          </EditableElement>
                        </span>

                        <span
                          className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center text-white shadow-md transition-transform duration-300 group-hover/btn:translate-x-1.5"
                          style={{
                            background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                          }}
                        >
                          <ArrowRightIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                        </span>
                      </Link>
                    </div>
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