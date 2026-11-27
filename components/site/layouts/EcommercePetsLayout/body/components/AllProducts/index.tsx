'use client';

import React, { useMemo, useState } from 'react';
import { EditableElement } from '@/components/site/EditableElement';
import {
  ArrowRightIcon,
  Squares2X2Icon,
  FunnelIcon,
  ChevronDownIcon,
} from '@heroicons/react/24/outline';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import ProductCard from '../ProductCard';

interface AllProductsProps {
  id: string;
  marketplaceListings: any[];
  themeSettings: Record<string, any> | null;
}

type SortOption = 'featured' | 'price-asc' | 'price-desc';

const INITIAL_VISIBLE_COUNT = 8;

export default function AllProducts({
  id,
  marketplaceListings = [],
  themeSettings,
}: AllProductsProps) {
  const primary = themeSettings?.primaryColor || '#FFB344';

  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [showAll, setShowAll] = useState<boolean>(false);

  const listings = Array.isArray(marketplaceListings) ? marketplaceListings : [];

  // Derive available quick-filter tabs from product categories/offers
  const filterTabs = useMemo(() => {
    const tabs: { key: string; label: string }[] = [{ key: 'all', label: 'All Gear' }];

    const hasOffers = listings.some(
      (p) => p.isOnOffer || (p.sellingPrice && p.finalPrice && p.sellingPrice > p.finalPrice)
    );
    if (hasOffers) {
      tabs.push({ key: 'offers', label: 'Special Offers' });
    }

    const categoryMap = new Map<string, string>();
    listings.forEach((item) => {
      const catName =
        item.categoryName ||
        item.category?.name ||
        (typeof item.category === 'string' ? item.category : null);
      if (catName && !categoryMap.has(catName.toLowerCase())) {
        categoryMap.set(catName.toLowerCase(), catName);
      }
    });

    Array.from(categoryMap.entries())
      .slice(0, 5)
      .forEach(([key, label]) => {
        tabs.push({ key: `cat:${key}`, label });
      });

    return tabs;
  }, [listings]);

  // Filter and sort listings
  const filteredListings = useMemo(() => {
    let result = [...listings];

    if (selectedFilter === 'offers') {
      result = result.filter(
        (p) => p.isOnOffer || (p.sellingPrice && p.finalPrice && p.sellingPrice > p.finalPrice)
      );
    } else if (selectedFilter.startsWith('cat:')) {
      const targetCat = selectedFilter.replace('cat:', '');
      result = result.filter((p) => {
        const catName =
          p.categoryName ||
          p.category?.name ||
          (typeof p.category === 'string' ? p.category : '');
        return catName.toLowerCase() === targetCat;
      });
    }

    if (sortBy === 'price-asc') {
      result.sort(
        (a, b) =>
          (a.finalPrice ?? a.sellingPrice ?? 0) -
          (b.finalPrice ?? b.sellingPrice ?? 0)
      );
    } else if (sortBy === 'price-desc') {
      result.sort(
        (a, b) =>
          (b.finalPrice ?? b.sellingPrice ?? 0) -
          (a.finalPrice ?? a.sellingPrice ?? 0)
      );
    }

    return result;
  }, [listings, selectedFilter, sortBy]);

  if (listings.length === 0) return null;

  const visibleListings = showAll
    ? filteredListings
    : filteredListings.slice(0, INITIAL_VISIBLE_COUNT);
  const hasMoreToExpand = filteredListings.length > INITIAL_VISIBLE_COUNT;

  return (
    <section
      aria-label="All Pet Products"
      className="relative py-16 sm:py-24 lg:py-28 bg-[#FDFCFB] dark:bg-stone-950 transition-colors duration-500 overflow-hidden"
    >
      {/* Subtle Ambient Accent */}
      <div
        aria-hidden="true"
        className="absolute -bottom-28 right-0 w-[440px] h-[440px] rounded-full blur-[140px] opacity-15 pointer-events-none"
        style={{ backgroundColor: primary }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8 sm:mb-10">
          <div>
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 shadow-2xs mb-3"
            >
              <Squares2X2Icon className="w-4 h-4 shrink-0" style={{ color: primary }} />
              <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.2em] text-stone-500 dark:text-stone-400">
                Complete Collection • {listings.length} Items
              </span>
            </motion.div>

            <EditableElement
              targetId="home.all-products.title"
              componentKey="AllProducts"
              elementKey="title"
              label="AllProducts Title"
            >
              <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black text-stone-900 dark:text-white tracking-tight leading-[1.04]">
                All{' '}
                <span className="font-serif italic font-bold text-stone-500 dark:text-stone-400">
                  Products
                </span>
              </h2>
            </EditableElement>
          </div>

          <Link
            href={id ? `/petsecommerce/products?companyId=${id}` : '/petsecommerce/products'}
            className="group inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 font-extrabold text-xs uppercase tracking-widest shadow-sm hover:opacity-90 active:scale-[0.98] transition-all self-start md:self-auto"
          >
            <span>Explore Full Catalog</span>
            <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Interactive Filter & Sort Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-8 border-b border-stone-200/70 dark:border-stone-800">
          {/* Category / Offer Filter Pills */}
          <div
            role="tablist"
            aria-label="Filter products"
            className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-1 sm:pb-0"
          >
            {filterTabs.map((tab) => {
              const isActive = selectedFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setSelectedFilter(tab.key);
                    setShowAll(false);
                  }}
                  style={isActive ? { backgroundColor: primary } : undefined}
                  className={`px-4 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-stone-950 shadow-xs'
                      : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200/80 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Sort Dropdown */}
          <div className="relative self-start sm:self-auto shrink-0">
            <label htmlFor="all-products-sort" className="sr-only">
              Sort products
            </label>
            <div className="relative flex items-center">
              <FunnelIcon className="w-3.5 h-3.5 text-stone-400 absolute left-3.5 pointer-events-none" />
              <select
                id="all-products-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="appearance-none bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 text-stone-700 dark:text-stone-200 text-xs font-bold rounded-xl pl-9 pr-9 py-2.5 focus:outline-none focus:ring-2 focus:ring-stone-900 dark:focus:ring-white cursor-pointer"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
              <ChevronDownIcon className="w-3.5 h-3.5 text-stone-400 absolute right-3 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Responsive Product Grid (1 col mobile -> 2 col sm -> 3 col md -> 4 col lg) */}
        <motion.div
          layout
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6 lg:gap-7"
        >
          <AnimatePresence mode="popLayout">
            {visibleListings.map((product, idx) => (
              <motion.div
                key={product.id || idx}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.3, delay: Math.min(idx * 0.03, 0.24) }}
              >
                <ProductCard product={product} />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>

        {/* Bottom Expand / Catalog Controls */}
        {hasMoreToExpand && (
          <div className="mt-10 sm:mt-14 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 text-stone-900 dark:text-white font-extrabold text-xs uppercase tracking-widest shadow-2xs hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
            >
              {showAll
                ? 'Show Fewer Products'
                : `Show All ${filteredListings.length} Products`}
            </button>

            <Link
              href={id ? `/petsecommerce/products?companyId=${id}` : '/petsecommerce/products'}
              style={{ backgroundColor: primary }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl text-stone-950 font-black text-xs uppercase tracking-widest shadow-sm hover:brightness-105 transition-all"
            >
              <span>Open Store Catalog</span>
              <ArrowRightIcon className="w-4 h-4" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}