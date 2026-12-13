'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import useSWR from 'swr';
import Link from 'next/link';
import {
  ArrowRightIcon,
  SparklesIcon,
  TagIcon,
  StarIcon,
  BoltIcon,
} from '@heroicons/react/24/outline';

import { EditableElement } from '@/components/site/EditableElement';
import { useStoreContext } from '@/contexts/StoreContext';
import ProductCard from './ProductCard';
import { MarketListingForm } from '@/types/typings';

type ListingFlag = 'isOnOffer' | 'isFeatured' | 'isNewArrival' | 'isFlashDeal';

interface ProductColumnConfig {
  title: string;
  label: string;
  flag: ListingFlag;
  href: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  fallback: Partial<MarketListingForm>[];
}

const FALLBACK_PRODUCTS: Record<ListingFlag, Partial<MarketListingForm>[]> = {
  isOnOffer: [
    {
      id: 'pink-hoodie',
      name: 'Organic Cloud Hoodie',
      sellingPrice: 1450,
      finalPrice: 1150,
      images: [
        'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?auto=format&fit=crop&w=600&q=80',
      ],
    },
    {
      id: 'wooden-push-car',
      name: 'Beechwood Glide Car',
      sellingPrice: 2200,
      finalPrice: 1750,
      images: [
        'https://images.unsplash.com/photo-1594787318286-3d835c1d207f?auto=format&fit=crop&w=600&q=80',
      ],
    },
    {
      id: 'newborn-muslin-set',
      name: 'Newborn Muslin Set',
      sellingPrice: 1800,
      finalPrice: 1490,
      images: [
        'https://images.unsplash.com/photo-1522771935876-249711cd40f2?auto=format&fit=crop&w=600&q=80',
      ],
    },
  ],
  isFeatured: [
    {
      id: 'winter-hat-for-baby',
      name: 'Knit Bear Bonnet',
      sellingPrice: 950,
      finalPrice: 790,
      images: [
        'https://images.unsplash.com/photo-1522771935876-249711cd40f2?auto=format&fit=crop&w=600&q=80',
      ],
    },
    {
      id: 'bamboo-diaper-pack',
      name: 'Ultra-Soft Bamboo Diapers',
      sellingPrice: 3200,
      finalPrice: 2850,
      images: [
        'https://images.unsplash.com/photo-1617330780360-6060c4c4d57c?auto=format&fit=crop&w=600&q=80',
      ],
    },
    {
      id: 'montessori-activity-set',
      name: 'Sensory Stacker Set',
      sellingPrice: 2600,
      finalPrice: 2290,
      images: [
        'https://images.unsplash.com/photo-1532330393533-443990a51d10?auto=format&fit=crop&w=600&q=80',
      ],
    },
  ],
  isFlashDeal: [
    {
      id: 'puzzle-game',
      name: 'Chunky Animal Puzzle',
      sellingPrice: 1950,
      finalPrice: 1550,
      images: [
        'https://images.unsplash.com/photo-1585435557343-3b092031a831?auto=format&fit=crop&w=600&q=80',
      ],
    },
    {
      id: 'baby-shampoo',
      name: 'Chamomile Baby Wash',
      sellingPrice: 1500,
      finalPrice: 1200,
      images: [
        'https://images.unsplash.com/photo-1559599101-f09722fb4948?auto=format&fit=crop&w=600&q=80',
      ],
    },
    {
      id: 'plush-companion',
      name: 'Cuddle Bunny Plush',
      sellingPrice: 2100,
      finalPrice: 1690,
      images: [
        'https://images.unsplash.com/photo-1546776310-eef45dd6d63c?auto=format&fit=crop&w=600&q=80',
      ],
    },
  ],
  isNewArrival: [
    {
      id: 'first-walker-shoes',
      name: 'Soft-Sole First Walkers',
      sellingPrice: 1650,
      finalPrice: 1390,
      images: [
        'https://images.unsplash.com/photo-1514989940723-e8e51635b782?auto=format&fit=crop&w=600&q=80',
      ],
    },
    {
      id: 'compact-stroller',
      name: 'FeatherFold City Stroller',
      sellingPrice: 38000,
      finalPrice: 34500,
      images: [
        'https://images.unsplash.com/photo-1591339102716-4bc24f7c41bc?auto=format&fit=crop&w=600&q=80',
      ],
    },
    {
      id: 'linen-romper',
      name: 'Sky Linen Romper',
      sellingPrice: 1800,
      finalPrice: 1490,
      images: [
        'https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?auto=format&fit=crop&w=600&q=80',
      ],
    },
  ],
};

