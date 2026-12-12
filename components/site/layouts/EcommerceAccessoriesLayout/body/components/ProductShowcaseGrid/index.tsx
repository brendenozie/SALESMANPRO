'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import useSWR from 'swr';
import { EditableElement } from '@/components/site/EditableElement';
import {
  BoltIcon,
  WrenchScrewdriverIcon,
  ArrowUpRightIcon,
  FireIcon,
  StarIcon,
  SparklesIcon,
  TagIcon
} from '@heroicons/react/24/solid';
import { useStoreContext } from '@/contexts/StoreContext';
import { MarketListingForm } from '@/types/typings';
import ProductCard from './ProductCard';

type ListingFlag = 'isOnOffer' | 'isFeatured' | 'isNewArrival' | 'isFlashDeal';

interface ProductColumnConfig {
  title: string;
  label: string;
  code: string;
  flag: ListingFlag;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  fallback: Partial<MarketListingForm>[];
}

const FALLBACK_PRODUCTS: Record<ListingFlag, Partial<MarketListingForm>[]> = {
  isOnOffer: [
    {
      id: 'performance-rotors-01',
      name: 'Slotted Brake Rotors',
      sellingPrice: 15500,
      finalPrice: 13500,
      images: [
        'https://images.unsplash.com/photo-1486262715619-670810a070e1?q=80&w=600&auto=format&fit=crop'
      ]
    }
  ],
  isFeatured: [
    {
      id: 'forged-alloy-19',
      name: '19" Forged Alloys',
      sellingPrice: 45000,
      finalPrice: 45000,
      images: [
        'https://images.unsplash.com/photo-1620882194639-6512e022739a?q=80&w=600&auto=format&fit=crop'
      ]
    }
  ],
  isNewArrival: [
    {
      id: 'led-matrix-hdl',
      name: 'LED Matrix Headlights',
      sellingPrice: 28400,
      finalPrice: 28400,
      images: [
        'https://images.unsplash.com/photo-1605348325605-77987df1076b?q=80&w=600&auto=format&fit=crop'
      ]
    }
  ],
  isFlashDeal: [
    {
      id: 'turbo-kit-v2',
      name: 'V2 Twin-Scroll Turbo',
      sellingPrice: 85000,
      finalPrice: 75000,
      images: [
        'https://images.unsplash.com/photo-1600705722908-bab1e61c0b4d?q=80&w=600&auto=format&fit=crop'
      ]
    }
  ]
};

const productColumns: ProductColumnConfig[] = [
  {
    title: 'Top Sells',
    label: 'High Demand',
    code: '01',
    flag: 'isOnOffer',
    icon: TagIcon,
    fallback: FALLBACK_PRODUCTS.isOnOffer
  },
  {
    title: 'Top Rated',
    label: 'Track Tested',
    code: '02',
    flag: 'isFeatured',
    icon: StarIcon,
    fallback: FALLBACK_PRODUCTS.isFeatured
  },
  {
    title: 'Trending',
    label: 'Hot Rotation',
    code: '03',
    flag: 'isFlashDeal',
    icon: FireIcon,
    fallback: FALLBACK_PRODUCTS.isFlashDeal
  },
  {
    title: 'New Arrivals',
    label: 'Latest Drop',
    code: '04',
    flag: 'isNewArrival',
    icon: SparklesIcon,
    fallback: FALLBACK_PRODUCTS.isNewArrival
  }
];

const fetcher = (url: string) => fetch(url).then((res) => res.json());

function useMarketplaceProducts(
  companyId: string,
  flag: ListingFlag,
  fallback: Partial<MarketListingForm>[]
) {
  const url = `/api/site/productsByFlag?companyId=${companyId}&flag=${flag}&limit=4`;
  const { data, isLoading } = useSWR(url, fetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 30000
  });

  return {
    products: Array.isArray(data?.data) && data.data.length > 0 ? data.data : fallback,
    isLoading
  };
}

