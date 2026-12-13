'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  SparklesIcon,
  ShoppingBagIcon,
  GiftIcon,
  RocketLaunchIcon,
  HeartIcon,
  ArrowRightIcon,
  FireIcon,
} from '@heroicons/react/24/outline';

import { EditableElement } from '@/components/site/EditableElement';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import { useStoreContext } from '@/contexts/StoreContext';

const promoItems = [
  {
    id: 1,
    title: 'GIVEAWAY',
    label: 'LEGO Movie',
    bgColor: 'bg-rose-50/90 dark:bg-rose-950/25',
    iconColor: 'text-rose-500',
    badgeColor: 'text-rose-600 dark:text-rose-300',
    icon: GiftIcon,
    image: 'https://images.unsplash.com/photo-1585366119957-e9730b6d0f60?auto=format&fit=crop&w=800&q=80',
    gridClass: 'col-span-1 lg:col-span-1 lg:row-span-1 order-2 lg:order-1',
  },
  {
    id: 2,
    title: 'HAPPY KIDS',
    price: '$30.00',
    discount: '15% OFF',
    bgColor: 'bg-sky-50/90 dark:bg-sky-950/25',
    iconColor: 'text-sky-500',
    badgeColor: 'text-sky-600 dark:text-sky-300',
    icon: HeartIcon,
    image: 'https://images.unsplash.com/photo-1519340241574-2cec6aef0c01?auto=format&fit=crop&w=800&q=80',
    gridClass: 'col-span-1 lg:col-span-1 lg:row-span-1 order-3 lg:order-2',
  },
  {
    id: 3,
    title: 'Summer Sale',
    highlight: 'BIG SALE',
    subtitle: 'Limited Time Only — Up to 40% Off Curated Favorites',
    bgColor: 'bg-pink-50/90 dark:bg-zinc-900',
    image: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?auto=format&fit=crop&w=1200&q=80',
    gridClass: 'col-span-2 lg:col-span-2 lg:row-span-2 order-1 lg:order-3',
    isCenter: true,
  },
  {
    id: 4,
    title: 'STROLLERS',
    label: 'Smooth Rides',
    bgColor: 'bg-amber-50/90 dark:bg-amber-950/25',
    iconColor: 'text-amber-500',
    badgeColor: 'text-amber-600 dark:text-amber-300',
    icon: RocketLaunchIcon,
    image: 'https://images.unsplash.com/photo-1591339102716-4bc24f7c41bc?auto=format&fit=crop&w=800&q=80',
    gridClass: 'col-span-1 lg:col-span-1 lg:row-span-1 order-4 lg:order-4',
  },
  {
    id: 5,
    title: 'PLAY TIME',
    label: 'Sensory Toys',
    bgColor: 'bg-emerald-50/90 dark:bg-emerald-950/25',
    iconColor: 'text-emerald-500',
    badgeColor: 'text-emerald-600 dark:text-emerald-300',
    icon: SparklesIcon,
    image: 'https://images.unsplash.com/photo-1566438480900-0609be27a4be?auto=format&fit=crop&w=800&q=80',
    gridClass: 'col-span-1 lg:col-span-1 lg:row-span-1 order-5 lg:order-5',
  },
];