const productColumns: ProductColumnConfig[] = [
  {
    title: 'Top Sells',
    label: 'Popular Picks',
    flag: 'isOnOffer',
    href: '/babyecommerce/products?flag=isOnOffer',
    icon: TagIcon,
    fallback: FALLBACK_PRODUCTS.isOnOffer,
  },
  {
    title: 'Top Rated',
    label: 'Parent Approved',
    flag: 'isFeatured',
    href: '/babyecommerce/products?flag=isFeatured',
    icon: StarIcon,
    fallback: FALLBACK_PRODUCTS.isFeatured,
  },
  {
    title: 'Trending',
    label: 'Loved Right Now',
    flag: 'isFlashDeal',
    href: '/babyecommerce/products?flag=isFlashDeal',
    icon: BoltIcon,
    fallback: FALLBACK_PRODUCTS.isFlashDeal,
  },
  {
    title: 'New Arrivals',
    label: 'Just In',
    flag: 'isNewArrival',
    href: '/babyecommerce/products?flag=isNewArrival',
    icon: SparklesIcon,
    fallback: FALLBACK_PRODUCTS.isNewArrival,
  },
];

const fetcher = (url: string) => fetch(url).then((res) => res.json());

function useMarketplaceProducts(
  companyId: string,
  flag: ListingFlag,
  fallback: Partial<MarketListingForm>[]
) {
  const url = companyId
    ? `/api/site/productsByFlag?companyId=${companyId}&flag=${flag}&limit=3`
    : null;
  const { data, isLoading } = useSWR(url, fetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 30000,
  });

  return {
    products:
      Array.isArray(data?.data) && data.data.length > 0 ? data.data : fallback,
    isLoading,
  };
}

function ShowcaseColumn({
  column,
  index,
  companyId,
  primaryColor,
  secondaryColor,
}: {
  column: ProductColumnConfig;
  index: number;
  companyId: string;
  primaryColor: string;
  secondaryColor: string;
}) {
  const { products, isLoading } = useMarketplaceProducts(
    companyId,
    column.flag,
    column.fallback
  );
  const IconComponent = column.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: index * 0.07, ease: 'easeOut' }}
      viewport={{ once: true, amount: 0.15 }}
      className="group/column relative flex flex-col justify-between bg-white/85 dark:bg-zinc-900/75 border border-zinc-200/75 dark:border-zinc-800/90 rounded-[1.75rem] sm:rounded-[2.25rem] p-4 sm:p-6 backdrop-blur-md shadow-xs hover:shadow-xl hover:border-zinc-300/80 dark:hover:border-zinc-700 transition-all duration-400 overflow-hidden"
    >
      {/* Subtle Top Gradient Accent Line */}
      <div
        className="absolute inset-x-0 top-0 h-1 opacity-75 group-hover/column:opacity-100 transition-opacity"
        style={{
          background: `linear-gradient(90deg, ${primaryColor}, ${secondaryColor})`,
        }}
      />

      <div>
        {/* Column Header */}
        <div className="mb-5 pb-4 border-b border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 bg-zinc-50 dark:bg-zinc-800/90 border border-zinc-200/60 dark:border-zinc-700/70 shadow-2xs transition-transform duration-300 group-hover/column:scale-105"
              style={{ color: primaryColor }}
            >
              <IconComponent className="w-5 h-5" />
            </div>

            <div className="min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-zinc-400 dark:text-zinc-500 block mb-0.5">
                <EditableElement
                  targetId={`home.showcase.${column.flag}.label`}
                  label="Showcase Column Label"
                  inline
                >
                  <span>{column.label}</span>
                </EditableElement>
              </span>
              <h3 className="text-lg sm:text-xl font-black text-zinc-900 dark:text-white tracking-tight truncate">
                <EditableElement
                  targetId={`home.showcase.${column.flag}.title`}
                  label="Showcase Column Title"
                  inline
                >
                  <span>{column.title}</span>
                </EditableElement>
              </h3>
            </div>
          </div>

          <Link
            href={column.href}
            aria-label={`See all ${column.title}`}
            className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950 flex items-center justify-center shrink-0 transition-all duration-300 group-hover/column:translate-x-0.5"
          >
            <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </div>

        {/* Stacked Product List */}
        <div className="relative flex flex-col gap-3.5">
          {products.map((product: any, pIdx: number) => (
            <div
              key={`${product.id || column.flag}-${pIdx}`}
              className="transition-transform duration-200 hover:translate-x-1"
            >
              <ProductCard product={product} variant="list" />
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center justify-center py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400 gap-2">
              <span
                className="w-1.5 h-1.5 rounded-full animate-ping"
                style={{ backgroundColor: primaryColor }}
              />
              <span>Updating picks...</span>
            </div>
          )}
        </div>
      </div>

      {/* Column Footer CTA */}
      <div className="mt-5 pt-3.5 border-t border-zinc-100 dark:border-zinc-800/70">
        <Link
          href={column.href}
          className="group/link inline-flex items-center justify-between w-full text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
        >
          <span>Explore {column.title}</span>
          <span
            className="inline-flex items-center gap-1 font-black"
            style={{ color: primaryColor }}
          >
            <span>See All</span>
            <ArrowRightIcon className="w-3.5 h-3.5 transition-transform duration-200 group-hover/link:translate-x-1" />
          </span>
        </Link>
      </div>
    </motion.div>
  );
}

