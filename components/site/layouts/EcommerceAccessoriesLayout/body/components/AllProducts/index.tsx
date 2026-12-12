'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { EditableElement } from '@/components/site/EditableElement';
import {
  ArrowUpRightIcon,
  Squares2X2Icon,
  AdjustmentsHorizontalIcon,
  WrenchScrewdriverIcon,
  MapPinIcon,
  CheckBadgeIcon,
  FunnelIcon
} from '@heroicons/react/24/solid';
import ProductCard from '../ProductShowcaseGrid/ProductCard';

interface AllProductsProps {
  id: string;
  marketplaceListings: any[];
  themeSettings: Record<string, any> | null;
}

type FilterTab = 'ALL' | 'OFFERS' | 'FEATURED' | 'NEW';
type SortOption = 'DEFAULT' | 'PRICE_ASC' | 'PRICE_DESC';

export default function AutomotiveInventoryGrid({
  id,
  marketplaceListings = [],
  themeSettings
}: AllProductsProps) {
  const primaryColor = themeSettings?.primaryColor || '#F59E0B';

  const [activeFilter, setActiveFilter] = useState<FilterTab>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('DEFAULT');

  // Determine available smart filter tabs based on actual listings
  const filterTabs = useMemo(() => {
    const hasOffers = marketplaceListings.some((p) => p?.isOnOffer || p?.isFlashDeal);
    const hasFeatured = marketplaceListings.some((p) => p?.isFeatured);
    const hasNew = marketplaceListings.some((p) => p?.isNewArrival);

    const tabs: Array<{ key: FilterTab; label: string; count: number }> = [
      { key: 'ALL', label: 'All Parts', count: marketplaceListings.length }
    ];

    if (hasOffers) {
      tabs.push({
        key: 'OFFERS',
        label: 'On Offer',
        count: marketplaceListings.filter((p) => p?.isOnOffer || p?.isFlashDeal).length
      });
    }
    if (hasFeatured) {
      tabs.push({
        key: 'FEATURED',
        label: 'Top Rated',
        count: marketplaceListings.filter((p) => p?.isFeatured).length
      });
    }
    if (hasNew) {
      tabs.push({
        key: 'NEW',
        label: 'New Arrivals',
        count: marketplaceListings.filter((p) => p?.isNewArrival).length
      });
    }

    return tabs;
  }, [marketplaceListings]);

  const filteredAndSortedListings = useMemo(() => {
    let list = [...marketplaceListings];

    if (activeFilter === 'OFFERS') {
      list = list.filter((p) => p?.isOnOffer || p?.isFlashDeal);
    } else if (activeFilter === 'FEATURED') {
      list = list.filter((p) => p?.isFeatured);
    } else if (activeFilter === 'NEW') {
      list = list.filter((p) => p?.isNewArrival);
    }

    if (sortBy === 'PRICE_ASC') {
      list.sort(
        (a, b) =>
          Number(a?.finalPrice ?? a?.sellingPrice ?? 0) -
          Number(b?.finalPrice ?? b?.sellingPrice ?? 0)
      );
    } else if (sortBy === 'PRICE_DESC') {
      list.sort(
        (a, b) =>
          Number(b?.finalPrice ?? b?.sellingPrice ?? 0) -
          Number(a?.finalPrice ?? a?.sellingPrice ?? 0)
      );
    }

    return list;
  }, [marketplaceListings, activeFilter, sortBy]);

  if (!marketplaceListings || marketplaceListings.length === 0) return null;

  return (
    <section
      style={{ '--primary-color': primaryColor } as React.CSSProperties}
      className="relative py-14 sm:py-20 lg:py-24 bg-zinc-50/70 dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px'
        }}
      />

      {/* Ambient Accent Lighting */}
      <div
        className="absolute -top-24 right-0 w-[380px] sm:w-[600px] h-[380px] sm:h-[600px] rounded-full blur-[150px] opacity-10 dark:opacity-15 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />
      <div
        className="absolute -bottom-24 left-0 w-[340px] sm:w-[540px] h-[340px] sm:h-[540px] rounded-full blur-[150px] opacity-10 dark:opacity-15 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Header: High-Performance Command Layout */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-8 sm:mb-10 gap-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-sm mb-4">
              <WrenchScrewdriverIcon className="w-4 h-4" style={{ color: primaryColor }} />
              <EditableElement
                targetId="home.all-products.badge"
                componentKey="AllProducts"
                elementKey="badge"
                label="AllProducts Badge"
                inline
              >
                <span className="font-mono text-[10px] sm:text-xs font-black uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
                  Live Inventory Feed
                </span>
              </EditableElement>
            </div>

            <EditableElement
              targetId="home.all-products.title"
              componentKey="AllProducts"
              elementKey="title"
              label="AllProducts Title"
            >
              <h2 className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white leading-[0.96] tracking-tight uppercase">
                Performance{' '}
                <span style={{ color: primaryColor }}>
                  Parts Catalog
                </span>
              </h2>
            </EditableElement>
          </div>

          <div className="flex items-center gap-3 self-start lg:self-auto">
            <Link href="/automotiveecommerce/products">
              <motion.span
                whileHover={{ scale: 1.02, y: -1 }}
                whileTap={{ scale: 0.98 }}
                className="group inline-flex items-center gap-2.5 px-6 sm:px-7 py-3.5 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-extrabold text-xs uppercase tracking-[0.16em] shadow-md hover:opacity-95 transition-all cursor-pointer"
              >
                <Squares2X2Icon className="w-4 h-4" style={{ color: primaryColor }} />
                <span>Access Full Garage</span>
                <ArrowUpRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </motion.span>
            </Link>
          </div>
        </div>

        {/* Interactive Filter & Sort Command Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 mb-7 sm:mb-9 p-3 sm:px-4 sm:py-3 rounded-2xl bg-white/90 dark:bg-zinc-900/75 backdrop-blur-md border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs">
          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mr-1.5 flex-shrink-0">
              <FunnelIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
              Filter:
            </span>

            {filterTabs.map((tab) => {
              const isSelected = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveFilter(tab.key)}
                  style={isSelected ? { backgroundColor: primaryColor } : undefined}
                  className={`px-3.5 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider transition-all flex-shrink-0 cursor-pointer ${isSelected
                      ? 'text-zinc-950 shadow-sm'
                      : 'bg-zinc-100 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                >
                  {tab.label}{' '}
                  <span className="opacity-70 font-mono text-[10px]">({tab.count})</span>
                </button>
              );
            })}
          </div>

          {/* Sort Selector */}
          <div className="flex items-center justify-between sm:justify-end gap-2.5 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-zinc-200/70 dark:border-zinc-800/70">
            <label
              htmlFor={`inventory-sort-${id}`}
              className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500"
            >
              Sort:
            </label>
            <select
              id={`inventory-sort-${id}`}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="text-xs font-extrabold uppercase tracking-wider bg-zinc-100 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200/90 dark:border-zinc-800 rounded-xl px-3 py-1.5 focus:outline-none cursor-pointer"
            >
              <option value="DEFAULT">Featured Order</option>
              <option value="PRICE_ASC">Price: Low to High</option>
              <option value="PRICE_DESC">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Proportional Inventory Grid */}
        <motion.div
          layout
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 lg:gap-6 items-stretch"
        >
          <AnimatePresence mode="popLayout">
            {filteredAndSortedListings.map((product, idx) => (
              <motion.div
                layout
                key={product.id || idx}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.3, delay: Math.min(idx * 0.03, 0.25) }}
                className="group relative h-full"
              >
                <div className="relative h-full rounded-2xl sm:rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm hover:shadow-xl hover:shadow-zinc-950/10 dark:hover:shadow-black/60 transition-all duration-300 overflow-hidden flex flex-col">
                  {/* Top Accent Line on Hover */}
                  <div
                    className="absolute top-0 inset-x-0 h-1 scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300 z-20"
                    style={{ backgroundColor: primaryColor }}
                  />

                  <ProductCard product={product} />
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>

        {/* Telemetry Status Footer */}
        <div className="mt-12 sm:mt-16 flex flex-col lg:flex-row items-center justify-between gap-6 bg-white dark:bg-zinc-900/75 p-5 sm:p-7 rounded-2xl sm:rounded-3xl border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm backdrop-blur-md">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center lg:justify-start gap-6 sm:gap-10 w-full lg:w-auto">
            {/* Metric 1: Active Parts */}
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/90 dark:border-zinc-800 flex items-center justify-center flex-shrink-0">
                <Squares2X2Icon className="w-5 h-5" style={{ color: primaryColor }} />
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Showing Parts
                </p>
                <p className="text-xl sm:text-2xl font-black text-zinc-950 dark:text-white leading-tight">
                  {filteredAndSortedListings.length}{' '}
                  <span className="text-xs font-bold text-zinc-400">
                    / {marketplaceListings.length}
                  </span>
                </p>
              </div>
            </div>

            <div className="hidden sm:block w-px h-10 bg-zinc-200 dark:bg-zinc-800" />

            {/* Metric 2: Dispatch Hub */}
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/90 dark:border-zinc-800 flex items-center justify-center flex-shrink-0">
                <MapPinIcon className="w-5 h-5" style={{ color: primaryColor }} />
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Dispatch Hub
                </p>
                <p className="text-xl sm:text-2xl font-black text-zinc-950 dark:text-white leading-tight">
                  KE / Nairobi
                </p>
              </div>
            </div>

            <div className="hidden md:block w-px h-10 bg-zinc-200 dark:bg-zinc-800" />

            {/* Metric 3: Quality Assurance */}
            <div className="col-span-2 sm:col-span-1 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/90 dark:border-zinc-800 flex items-center justify-center flex-shrink-0">
                <CheckBadgeIcon className="w-5 h-5" style={{ color: primaryColor }} />
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Quality Standard
                </p>
                <p className="text-sm sm:text-base font-black text-zinc-950 dark:text-white uppercase">
                  OEM+ Fitment Verified
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 self-stretch sm:self-center justify-between sm:justify-end">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800">
              <span
                className="w-2 h-2 rounded-full animate-pulse"
                style={{ backgroundColor: primaryColor }}
              />
              <AdjustmentsHorizontalIcon className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-600 dark:text-zinc-300">
                Telemetry Active
              </span>
            </div>

            <Link
              href="/automotiveecommerce/products"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider text-zinc-950 shadow-sm hover:opacity-90 transition-opacity"
              style={{ backgroundColor: primaryColor }}
            >
              <span>All Parts</span>
              <ArrowUpRightIcon className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}