export default function NewsletterPromoGrid() {
  const resolveDestination = useThemeDestination();
  const { storeFormData } = useStoreContext();

  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F472B6';
  const secondaryColor = storeFormData?.themeSettings?.secondaryColor || '#3B82F6';
  const destinationHref = resolveDestination(null, '/babyecommerce/products');

  return (
    <section className="relative py-14 sm:py-20 lg:py-28 bg-white dark:bg-zinc-950 transition-colors duration-500 overflow-hidden">
      <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12">
        {/* Adaptive Bento Grid: 2-col on mobile/tablet, 4-col x 2-row symmetrical bento on desktop */}
        <div className="grid grid-cols-2 lg:grid-cols-4 lg:grid-rows-2 gap-3.5 sm:gap-6 lg:gap-7">
          {promoItems.map((item, idx) => {
            const IconComponent = item.icon;

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: Math.min(idx * 0.07, 0.28), ease: 'easeOut' }}
                viewport={{ once: true, margin: '-40px' }}
                className={`group relative rounded-[1.75rem] sm:rounded-[2.5rem] lg:rounded-[3rem] overflow-hidden ${item.gridClass} ${item.bgColor} border border-zinc-200/70 dark:border-zinc-800/90 shadow-sm hover:shadow-2xl transition-all duration-500 ${item.isCenter
                    ? 'min-h-[340px] sm:min-h-[420px] lg:min-h-[580px]'
                    : 'min-h-[210px] sm:min-h-[250px] lg:min-h-[276px]'
                  }`}
              >
                <Link href={destinationHref} className="block w-full h-full">
                  {/* Ambient Image Layer */}
                  <div className="absolute inset-0 overflow-hidden">
                    <Image
                      decoding="async"
                      src={item.image}
                      alt={item.title}
                      fill
                      sizes={
                        item.isCenter
                          ? '(max-width: 1024px) 100vw, 50vw'
                          : '(max-width: 1024px) 50vw, 25vw'
                      }
                      className={`object-cover transition-transform duration-1000 ease-out group-hover:scale-110 ${item.isCenter
                          ? 'opacity-35 dark:opacity-25'
                          : 'opacity-25 dark:opacity-20 mix-blend-multiply dark:mix-blend-luminosity'
                        }`}
                    />
                    <div
                      className={`absolute inset-0 ${item.isCenter
                          ? 'bg-gradient-to-b from-white/75 via-white/55 to-white/85 dark:from-zinc-950/75 dark:via-zinc-950/55 dark:to-zinc-950/85'
                          : 'bg-gradient-to-t from-white/85 via-white/30 to-transparent dark:from-zinc-950/85 dark:via-zinc-950/35 dark:to-transparent'
                        }`}
                    />
                  </div>

                  {/* Content Layer */}
                  {item.isCenter ? (
                    <div className="relative z-10 h-full p-6 sm:p-10 lg:p-12 flex flex-col items-center justify-center text-center">
                      {/* Floating Event Pill */}
                      <motion.div
                        animate={{ y: [0, -4, 0] }}
                        transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
                        className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md shadow-sm border border-zinc-200/70 dark:border-zinc-700 mb-4 sm:mb-6"
                      >
                        <FireIcon className="w-4 h-4" style={{ color: primaryColor }} />
                        <span
                          className="text-[10px] sm:text-[11px] font-extrabold tracking-[0.28em] uppercase"
                          style={{ color: primaryColor }}
                        >
                          {item.title}
                        </span>
                      </motion.div>

                      {/* Fluid Headline */}
                      <h3
                        className="text-[clamp(2.75rem,6vw,5.25rem)] font-black tracking-tight leading-[0.9] bg-clip-text text-transparent"
                        style={{
                          backgroundImage: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
                        }}
                      >
                        {item.highlight}
                      </h3>

                      <p className="mt-3 sm:mt-4 text-xs sm:text-base lg:text-lg text-zinc-600 dark:text-zinc-300 font-semibold max-w-md leading-relaxed">
                        {item.subtitle}
                      </p>

                      {/* Primary Action CTA */}
                      <div className="mt-6 sm:mt-8">
                        <span
                          className="inline-flex items-center gap-2.5 px-6 sm:px-9 py-3.5 sm:py-4 rounded-2xl text-white font-bold text-xs sm:text-sm uppercase tracking-wider shadow-xl transition-all duration-300 group-hover:scale-105 group-hover:shadow-2xl"
                          style={{
                            background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
                            boxShadow: `0 16px 32px -10px ${primaryColor}66`,
                          }}
                        >
                          <ShoppingBagIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                          <EditableElement
                            targetId="home.promogrid.center.buttonText"
                            label="Promo Grid Center Button"
                            defaultValue="Grab the Deal"
                            inline
                          >
                            <span>Grab the Deal</span>
                          </EditableElement>
                          <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="relative z-10 h-full p-4 sm:p-6 lg:p-7 flex flex-col justify-between">
                      {/* Top Row: Icon + Optional Discount Pill */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md flex items-center justify-center shadow-sm border border-zinc-100 dark:border-zinc-800 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
                          {IconComponent && (
                            <IconComponent className={`w-5 h-5 sm:w-6 sm:h-6 ${item.iconColor}`} />
                          )}
                        </div>

                        {item.discount && (
                          <span
                            className={`px-2.5 sm:px-3 py-1 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider shadow-xs border border-zinc-100 dark:border-zinc-800 ${item.badgeColor}`}
                          >
                            {item.discount}
                          </span>
                        )}
                      </div>

                      {/* Bottom Row: Title, Price/Label, and Tactile Arrow */}
                      <div className="pt-4 space-y-1.5 sm:space-y-2">
                        {item.label && (
                          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                            {item.label}
                          </p>
                        )}

                        <div className="flex items-end justify-between gap-2">
                          <div>
                            <h4 className="text-base sm:text-xl lg:text-2xl font-black text-zinc-900 dark:text-white leading-tight tracking-tight">
                              <EditableElement
                                targetId={`home.promogrid.item.${item.id}.title`}
                                label="Promo Item Title"
                                defaultValue={item.title}
                                inline
                              >
                                {item.title}
                              </EditableElement>
                            </h4>

                            {item.price && (
                              <p
                                className="text-lg sm:text-2xl font-black mt-0.5 tabular-nums"
                                style={{ color: secondaryColor }}
                              >
                                {item.price}
                              </p>
                            )}
                          </div>

                          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/95 dark:bg-zinc-900/95 text-zinc-800 dark:text-zinc-200 flex items-center justify-center shadow-sm border border-zinc-100 dark:border-zinc-800 shrink-0 transition-all duration-300 group-hover:bg-zinc-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-zinc-950 group-hover:translate-x-0.5">
                            <ArrowRightIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Hover Corner Glow */}
                  <div
                    className="absolute -bottom-16 -right-16 w-48 h-48 rounded-full blur-[65px] opacity-0 group-hover:opacity-25 transition-opacity duration-500 pointer-events-none"
                    style={{ backgroundColor: primaryColor }}
                  />
                </Link>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}