export default function ProductShowcaseGrid({
  companyId,
}: {
  companyId: string;
}) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#FF8FA3';
  const secondaryColor = storeFormData?.themeSettings?.secondaryColor || '#70D6FF';
  const [activeMobileTab, setActiveMobileTab] = useState<ListingFlag>('isOnOffer');

  const activeMobileColumn =
    productColumns.find((col) => col.flag === activeMobileTab) || productColumns[0];

  return (
    <section
      aria-label="Curated Baby Favorites"
      className="relative py-16 sm:py-20 lg:py-28 bg-zinc-50/70 dark:bg-zinc-950 transition-colors duration-500 overflow-hidden"
    >
      {/* Ambient Dual-Tone Nursery Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-24 right-[10%] w-[300px] sm:w-[460px] lg:w-[580px] h-[300px] sm:h-[460px] lg:h-[580px] rounded-full blur-[120px] opacity-25 dark:opacity-15"
          style={{ backgroundColor: `${secondaryColor}45` }}
        />
        <div
          className="absolute -bottom-24 left-[8%] w-[300px] sm:w-[460px] lg:w-[580px] h-[300px] sm:h-[460px] lg:h-[580px] rounded-full blur-[120px] opacity-25 dark:opacity-15"
          style={{ backgroundColor: `${primaryColor}40` }}
        />
      </div>

      <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12 relative z-10">
        {/* Section Heading Row */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 sm:mb-14">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200/70 dark:border-zinc-800 shadow-2xs">
              <SparklesIcon className="w-4 h-4" style={{ color: primaryColor }} />
              <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.22em] text-zinc-600 dark:text-zinc-300">
                Daily Parent Favorites
              </span>
            </div>

            <h2 className="text-[clamp(2rem,4.2vw,3.75rem)] font-black text-zinc-900 dark:text-white leading-[0.98] tracking-tight">
              Curated{' '}
              <span
                className="bg-clip-text text-transparent"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
                }}
              >
                Highlights
              </span>
            </h2>

            <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 font-medium max-w-lg leading-relaxed">
              Compare our bestsellers, highest-rated essentials, trending deals, and fresh arrivals at a glance.
            </p>
          </div>

          <Link
            href="/babyecommerce/products"
            className="group inline-flex items-center gap-2.5 px-5 sm:px-7 py-3.5 sm:py-4 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 font-bold text-xs sm:text-sm tracking-wide shadow-lg shadow-zinc-900/10 dark:shadow-none transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 self-start md:self-auto"
          >
            <span>Browse Full Catalog</span>
            <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Mobile & Tablet (< xl): Interactive Spring-Animated Curation Tabs */}
        <div className="xl:hidden">
          <div
            role="tablist"
            aria-label="Product curation categories"
            className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-2 mb-5"
          >
            {productColumns.map((col) => {
              const isActive = col.flag === activeMobileTab;
              const TabIcon = col.icon;

              return (
                <button
                  key={col.flag}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveMobileTab(col.flag)}
                  className={`relative inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl text-xs font-extrabold uppercase tracking-wider whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-white'
                      : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="showcaseActiveTab"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-2xl shadow-md"
                      style={{
                        background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
                      }}
                    />
                  )}
                  <TabIcon className="relative z-10 w-4 h-4" />
                  <span className="relative z-10">{col.title}</span>
                </button>
              );
            })}
          </div>

          {/* On md–lg tablets, show 2 columns side-by-side starting with active tab; on mobile show active tab */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeMobileColumn.flag}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
              className="grid grid-cols-1 md:grid-cols-2 gap-5"
            >
              <ShowcaseColumn
                column={activeMobileColumn}
                index={0}
                companyId={companyId}
                primaryColor={primaryColor}
                secondaryColor={secondaryColor}
              />

              {/* Secondary companion column on tablet viewports for balanced 2-up layout */}
              <div className="hidden md:block">
                {(() => {
                  const currentIdx = productColumns.findIndex(
                    (c) => c.flag === activeMobileTab
                  );
                  const companionColumn =
                    productColumns[(currentIdx + 1) % productColumns.length];
                  return (
                    <ShowcaseColumn
                      column={companionColumn}
                      index={1}
                      companyId={companyId}
                      primaryColor={primaryColor}
                      secondaryColor={secondaryColor}
                    />
                  );
                })()}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Desktop (xl+): Balanced 4-Column Merchandising Grid */}
        <div className="hidden xl:grid xl:grid-cols-4 gap-6 2xl:gap-7">
          {productColumns.map((column, idx) => (
            <ShowcaseColumn
              key={column.flag}
              column={column}
              index={idx}
              companyId={companyId}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
            />
          ))}
        </div>
      </div>
    </section>
  );
}