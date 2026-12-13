'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { EditableElement } from '@/components/site/EditableElement';
import {
  BoltIcon,
  StarIcon,
  FireIcon,
  SparklesIcon,
  ArrowUpRightIcon,
  AdjustmentsHorizontalIcon,
  Squares2X2Icon,
} from '@heroicons/react/24/solid';
import { useStoreContext } from '@/contexts/StoreContext';
import useSWR from 'swr';
import ProductCard from './ProductCard';
import { MarketListingForm } from '@/types/typings';

type ListingFlag = 'isOnOffer' | 'isFeatured' | 'isNewArrival' | 'isFlashDeal';

interface ProductColumnConfig {
  title: string;
  label: string;
  flag: ListingFlag;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  fallback: Partial<MarketListingForm>[];
}

const FALLBACK_PRODUCTS: Record<ListingFlag, Partial<MarketListingForm>[]> = {
  isOnOffer: [
    {
      id: 'impact-driver',
      name: 'Impact Driver V2 Professional Pack',
      sellingPrice: 12500,
      finalPrice: 11000,
      images: ['https://images.unsplash.com/photo-1504148455328-c376907d081c'],
      option: [],
    },
  ],
  isFeatured: [
    {
      id: 'steel-rebar',
      name: 'Reinforced High-Tensile Steel Rods Pack',
      sellingPrice: 1200,
      finalPrice: 1200,
      images: ['https://images.unsplash.com/photo-1530124566582-a618bc2615ad'],
      option: [],
    },
  ],
  isFlashDeal: [
    {
      id: 'heavy-duty-mixer',
      name: 'Industrial Concrete Mixer 500L',
      sellingPrice: 85000,
      finalPrice: 79000,
      images: ['https://images.unsplash.com/photo-1581094288338-2314dddb7ecc'],
      option: [],
    },
  ],
  isNewArrival: [
    {
      id: 'smart-meter',
      name: 'IoT Smart Digital Energy Monitor Pro',
      sellingPrice: 5400,
      finalPrice: 5400,
      images: ['https://images.unsplash.com/photo-1591136934893-b6c867a1d132'],
      option: [],
    },
  ],
};

const productColumns: ProductColumnConfig[] = [
  {
    title: 'Top Sells',
    label: 'High Demand',
    flag: 'isOnOffer',
    icon: BoltIcon,
    fallback: FALLBACK_PRODUCTS.isOnOffer,
  },
  {
    title: 'Top Rated',
    label: 'Field Tested',
    flag: 'isFeatured',
    icon: StarIcon,
    fallback: FALLBACK_PRODUCTS.isFeatured,
  },
  {
    title: 'Trending',
    label: 'Industry Standard',
    flag: 'isFlashDeal',
    icon: FireIcon,
    fallback: FALLBACK_PRODUCTS.isFlashDeal,
  },
  {
    title: 'New Arrivals',
    label: 'New Inventory',
    flag: 'isNewArrival',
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
    ? `/api/site/productsByFlag?companyId=${companyId}&flag=${flag}&limit=4`
    : null;

  const { data, error, isLoading } = useSWR(url, fetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 30000,
  });

  return {
    products:
      Array.isArray(data?.data) && data.data.length > 0 ? data.data : fallback,
    isLoading,
    error,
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
  const Icon = column.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.45, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      className="group/col flex flex-col rounded-2xl sm:rounded-3xl bg-white dark:bg-zinc-900/75 border border-zinc-200/90 dark:border-zinc-800/90 p-4 sm:p-5 lg:p-6 shadow-xs hover:shadow-xl dark:hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)] transition-all duration-300"
    >
      {/* Column Header Card */}
      <div className="relative pb-4 mb-5 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800/90 border border-zinc-200/70 dark:border-zinc-700/70">
            <Icon
              className="w-3.5 h-3.5 flex-shrink-0"
              style={{ color: primaryColor }}
            />
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-600 dark:text-zinc-300">
              <EditableElement
                targetId={`home.showcase.${column.flag}.label`}
                label="Showcase Column Label"
                inline
              >
                <span>{column.label}</span>
              </EditableElement>
            </span>
          </div>

          <span className="font-mono text-[11px] font-bold text-zinc-400 dark:text-zinc-500">
            // 0{index + 1}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-zinc-900 dark:text-white leading-none">
            <EditableElement
              targetId={`home.showcase.${column.flag}.title`}
              label="Showcase Column Title"
              defaultValue={column.title}
              inline
            >
              <span>{column.title}</span>
            </EditableElement>
          </h3>

          <Link
            href={`/hardwareecommerce/products?flag=${column.flag}`}
            aria-label={`View all ${column.title}`}
            className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-white transition-all group-hover/col:scale-105"
            style={{
              backgroundColor: undefined,
            }}
          >
            <ArrowUpRightIcon className="w-4 h-4 transition-transform duration-200 group-hover/col:translate-x-0.5 group-hover/col:-translate-y-0.5" />
          </Link>
        </div>

        {/* Dynamic Bottom Progress Accent */}
        <div
          className="absolute -bottom-[1px] left-0 h-[2px] w-14 rounded-full transition-all duration-500 group-hover/col:w-full"
          style={{ backgroundColor: primaryColor }}
        />
      </div>

      {/* Products Stack */}
      <div className="space-y-4 sm:space-y-5 flex-grow">
        {isLoading
          ? Array.from({ length: 3 }).map((_, skIdx) => (
              <div
                key={skIdx}
                className="h-28 rounded-xl sm:rounded-2xl bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200/60 dark:border-zinc-800 animate-pulse flex items-center gap-3 p-3"
              >
                <div className="w-20 h-20 rounded-xl bg-zinc-200 dark:bg-zinc-700/70 flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-3/4 rounded bg-zinc-200 dark:bg-zinc-700/70" />
                  <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-700/70" />
                  <div className="h-4 w-1/3 rounded bg-zinc-200 dark:bg-zinc-700/70" />
                </div>
              </div>
            ))
          : products.map((product: any, prodIdx: number) => (
              <div
                key={`${product.id || 'item'}-${prodIdx}`}
                className="w-full rounded-xl sm:rounded-2xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-950/60 hover:border-zinc-300 dark:hover:border-zinc-700 transition-all duration-200"
              >
                <ProductCard product={product} />
              </div>
            ))}
      </div>

      {/* Column Footer CTA */}
      <Link
        href={`/hardwareecommerce/products?flag=${column.flag}`}
        className="mt-5 pt-3.5 border-t border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between text-xs font-extrabold uppercase tracking-[0.16em] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
      >
        <span>Browse {column.title}</span>
        <span
          className="inline-flex items-center gap-1 font-mono text-[11px]"
          style={{ color: primaryColor }}
        >
          <span>All</span>
          <ArrowUpRightIcon className="w-3.5 h-3.5" />
        </span>
      </Link>
    </motion.div>
  );
}

