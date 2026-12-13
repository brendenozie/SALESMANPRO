'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { motion, Variants } from 'framer-motion';
import { EditableElement } from '@/components/site/EditableElement';
import { useStateContext } from '@/contexts/ContextProvider';
import {
  ArrowUpRightIcon,
  Squares2X2Icon,
  AdjustmentsHorizontalIcon,
  MagnifyingGlassIcon,
  ShoppingBagIcon,
  CheckCircleIcon,
  XMarkIcon,
} from '@heroicons/react/24/solid';
import ProductCard from '../ProductShowcaseGrid/ProductCard';

interface AllProductsProps {
  id: string;
  marketplaceListings: any[];
  themeSettings: Record<string, any> | null;
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.03,
    },
  },
};

const itemVariants: Variants = {
  hidden: { y: 16, opacity: 0 },
  visible: {
    y: 0,
    opacity: 1,
    transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] },
  },
};

export default function HardwareInventoryGrid({
  id,
  marketplaceListings = [],
  themeSettings,
}: AllProductsProps) {
  const { cart } = useStateContext();
  const primary = themeSettings?.primaryColor || '#F59E0B';
  const secondary = themeSettings?.secondaryColor || '#0EA5E9';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Extract unique categories dynamically from listings for instant client-side filtering
  const availableCategories = useMemo(() => {
    const names = new Set<string>();
    marketplaceListings.forEach((item) => {
      const catName =
        item?.category?.name ||
        item?.categoryName ||
        (typeof item?.category === 'string' ? item.category : null);
      if (catName && String(catName).trim()) {
        names.add(String(catName).trim());
      }
    });
    return Array.from(names).slice(0, 7);
  }, [marketplaceListings]);

  const filteredListings = useMemo(() => {
    return marketplaceListings.filter((item) => {
      const catName =
        item?.category?.name ||
        item?.categoryName ||
        (typeof item?.category === 'string' ? item.category : '');
      const matchesCategory =
        selectedCategory === 'ALL' ||
        String(catName).toLowerCase() === selectedCategory.toLowerCase();

      if (!matchesCategory) return false;
      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase().trim();
      const title = String(item?.name || item?.title || '').toLowerCase();
      const sku = String(item?.sku || item?.id || '').toLowerCase();
      return title.includes(q) || sku.includes(q) || String(catName).toLowerCase().includes(q);
    });
  }, [marketplaceListings, selectedCategory, searchQuery]);

  const cartItemCount = useMemo(() => {
    if (!Array.isArray(cart)) return 0;
    return cart.reduce((acc, item) => acc + (Number(item?.quantity) || 1), 0);
  }, [cart]);

  return (
    <section
      aria-label="Heavy Duty Hardware Inventory"
      className="relative w-full py-14 sm:py-20 lg:py-24 bg-white dark:bg-[#09090b] border-t border-zinc-100 dark:border-zinc-900 overflow-hidden transition-colors duration-300"
    >
      {/* Precision Blueprint Grid Underlay */}
      <div
        className="absolute inset-0 opacity-[0.03] dark:opacity-[0.055] pointer-events-none text-zinc-900 dark:text-white"
        style={{
          backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
          backgroundSize: '36px 36px',
        }}
      />

      {/* Ambient Brand Spotlight */}
      <div
        className="absolute -top-24 right-1/4 w-[320px] sm:w-[480px] h-[320px] sm:h-[480px] rounded-full blur-[130px] opacity-12 dark:opacity-18 pointer-events-none"
        style={{ backgroundColor: primary }}
      />

      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        {/* =====================================================================
            COMMAND HEADER
        ====================================================================== */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 sm:gap-8 mb-8 sm:mb-10 lg:mb-12">
          <div
            className="pl-4 sm:pl-6 border-l-4 max-w-3xl"
            style={{ borderColor: primary }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-2xs mb-3 sm:mb-4">
              <Squares2X2Icon
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0"
                style={{ color: primary }}
              />
              <EditableElement
                targetId="home.all-products.badge"
                componentKey="AllProducts"
                elementKey="badge"
                label="AllProducts Badge"
                inline
              >
                <span className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.24em] text-zinc-700 dark:text-zinc-300">
                  System Catalog // v2.0
                </span>
              </EditableElement>
              <span
                className="font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: `${primary}20`,
                  color: primary,
                }}
              >
                {marketplaceListings.length} SKUS
              </span>
            </div>

            <EditableElement
              targetId="home.all-products.title"
              componentKey="AllProducts"
              elementKey="title"
              label="AllProducts Title"
            >
              <h2 className="text-[clamp(2rem,5vw,4.5rem)] font-black text-zinc-900 dark:text-white leading-[0.95] tracking-tight uppercase">
                Heavy Duty{' '}
                <span className="block sm:inline text-zinc-400 dark:text-zinc-500">
                  Inventory
                </span>
              </h2>
            </EditableElement>
          </div>

          {/* Right Action Cluster: Cart Quick Indicator + Full Manifest Link */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {cartItemCount > 0 && (
              <Link
                href="/hardwareecommerce/cart"
                className="inline-flex items-center gap-2 px-4 py-3 sm:py-3.5 rounded-xl sm:rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-extrabold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 hover:border-zinc-400 transition-all"
              >
                <ShoppingBagIcon
                  className="w-4 h-4 flex-shrink-0"
                  style={{ color: secondary }}
                />
                <span>Requisition ({cartItemCount})</span>
              </Link>
            )}

            <Link
              href="/hardwareecommerce/products"
              className="group inline-flex items-center justify-center gap-2.5 px-5 py-3 sm:px-7 sm:py-3.5 rounded-xl sm:rounded-2xl font-extrabold text-xs uppercase tracking-[0.14em] text-white shadow-md hover:shadow-xl transition-all active:scale-95"
              style={{ backgroundColor: primary }}
            >
              <Squares2X2Icon className="w-4 h-4 flex-shrink-0" />
              <span>Access Full Manifest</span>
              <ArrowUpRightIcon className="w-4 h-4 flex-shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>
        </div>

        {/* =====================================================================
            INTERACTIVE FILTER & SEARCH BAR
        ====================================================================== */}
        {marketplaceListings.length > 0 && (
          <div className="mb-6 sm:mb-8 p-3 sm:p-4 rounded-2xl bg-zinc-50/90 dark:bg-zinc-900/75 border border-zinc-200/90 dark:border-zinc-800/90 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
            {/* Category Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                style={
                  selectedCategory === 'ALL'
                    ? {
                      backgroundColor: primary,
                      borderColor: primary,
                      color: '#ffffff',
                    }
                    : undefined
                }
                className={`flex-shrink-0 px-3.5 py-2 rounded-xl border text-[11px] font-extrabold uppercase tracking-wider transition-all ${selectedCategory === 'ALL'
                    ? 'shadow-xs'
                    : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
                  }`}
              >
                All Stock ({marketplaceListings.length})
              </button>

              {availableCategories.map((cat) => {
                const isSelected = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    style={
                      isSelected
                        ? {
                          backgroundColor: primary,
                          borderColor: primary,
                          color: '#ffffff',
                        }
                        : undefined
                    }
                    className={`flex-shrink-0 px-3.5 py-2 rounded-xl border text-[11px] font-extrabold uppercase tracking-wider transition-all ${isSelected
                        ? 'shadow-xs'
                        : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
                      }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Instant Search Input */}
            <div className="relative w-full lg:w-80 flex-shrink-0">
              <MagnifyingGlassIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by tool, spec, or SKU..."
                aria-label="Filter inventory"
                className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs sm:text-sm font-medium text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 transition-all"
                style={{ '--tw-ring-color': primary } as React.CSSProperties}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
                >
                  <XMarkIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* =====================================================================
            RESPONSIVE PRODUCT MATRIX
        ====================================================================== */}
        {filteredListings.length > 0 ? (
          <motion.div
            key={`${selectedCategory}-${searchQuery}`}
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 'some' }}
            className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 sm:gap-5 lg:gap-6 items-stretch"
          >
            {filteredListings.map((product, idx) => (
              <motion.div
                key={product.id || idx}
                variants={itemVariants}
                className="h-full rounded-2xl sm:rounded-3xl overflow-hidden border border-zinc-200/90 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/90 shadow-xs hover:shadow-xl dark:hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)] transition-all duration-300 hover:-translate-y-1"
              >
                <ProductCard product={product} />
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <div className="rounded-2xl sm:rounded-3xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 p-10 sm:p-16 text-center">
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-zinc-400 mb-2">
              No Matching SKUs
            </p>
            <h3 className="text-lg sm:text-xl font-black text-zinc-900 dark:text-white uppercase mb-4">
              No inventory matches &ldquo;{searchQuery || selectedCategory}&rdquo;
            </h3>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('ALL');
              }}
              className="px-5 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider text-white shadow-sm"
              style={{ backgroundColor: primary }}
            >
              Reset Filters
            </button>
          </div>
        )}

        {/* =====================================================================
            BOTTOM TELEMETRY & STATUS FOOTER
        ====================================================================== */}
        <div className="mt-12 sm:mt-16 pt-6 sm:pt-8 border-t border-zinc-200/80 dark:border-zinc-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-5 sm:gap-8">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                Showing SKUs
              </p>
              <p className="font-mono text-lg sm:text-xl font-black text-zinc-900 dark:text-white">
                {filteredListings.length}{' '}
                <span className="text-xs font-semibold text-zinc-400">
                  / {marketplaceListings.length}
                </span>
              </p>
            </div>

            <div className="w-px h-8 bg-zinc-200 dark:bg-zinc-800" />

            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                Dispatch Hub
              </p>
              <p className="font-mono text-lg sm:text-xl font-black text-zinc-900 dark:text-white">
                KE // NAIROBI
              </p>
            </div>

            <div className="hidden md:block w-px h-8 bg-zinc-200 dark:bg-zinc-800" />

            <div className="hidden md:flex items-center gap-2 text-xs font-bold text-zinc-600 dark:text-zinc-300">
              <CheckCircleIcon
                className="w-4 h-4 flex-shrink-0"
                style={{ color: primary }}
              />
              <span>Verified Stock &amp; Bulk Ready</span>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-500">
            <AdjustmentsHorizontalIcon
              className="w-4 h-4"
              style={{ color: primary }}
            />
            <span>Live Inventory Feed</span>
          </div>
        </div>
      </div>
    </section>
  );
}