function ShowcaseColumn({
  column,
  companyId,
  primaryColor,
  index
}: {
  column: ProductColumnConfig;
  companyId: string;
  primaryColor: string;
  index: number;
}) {
  const { products, isLoading } = useMarketplaceProducts(
    companyId,
    column.flag,
    column.fallback
  );
  const Icon = column.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.07, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      viewport={{ once: true, amount: 0.1 }}
      className="flex flex-col h-full group/column rounded-2xl sm:rounded-3xl bg-zinc-50/70 dark:bg-zinc-900/40 border border-zinc-200/80 dark:border-zinc-800/80 p-4 sm:p-5 lg:p-6 transition-colors duration-300"
    >
      {/* Diagnostic Column Header */}
      <div className="mb-5 sm:mb-6 relative pb-4 border-b border-zinc-200/90 dark:border-zinc-800/90">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="inline-flex items-center gap-2">
            <span
              className="w-6 h-6 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200/90 dark:border-zinc-800 flex items-center justify-center shadow-xs"
            >
              <Icon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
            </span>
            <span className="font-mono text-[10px] font-extrabold tracking-[0.2em] uppercase text-zinc-500 dark:text-zinc-400">
              <EditableElement
                targetId={`home.showcase.${column.flag}.label`}
                label="Showcase Column Label"
                inline
              >
                <span>{column.label}</span>
              </EditableElement>
            </span>
          </div>

          <span className="font-mono text-[10px] font-bold text-zinc-400 dark:text-zinc-600">
            CH-{column.code}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-zinc-950 dark:text-white">
            <EditableElement
              targetId={`home.showcase.${column.flag}.title`}
              label="Showcase Column Title"
              inline
            >
              <span>{column.title}</span>
            </EditableElement>
          </h3>

          <Link
            href={`/automotiveecommerce/products?flag=${column.flag}`}
            aria-label={`View all ${column.title}`}
            className="w-8 h-8 rounded-full bg-white dark:bg-zinc-950 border border-zinc-200/90 dark:border-zinc-800 flex items-center justify-center text-zinc-600 dark:text-zinc-300 group-hover/column:border-zinc-950 dark:group-hover/column:border-white transition-all"
          >
            <ArrowUpRightIcon
              className="w-4 h-4 transition-transform duration-300 group-hover/column:translate-x-0.5 group-hover/column:-translate-y-0.5"
              style={{ color: primaryColor }}
            />
          </Link>
        </div>

        {/* Dynamic Progress Bar Accent */}
        <div
          className="absolute bottom-[-1px] left-0 h-[2px] w-10 transition-all duration-500 ease-out group-hover/column:w-full rounded-full"
          style={{ backgroundColor: primaryColor }}
        />
      </div>

      {/* Product Cards Stack */}
      <div className="flex flex-col gap-4 sm:gap-5 flex-grow">
        {products.map((product: any, pIdx: number) => (
          <div
            key={`${product.id || pIdx}-${pIdx}`}
            className="w-full rounded-2xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 hover:shadow-lg hover:shadow-zinc-950/5 dark:hover:shadow-black/50 transition-all duration-300"
          >
            <ProductCard product={product as MarketListingForm} />
          </div>
        ))}

        {isLoading && (
          <div className="space-y-4">
            {[1, 2].map((skeletonIdx) => (
              <div
                key={skeletonIdx}
                className="rounded-2xl border border-zinc-200/70 dark:border-zinc-800/70 bg-white/60 dark:bg-zinc-950/60 p-4 animate-pulse"
              >
                <div className="w-full h-36 rounded-xl bg-zinc-200/80 dark:bg-zinc-800/80 mb-3" />
                <div className="h-3.5 w-2/3 rounded bg-zinc-200/80 dark:bg-zinc-800/80 mb-2" />
                <div className="h-4 w-1/3 rounded bg-zinc-200/80 dark:bg-zinc-800/80" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Column Footer View-All Link */}
      <Link
        href={`/automotiveecommerce/products?flag=${column.flag}`}
        className="mt-5 pt-3.5 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between text-[11px] font-extrabold uppercase tracking-[0.16em] text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors"
      >
        <span>Explore {column.title}</span>
        <ArrowUpRightIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
      </Link>
    </motion.div>
  );
}

export default function AutomotiveShowcaseGrid({ companyId }: { companyId: string }) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';
  const [activeMobileTab, setActiveMobileTab] = useState<ListingFlag>('isOnOffer');

  const activeColumn =
    productColumns.find((col) => col.flag === activeMobileTab) || productColumns[0];

  return (
    <section
      style={{ '--primary-color': primaryColor } as React.CSSProperties}
      className="relative w-full py-14 sm:py-20 lg:py-24 bg-white dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50 border-t border-zinc-200/80 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none z-0"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px'
        }}
      />

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 sm:mb-12 gap-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 mb-3.5">
              <WrenchScrewdriverIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
              <span className="font-mono text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
                Telemetry Matrix · Curated Channels
              </span>
            </div>

            <h2 className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white uppercase tracking-tight leading-[0.96]">
              Parts{' '}
              <span style={{ color: primaryColor }}>
                Index & Rankings
              </span>
            </h2>
          </div>

          <Link
            href="/automotiveecommerce/products"
            className="inline-flex items-center gap-2 self-start md:self-auto px-5 py-3 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-extrabold uppercase tracking-[0.16em] shadow-sm hover:opacity-95 transition-all"
          >
            <BoltIcon className="w-4 h-4" style={{ color: primaryColor }} />
            <span>Full Catalog</span>
            <ArrowUpRightIcon className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Mobile & Tablet Channel Switcher (< lg) */}
        <div className="lg:hidden mb-6">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {productColumns.map((col) => {
              const isSelected = col.flag === activeMobileTab;
              const TabIcon = col.icon;
              return (
                <button
                  key={col.flag}
                  type="button"
                  onClick={() => setActiveMobileTab(col.flag)}
                  style={isSelected ? { backgroundColor: primaryColor } : undefined}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-extrabold uppercase tracking-wider transition-all flex-shrink-0 cursor-pointer ${isSelected
                      ? 'text-zinc-950 shadow-md'
                      : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-800 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                >
                  <TabIcon className="w-3.5 h-3.5" />
                  <span>{col.title}</span>
                </button>
              );
            })}
          </div>

          {/* Active Channel View on Mobile/Tablet */}
          <div className="mt-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeColumn.flag}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >
                <ShowcaseColumn
                  column={activeColumn}
                  companyId={companyId}
                  primaryColor={primaryColor}
                  index={0}
                />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Desktop 4-Column Telemetry Matrix (lg+) */}
        <div className="hidden lg:grid lg:grid-cols-4 gap-6 items-stretch">
          {productColumns.map((column, idx) => (
            <ShowcaseColumn
              key={column.flag}
              column={column}
              companyId={companyId}
              primaryColor={primaryColor}
              index={idx}
            />
          ))}
        </div>
      </div>
    </section>
  );
}