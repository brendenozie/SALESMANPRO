'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { EditableElement } from '@/components/site/EditableElement';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import { useStoreContext } from '@/contexts/StoreContext';
import {
  WrenchScrewdriverIcon,
  CpuChipIcon,
  ShieldCheckIcon,
  ArrowUpRightIcon,
  ShoppingCartIcon,
  LifebuoyIcon,
  SparklesIcon,
  BoltIcon
} from '@heroicons/react/24/solid';

const promoItems = [
  // CENTER FLAGSHIP PIECE (Order 1 on mobile, centered 6-col span on desktop)
  {
    id: 3,
    title: 'The Annual Auto Duka Festival',
    highlight: 'GRAND AUTO-FEST\nSALE',
    subtitle: 'Equip Your Next Drive',
    badge: 'LIMITED EVENT',
    image:
      'https://images.unsplash.com/photo-1614200187524-dc4b892acf16?q=80&w=1200&auto=format&fit=crop',
    gridClass: 'col-span-1 sm:col-span-2 lg:col-start-4 lg:col-span-6 lg:row-start-1 lg:row-span-2',
    isCenter: true
  },
  // LEFT COLUMN TOP
  {
    id: 1,
    tag: 'DIV 01',
    title: 'PERFORMANCE PARTS',
    icon: WrenchScrewdriverIcon,
    image:
      'https://images.unsplash.com/photo-1600705722908-bab1e61c0b4d?q=80&w=600&auto=format&fit=crop',
    gridClass: 'col-span-1 lg:col-start-1 lg:col-span-3 lg:row-start-1'
  },
  // LEFT COLUMN BOTTOM
  {
    id: 4,
    tag: 'DIV 02',
    title: 'ACCESSORIES & ELECTRONICS',
    icon: CpuChipIcon,
    image:
      'https://images.unsplash.com/photo-1605348325605-77987df1076b?q=80&w=600&auto=format&fit=crop',
    gridClass: 'col-span-1 lg:col-start-1 lg:col-span-3 lg:row-start-2'
  },
  // RIGHT COLUMN TOP
  {
    id: 2,
    tag: 'DIV 03',
    title: 'PREMIUM TIRES & WHEELS',
    price: 'KSH 12,000',
    discount: 'FREE ALIGNMENT',
    icon: LifebuoyIcon,
    image:
      'https://images.unsplash.com/photo-1620882194639-6512e022739a?q=80&w=600&auto=format&fit=crop',
    gridClass: 'col-span-1 lg:col-start-10 lg:col-span-3 lg:row-start-1'
  },
  // RIGHT COLUMN BOTTOM
  {
    id: 5,
    tag: 'DIV 04',
    title: 'BRAKE SYSTEMS & SAFETY',
    icon: ShieldCheckIcon,
    image:
      'https://images.unsplash.com/photo-1486262715619-670810a070e1?q=80&w=600&auto=format&fit=crop',
    gridClass: 'col-span-1 lg:col-start-10 lg:col-span-3 lg:row-start-2'
  }
];

