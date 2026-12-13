'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  TagIcon,
  SparklesIcon,
  FireIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';

import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/components/website-builder/EditableElement';

const promoBanners = [
  {
    title: 'KIDS SHOES',
    subtitle: 'Tiny steps, big style',
    price: '$30.00',
    discount: '15% OFF',
    image: 'https://images.unsplash.com/photo-1514989940723-e8e51635b782?auto=format&fit=crop&w=800&q=80',
    icon: TagIcon,
    tag: 'Little Steps',
    gridSpan: 'md:col-span-1 lg:col-span-1 order-2 lg:order-1',
  },
  {
    title: 'BIG SAVINGS',
    subtitle: 'Limited seasonal drop',
    buttonText: 'Shop Sale',
    discount: '50% OFF',
    image: 'https://images.unsplash.com/photo-1532330393533-443990a51d10?auto=format&fit=crop&w=800&q=80',
    isSpecial: true,
    icon: FireIcon,
    tag: 'Mega Deal',
    gridSpan: 'md:col-span-2 lg:col-span-1 order-1 lg:order-2',
  },
  {
    title: 'NEW TOYS',
    subtitle: 'Playtime just got better',
    price: 'From $15.00',
    discount: '20% OFF',
    image: 'https://images.unsplash.com/photo-1594787318286-3d835c1d207f?auto=format&fit=crop&w=800&q=80',
    icon: SparklesIcon,
    tag: 'Toy Box',
    gridSpan: 'md:col-span-1 lg:col-span-1 order-3 lg:order-3',
  },
];