export default function HardwareShowcaseGrid({
  companyId,
}: {
  companyId: string;
}) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';
  const [activeMobileTab, setActiveMobileTab] = useState<ListingFlag>('isOnOffer');

  return (
    <section
      aria-label="Curated Hardware Product Directory"
      className="relative w-full py-14 sm:py-20 lg:py-24 bg-zinc-50 dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900 overflow-hidden transition-colors duration-300"
    >
      {/* Precision Blueprint Grid Overlay */}
      <div
        className="absolute inset-0 opacity-[0.03] dark:opacity-[0.055] pointer-events-none text-zinc-900 dark:text-white"
        style={{
          backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
          backgroundSize: '36px 36px',
        }}
      />

      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        {/* =====================================================================
            SECTION HEADER
        ====================================================================== */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-8 sm:mb-12 lg:mb-14">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-2xs mb-3 sm:mb-4">
              <Squares2X2Icon
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0"
                style={{ color: primaryColor }}
              />
              <span className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.24em] text-zinc-700 dark:text-zinc-300">
                Curated Inventory Matrix
              </span>
            </div>

            <h2 className="text-[clamp(2rem,4.8vw,4.25rem)] font-black text-zinc-900 dark:text-white leading-[0.95] tracking-tight uppercase">
              Hardware
              <span className="block text-zinc-400 dark:text-zinc-500">
                Directory
              </span>
            </h2>
          </div>

          <Link
            href="/hardwareecommerce/products"
            className="self-start sm:self-auto inline-flex items-center gap-2.5 px-5 py-3 sm:px-6 sm:py-3.5 rounded-xl sm:rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 font-extrabold uppercase tracking-[0.14em] text-xs shadow-md hover:shadow-lg transition-all active:scale-95"
          >
            <AdjustmentsHorizontalIcon className="w-4 h-4 flex-shrink-0" />
            <span>Explore All Stock</span>
            <ArrowUpRightIcon className="w-4 h-4 flex-shrink-0" />
          </Link>
        </div>

        {/* =====================================================================
            MOBILE QUICK-FILTER TABS (< 768px)
            Prevents long 16-card vertical scrolling on phones while keeping
            all 4 columns visible side-by-side on Tablet (md) and Desktop (xl).
        ====================================================================== */}
        <div className="flex md:hidden items-center gap-2 overflow-x-auto pb-4 mb-4 scrollbar-none">
          {productColumns.map((col) => {
            const isSelected = activeMobileTab === col.flag;
            const TabIcon = col.icon;
            return (
              <button
                key={col.flag}
                type="button"
                onClick={() => setActiveMobileTab(col.flag)}
                style={
                  isSelected
                    ? {
                        backgroundColor: primaryColor,
                        borderColor: primaryColor,
                        color: '#ffffff',
                      }
                    : undefined
                }
                className={`flex-shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-extrabold uppercase tracking-wider transition-all ${
                  isSelected
                    ? 'shadow-md'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <TabIcon className="w-3.5 h-3.5" />
                <span>{col.title}</span>
              </button>
            );
          })}
        </div>

        {/* Mobile Single-Column Active View */}
        <div className="block md:hidden">
          {productColumns
            .filter((col) => col.flag === activeMobileTab)
            .map((column, idx) => (
              <ShowcaseColumn
                key={column.flag}
                column={column}
                index={idx}
                companyId={companyId}
                primaryColor={primaryColor}
              />
            ))}
        </div>

        {/* Tablet (2-Col) & Desktop (4-Col) Multi-Column Matrix */}
        <div className="hidden md:grid md:grid-cols-2 xl:grid-cols-4 gap-5 lg:gap-6 items-stretch">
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