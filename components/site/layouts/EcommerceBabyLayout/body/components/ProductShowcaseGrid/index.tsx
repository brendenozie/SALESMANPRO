'use client';

import { EditableElement } from '@/components/site/EditableElement';
import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useStoreContext } from '@/contexts/StoreContext';
import useSWR from 'swr';
import Link from 'next/link';
import { ArrowRightIcon, SparklesIcon } from '@heroicons/react/24/outline';
import ProductCard from './ProductCard';
import { MarketListingForm } from '@/types/typings';

type ListingFlag = 'isOnOffer' | 'isFeatured' | 'isNewArrival' | 'isFlashDeal';

interface ProductColumnConfig {
  title: string;
  label: string;
  flag: ListingFlag;
  href: string;
  fallback: Partial<MarketListingForm>[];
}

const FALLBACK_PRODUCTS: Record<ListingFlag, Partial<MarketListingForm>[]> = {
  isOnOffer: [
    {
      id: 'pink-hoodie',
      name: 'Organic Cloud Hoodie',
      sellingPrice: 1450,
      finalPrice: 1150,
      images: ['https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?auto=format&fit=crop&w=600&q=80'],
    },
    {
      id: 'wooden-push-car',
      name: 'Beechwood Glide Car',
      sellingPrice: 2200,
      finalPrice: 1750,
      images: ['https://images.unsplash.com/photo-1594787318286-3d835c1d207f?auto=format&fit=crop&w=600&q=80'],
    },
    {
      id: 'newborn-muslin-set',
      name: 'Newborn Muslin Set',
      sellingPrice: 1800,
      finalPrice: 1490,
      images: ['https://images.unsplash.com/photo-1522771935876-249711cd40f2?auto=format&fit=crop&w=600&q=80'],
    },
  ],
  isFeatured: [
    {
      id: 'winter-hat-for-baby',
      name: 'Knit Bear Bonnet',
      sellingPrice: 950,
      finalPrice: 790,
      images: ['https://images.unsplash.com/photo-1522771935876-249711cd40f2?auto=format&fit=crop&w=600&q=80'],
    },
    {
      id: 'bamboo-diaper-pack',
      name: 'Ultra-Soft Bamboo Diapers',
      sellingPrice: 3200,
      finalPrice: 2850,
      images: ['https://images.unsplash.com/photo-1617330780360-6060c4c4d57c?auto=format&fit=crop&w=600&q=80'],
    },
    {
      id: 'montessori-activity-set',
      name: 'Sensory Stacker Set',
      sellingPrice: 2600,
      finalPrice: 2290,
      images: ['https://images.unsplash.com/photo-1532330393533-443990a51d10?auto=format&fit=crop&w=600&q=80'],
    },
  ],
  isFlashDeal: [
    {
      id: 'puzzle-game',
      name: 'Chunky Animal Puzzle',
      sellingPrice: 1950,
      finalPrice: 1550,
      images: ['https://images.unsplash.com/photo-1585435557343-3b092031a831?auto=format&fit=crop&w=600&q=80'],
    },
    {
      id: 'baby-shampoo',
      name: 'Chamomile Baby Wash',
      sellingPrice: 1500,
      finalPrice: 1200,
      images: ['https://images.unsplash.com/photo-1559599101-f09722fb4948?auto=format&fit=crop&w=600&q=80'],
    },
    {
      id: 'plush-companion',
      name: 'Cuddle Bunny Plush',
      sellingPrice: 2100,
      finalPrice: 1690,
      images: ['https://images.unsplash.com/photo-1546776310-eef45dd6d63c?auto=format&fit=crop&w=600&q=80'],
    },
  ],
  isNewArrival: [
    {
      id: 'first-walker-shoes',
      name: 'Soft-Sole First Walkers',
      sellingPrice: 1650,
      finalPrice: 1390,
      images: ['https://images.unsplash.com/photo-1514989940723-e8e51635b782?auto=format&fit=crop&w=600&q=80'],
    },
    {
      id: 'compact-stroller',
      name: 'FeatherFold City Stroller',
      sellingPrice: 38000,
      finalPrice: 34500,
      images: ['https://images.unsplash.com/photo-1591339102716-4bc24f7c41bc?auto=format&fit=crop&w=600&q=80'],
    },
    {
      id: 'linen-romper',
      name: 'Sky Linen Romper',
      sellingPrice: 1800,
      finalPrice: 1490,
      images: ['https://images.unsplash.com/photo-1518831959646-742c3a14ebf7?auto=format&fit=crop&w=600&q=80'],
    },
  ],
};