export default function PromoBannerGridSection() {
  const resolveDestination = useThemeDestination();
  const { storeFormData } = useStoreContext();

  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#FF8FA3';
  const secondaryColor = storeFormData?.themeSettings?.secondaryColor || '#70D6FF';
  const destinationHref = resolveDestination(null, '/babyecommerce/products');

  return (
    <section
      aria-label="Featured Promotional Banners"
      className="relative py-14 sm:py-20 lg:py-28 bg-white dark:bg-zinc-950 transition-colors duration-500 overflow-hidden"
    >
      <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-7 lg:gap-8">
          {promoBanners.map((banner, index) => {
            const IconComponent = banner.icon;
            const accentColor = banner.isSpecial
              ? primaryColor
              : index === 0
              ? primaryColor
              : secondaryColor;

            return (
              <motion.article
                key={index}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.5, delay: index * 0.08, ease: 'easeOut' }}
                className={`group relative rounded-[2rem] sm:rounded-[2.5rem] lg:rounded-[3rem] min-h-[270px] sm:min-h-[310px] lg:min-h-[350px] transition-all duration-500 shadow-sm hover:shadow-2xl hover:-translate-y-1.5 overflow-hidden border ${
                  banner.isSpecial
                    ? 'bg-zinc-900 dark:bg-zinc-900 border-zinc-800'
                    : 'bg-zinc-50/90 dark:bg-zinc-900/75 border-zinc-200/70 dark:border-zinc-800/90'
                } ${banner.gridSpan}`}
              >
                <Link
                  href={destinationHref}
                  className="relative z-10 h-full w-full p-6 sm:p-8 lg:p-9 flex flex-col justify-between"
                >
                  {/* Ambient Dual-Tone Glow */}
                  <div
                    className="absolute -top-16 -left-16 w-48 h-48 rounded-full blur-[70px] opacity-35 group-hover:opacity-55 transition-opacity duration-500 pointer-events-none"
                    style={{ backgroundColor: accentColor }}
                  />
                  <div
                    className="absolute -bottom-16 -right-12 w-56 h-56 rounded-full blur-[80px] opacity-25 group-hover:opacity-45 transition-opacity duration-500 pointer-events-none"
                    style={{
                      backgroundColor: banner.isSpecial ? secondaryColor : accentColor,
                    }}
                  />

                  {/* Top Row: Tag Pill + Discount Badge */}
                  <div className="relative z-20 flex items-center justify-between gap-2">
                    <div
                      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full backdrop-blur-md border shadow-2xs ${
                        banner.isSpecial
                          ? 'bg-white/10 border-white/15 text-white'
                          : 'bg-white/95 dark:bg-zinc-800/95 border-zinc-200/70 dark:border-zinc-700 text-zinc-900 dark:text-white'
                      }`}
                    >
                      <IconComponent
                        className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
                        style={{ color: banner.isSpecial ? '#fb923c' : accentColor }}
                      />
                      <EditableElement
                        targetId={`home.promo-banners.items.${index}.tag`}
                        componentKey="PromoBannerGrid"
                        elementKey="tag"
                        label="Banner Tag"
                        type="text"
                        defaultValue={banner.tag}
                      >
                        <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.2em]">
                          {banner.tag}
                        </span>
                      </EditableElement>
                    </div>

                    <EditableElement
                      targetId={`home.promo-banners.items.${index}.discount`}
                      componentKey="PromoBannerGrid"
                      elementKey="discount"
                      label="Banner Badge"
                      type="text"
                      defaultValue={banner.discount}
                    >
                      <span
                        className={`text-[10px] sm:text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-xs ${
                          banner.isSpecial
                            ? 'text-white'
                            : 'bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-700'
                        }`}
                        style={
                          banner.isSpecial
                            ? {
                                background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
                              }
                            : undefined
                        }
                      >
                        {banner.discount}
                      </span>
                    </EditableElement>
                  </div>

                  {/* Middle Content Zone (Constrained Width to Prevent Image Overlap) */}
                  <div className="relative z-20 my-5 sm:my-6 max-w-[62%] sm:max-w-[58%] space-y-2">
                    <EditableElement
                      targetId={`home.promo-banners.items.${index}.title`}
                      componentKey="PromoBannerGrid"
                      elementKey="title"
                      label="Banner Title"
                      type="text"
                      defaultValue={banner.title}
                    >
                      <h3
                        className={`text-[clamp(1.65rem,2.6vw,2.5rem)] font-black leading-[0.96] tracking-tight ${
                          banner.isSpecial
                            ? 'text-white'
                            : 'text-zinc-900 dark:text-white'
                        }`}
                      >
                        {banner.title}
                      </h3>
                    </EditableElement>

                    <EditableElement
                      targetId={`home.promo-banners.items.${index}.subtitle`}
                      componentKey="PromoBannerGrid"
                      elementKey="subtitle"
                      label="Banner Subtitle"
                      type="text"
                      defaultValue={banner.subtitle}
                    >
                      <p
                        className={`text-xs sm:text-sm font-semibold leading-snug ${
                          banner.isSpecial
                            ? 'text-zinc-300'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {banner.subtitle}
                      </p>
                    </EditableElement>

                    {banner.price && !banner.isSpecial && (
                      <p
                        className="pt-1 text-xl sm:text-2xl font-black tracking-tight tabular-nums"
                        style={{ color: accentColor }}
                      >
                        {banner.price}
                      </p>
                    )}
                  </div>

                  {/* Bottom Action Row */}
                  <div className="relative z-20 flex items-center">
                    {banner.isSpecial ? (
                      <span
                        className="inline-flex items-center gap-2.5 px-5 sm:px-6 py-3 sm:py-3.5 rounded-2xl bg-white text-zinc-950 text-xs font-extrabold uppercase tracking-wider shadow-lg transition-transform duration-300 group-hover:scale-105"
                      >
                        <span>{banner.buttonText || 'Shop Sale'}</span>
                        <ArrowRightIcon
                          className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1"
                          style={{ color: primaryColor }}
                        />
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-zinc-600 dark:text-zinc-300 group-hover:text-zinc-950 dark:group-hover:text-white transition-colors">
                        <span>Explore Now</span>
                        <span className="w-8 h-8 rounded-full bg-white dark:bg-zinc-800 border border-zinc-200/70 dark:border-zinc-700 flex items-center justify-center shadow-xs transition-all duration-300 group-hover:bg-zinc-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-zinc-950 group-hover:translate-x-1">
                          <ArrowRightIcon className="w-3.5 h-3.5" />
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Framed Pop-Out Visual (Positioned Safely in Bottom-Right Quadrant) */}
                  <div className="absolute right-2 sm:right-3 bottom-2 sm:bottom-3 w-[44%] sm:w-[46%] h-[68%] sm:h-[74%] z-10 pointer-events-none">
                    <div className="relative w-full h-full rounded-[1.5rem] sm:rounded-[2rem] overflow-hidden shadow-xl transition-all duration-500 ease-out group-hover:scale-105 group-hover:-rotate-3 group-hover:-translate-y-1.5">
                      <Image
                        decoding="async"
                        src={banner.image}
                        alt={banner.title}
                        fill
                        sizes="(max-width: 768px) 45vw, (max-width: 1024px) 30vw, 22vw"
                        className="object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-tr from-black/20 via-transparent to-white/10" />
                    </div>
                  </div>
                </Link>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}