export default function AutomotivePromoGrid() {
  const resolveDestination = useThemeDestination();
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  return (
    <section
      style={{ '--primary-color': primaryColor } as React.CSSProperties}
      className="relative py-14 sm:py-20 lg:py-24 bg-white dark:bg-[#09090b] transition-colors duration-300 border-t border-zinc-200/80 dark:border-zinc-900 overflow-hidden"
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
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 mb-3.5">
              <BoltIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
              <span className="font-mono text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
                Department Showcase
              </span>
            </div>

            <h2 className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white uppercase tracking-tight leading-[0.96]">
              Garage{' '}
              <span style={{ color: primaryColor }}>
                Command Matrix
              </span>
            </h2>
          </div>

          <Link
            href={resolveDestination(null, '/automotiveecommerce/products')}
            className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 text-xs font-extrabold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 hover:border-zinc-950 dark:hover:border-white transition-colors"
          >
            <span>Browse All Parts</span>
            <ArrowUpRightIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
          </Link>
        </div>

        {/* Proportional Bento Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 lg:grid-rows-2 gap-4 sm:gap-5 lg:gap-6">
          {promoItems.map((item, idx) => (
            <motion.article
              key={item.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.07, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              viewport={{ once: true, amount: 0.15 }}
              className={`group relative rounded-2xl sm:rounded-3xl border border-zinc-200/90 dark:border-zinc-800/90 shadow-lg hover:shadow-2xl hover:shadow-zinc-950/15 dark:hover:shadow-black/70 overflow-hidden transition-all duration-300 flex flex-col ${
                item.gridClass
              } ${
                item.isCenter
                  ? 'bg-zinc-950 min-h-[420px] sm:min-h-[460px] lg:min-h-[620px]'
                  : 'bg-zinc-50/90 dark:bg-zinc-900/85 hover:bg-white dark:hover:bg-zinc-900 min-h-[300px] sm:min-h-[310px]'
              }`}
            >
              {/* Hover Accent Border Line */}
              <div
                className="absolute top-0 inset-x-0 h-1 scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-500 z-30"
                style={{ backgroundColor: primaryColor }}
              />

              {item.isCenter ? (
                /* -------------------------------------------------------------- */
                /* CENTER FLAGSHIP HERO CARD                                      */
                /* -------------------------------------------------------------- */
                <>
                  <div className="absolute inset-0 z-0">
                    <EditableElement
                      targetId="home.promogrid.center.image"
                      label="Promo Grid Center Image"
                      defaultValue={item.image}
                      isImage
                    >
                      <Image
                        decoding="async"
                        src={item.image}
                        alt={item.highlight || item.title}
                        fill
                        sizes="(max-width: 1024px) 100vw, 50vw"
                        className="object-cover brightness-[0.52] group-hover:brightness-[0.65] group-hover:scale-105 transition-all duration-1000 ease-out"
                      />
                    </EditableElement>

                    {/* Rich Contrast Gradient Overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/55 to-black/30" />

                    {/* Subtle Architectural Grid */}
                    <div
                      className="absolute inset-0 opacity-[0.08] pointer-events-none"
                      style={{
                        backgroundImage:
                          'linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)',
                        backgroundSize: '36px 36px'
                      }}
                    />
                  </div>

                  {/* Top Telemetry Bar */}
                  <div className="relative z-10 flex items-center justify-between p-5 sm:p-8">
                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-white">
                      <span
                        className="w-2 h-2 rounded-full animate-pulse"
                        style={{ backgroundColor: primaryColor }}
                      />
                      {item.badge}
                    </span>

                    <SparklesIcon className="w-5 h-5" style={{ color: primaryColor }} />
                  </div>

                  {/* Center Main Content */}
                  <div className="relative z-10 p-6 sm:p-10 lg:p-12 my-auto flex flex-col items-center justify-center text-center">
                    <div
                      className="inline-block px-3.5 py-1.5 rounded-full border border-white/15 bg-black/55 backdrop-blur-md text-[10px] sm:text-xs font-black tracking-[0.22em] uppercase mb-5"
                      style={{ color: primaryColor }}
                    >
                      <EditableElement
                        targetId="home.promogrid.center.title"
                        label="Promo Grid Center Title"
                        defaultValue={item.title}
                        inline
                      >
                        {item.title}
                      </EditableElement>
                    </div>

                    <h3 className="text-3xl sm:text-5xl xl:text-6xl font-black tracking-tight leading-[0.95] text-white uppercase drop-shadow-2xl whitespace-pre-line mb-5">
                      <EditableElement
                        targetId="home.promogrid.center.highlight"
                        label="Promo Grid Center Highlight"
                        defaultValue={item.highlight}
                        multiline
                      >
                        {item.highlight}
                      </EditableElement>
                    </h3>

                    <div className="flex items-center gap-3 sm:gap-4 justify-center mb-7 sm:mb-9">
                      <span className="h-px w-8 sm:w-12 bg-white/30" />
                      <p className="text-zinc-200 font-bold text-xs sm:text-sm uppercase tracking-[0.2em]">
                        <EditableElement
                          targetId="home.promogrid.center.subtitle"
                          label="Promo Grid Center Subtitle"
                          defaultValue={item.subtitle}
                          inline
                        >
                          {item.subtitle}
                        </EditableElement>
                      </p>
                      <span className="h-px w-8 sm:w-12 bg-white/30" />
                    </div>

                    <Link href={resolveDestination(null, '/automotiveecommerce/products')}>
                      <motion.span
                        whileHover={{ scale: 1.03, y: -1 }}
                        whileTap={{ scale: 0.97 }}
                        style={{ backgroundColor: primaryColor }}
                        className="inline-flex items-center gap-3 px-7 sm:px-9 py-4 rounded-xl text-zinc-950 font-black text-xs sm:text-sm uppercase tracking-[0.18em] shadow-xl hover:brightness-105 transition-all cursor-pointer"
                      >
                        <EditableElement
                          targetId="home.promogrid.center.buttonText"
                          label="Promo Grid Center Button"
                          defaultValue="Secure Your Gear"
                          inline
                        >
                          <span>Secure Your Gear</span>
                        </EditableElement>
                        <ShoppingCartIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                      </motion.span>
                    </Link>
                  </div>

                  {/* Bottom Subtle Spec Footer */}
                  <div className="relative z-10 px-6 pb-5 sm:px-8 sm:pb-6 flex items-center justify-center gap-6 text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-zinc-400">
                    <span>OEM+ Certified</span>
                    <span>•</span>
                    <span>Nationwide Dispatch</span>
                  </div>
                </>
              ) : (
                /* -------------------------------------------------------------- */
                /* SIDE DEPARTMENT MODULE CARDS                                   */
                /* -------------------------------------------------------------- */
                <div className="relative z-10 p-5 sm:p-6 h-full flex flex-col justify-between">
                  {/* Top Header Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200/90 dark:border-zinc-800 flex items-center justify-center shadow-sm flex-shrink-0 group-hover:scale-105 transition-transform duration-300">
                        {item.icon && (
                          <item.icon className="w-5 h-5" style={{ color: primaryColor }} />
                        )}
                      </div>

                      <div className="min-w-0">
                        <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-500">
                          {item.tag}
                        </span>
                        <h4 className="text-sm sm:text-base font-black text-zinc-950 dark:text-white leading-snug uppercase tracking-tight line-clamp-2">
                          <EditableElement
                            targetId={`home.promogrid.item.${item.id}.title`}
                            label="Promo Item Title"
                            defaultValue={item.title}
                            inline
                          >
                            {item.title}
                          </EditableElement>
                        </h4>
                      </div>
                    </div>
                  </div>

                  {/* Visual Stage */}
                  <Link
                    href={resolveDestination(null, '/automotiveecommerce/products')}
                    className="relative w-full h-36 sm:h-40 my-4 rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800/80 block"
                  >
                    <Image
                      decoding="async"
                      src={item.image}
                      alt={item.title}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover scale-100 group-hover:scale-105 transition-transform duration-700 ease-out"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-60" />

                    {item.discount && (
                      <div
                        style={{ backgroundColor: primaryColor }}
                        className="absolute bottom-2.5 left-2.5 text-zinc-950 px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider shadow-md"
                      >
                        <EditableElement
                          targetId={`home.promogrid.item.${item.id}.discount`}
                          label="Promo Item Discount"
                          defaultValue={item.discount}
                          inline
                        >
                          {item.discount}
                        </EditableElement>
                      </div>
                    )}
                  </Link>

                  {/* Bottom Footer Row */}
                  <div className="pt-2.5 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                    {item.price ? (
                      <div className="leading-none">
                        <span className="text-[9px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider block mb-1">
                          Starting From
                        </span>
                        <p className="text-zinc-950 dark:text-white font-black text-base sm:text-lg tracking-tight">
                          <EditableElement
                            targetId={`home.promogrid.item.${item.id}.price`}
                            label="Promo Item Price"
                            defaultValue={item.price}
                            inline
                          >
                            {item.price}
                          </EditableElement>
                        </p>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: primaryColor }}
                        />
                        In Stock
                      </span>
                    )}

                    <Link
                      href={resolveDestination(null, '/automotiveecommerce/products')}
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 group-hover:opacity-90 transition-opacity"
                    >
                      <span>Explore</span>
                      <ArrowUpRightIcon
                        className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        style={{ color: primaryColor }}
                      />
                    </Link>
                  </div>
                </div>
              )}
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}