const productColumns: ProductColumnConfig[] = [
  {
    title: 'Top Sells',
    label: 'Popular Picks',
    flag: 'isOnOffer',
    href: '/babyecommerce/products?flag=isOnOffer',
    fallback: FALLBACK_PRODUCTS.isOnOffer,
  },
  {
    title: 'Top Rated',
    label: 'Parent Approved',
    flag: 'isFeatured',
    href: '/babyecommerce/products?flag=isFeatured',
    fallback: FALLBACK_PRODUCTS.isFeatured,
  },
  {
    title: 'Trending',
    label: 'Loved Right Now',
    flag: 'isFlashDeal',
    href: '/babyecommerce/products?flag=isFlashDeal',
    fallback: FALLBACK_PRODUCTS.isFlashDeal,
  },
  {
    title: 'New Arrivals',
    label: 'Just In',
    flag: 'isNewArrival',
    href: '/babyecommerce/products?flag=isNewArrival',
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
}: {
  column: ProductColumnConfig;
  index: number;
  companyId: string;
  primaryColor: string;
}) {
  const { products, isLoading } = useMarketplaceProducts(
    companyId,
    column.flag,
    column.fallback
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: index * 0.07 }}
      viewport={{ once: true, amount: 0.15 }}
      className="group/column flex flex-col bg-white/70 dark:bg-zinc-900/50 border border-zinc-200/60 dark:border-zinc-800/80 rounded-[2rem] p-4 sm:p-5 backdrop-blur-xs"
    >
      {/* Column Header */}
      <div className="mb-5 pb-3 border-b border-zinc-200/70 dark:border-zinc-800 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[10px] font-black uppercase tracking-[0.22em] text-zinc-400 dark:text-zinc-500 block mb-1">
            <EditableElement
              targetId={`home.showcase.${column.flag}.label`}
              label="Showcase Column Label"
              inline
            >
              <span>{column.label}</span>
            </EditableElement>
          </span>
          <h3 className="font-serif italic font-bold text-2xl text-zinc-900 dark:text-white tracking-tight truncate">
            <EditableElement
              targetId={`home.showcase.${column.flag}.title`}
              label="Showcase Column Title"
              inline
            >
              <span>{column.title}</span>
            </EditableElement>
          </h3>
        </div>

        <Link
          href={column.href}
          aria-label={`See all ${column.title}`}
          className="w-8 h-8 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900 hover:text-white dark:hover:bg-white dark:hover:text-zinc-900 flex items-center justify-center shrink-0 transition-colors"
        >
          <ArrowRightIcon className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Stacked Product List */}
      <div className="relative flex flex-col gap-3">
        {products.map((product: any, pIdx: number) => (
          <ProductCard
            key={`${product.id || column.flag}-${pIdx}`}
            product={product}
            variant="list"
          />
        ))}

        {isLoading && (
          <div className="flex items-center justify-center py-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400 gap-2">
            <span
              className="w-1.5 h-1.5 rounded-full animate-ping"
              style={{ backgroundColor: primaryColor }}
            />
            <span>Refreshing...</span>
          </div>
        )}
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
  const [activeMobileTab, setActiveMobileTab] = useState<ListingFlag>('isOnOffer');

  const activeMobileColumn =
    productColumns.find((col) => col.flag === activeMobileTab) || productColumns[0];

  return (
    <section
      aria-label="Curated Baby Favorites"
      className="relative mx-auto px-4 sm:px-6 lg:px-10 xl:px-12 py-16 sm:py-24 lg:py-28 bg-[#FAFAFA] dark:bg-zinc-950 transition-colors duration-500 overflow-hidden"
    >
      {/* Ambient Soft Nursery Orbs */}
      <div className="absolute top-0 right-0 w-[440px] h-[440px] bg-sky-200/35 dark:bg-sky-900/15 rounded-full blur-[130px] pointer-events-none" />
      <div
        className="absolute bottom-0 left-0 w-[480px] h-[480px] rounded-full blur-[140px] opacity-20 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1600px] mx-auto relative z-10">
        {/* Section Heading Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-12">
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 shadow-2xs mb-3">
              <SparklesIcon className="w-4 h-4" style={{ color: primaryColor }} />
              <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.22em] text-zinc-500 dark:text-zinc-400">
                Daily Parent Favorites
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-zinc-900 dark:text-white tracking-tight">
              Curated{' '}
              <span className="font-serif italic font-bold text-zinc-700 dark:text-zinc-200">
                Highlights
              </span>
            </h2>
          </div>

          <Link
            href="/babyecommerce/products"
            className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white group self-start sm:self-auto"
          >
            <span>Browse Full Catalog</span>
            <ArrowRightIcon className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Mobile & Small Tablet (< lg): Interactive Curation Tabs */}
        <div className="lg:hidden">
          <div
            role="tablist"
            aria-label="Product curation categories"
            className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-3 mb-4"
          >
            {productColumns.map((col) => {
              const isActive = col.flag === activeMobileTab;
              return (
                <button
                  key={col.flag}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveMobileTab(col.flag)}
                  style={isActive ? { backgroundColor: primaryColor } : undefined}
                  className={`px-4 py-2.5 rounded-full text-xs font-extrabold uppercase tracking-wider whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-white shadow-sm'
                      : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-800'
                  }`}
                >
                  {col.title}
                </button>
              );
            })}
          </div>

          <ShowcaseColumn
            key={activeMobileColumn.flag}
            column={activeMobileColumn}
            index={0}
            companyId={companyId}
            primaryColor={primaryColor}
          />
        </div>

        {/* Desktop (lg+): Balanced 4-Column Merchandising Grid */}
        <div className="hidden lg:grid lg:grid-cols-4 gap-6 xl:gap-7">
          {productColumns.map((column, idx) => (
            <ShowcaseColumn
              key={column.flag}
              column={column}
              index={idx}
              companyId={companyId}
              primaryColor={primaryColor}
            />
          ))}
        </div>
      </div>
    </section>
  );
}