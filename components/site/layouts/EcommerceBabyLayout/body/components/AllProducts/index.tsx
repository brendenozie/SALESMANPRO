'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRightIcon,
  Squares2X2Icon,
  SparklesIcon,
  FunnelIcon,
} from '@heroicons/react/24/outline';

import { EditableElement } from '@/components/site/EditableElement';
import { useStateContext } from '@/contexts/ContextProvider';
import ProductCard from '../ProductCard';

interface AllProductsProps {
  id: string;
  marketplaceListings: any[];
  themeSettings: Record<string, any> | null;
}

export default function AllProducts({
  id,
  marketplaceListings = [],
  themeSettings,
}: AllProductsProps) {
  const { cart } = useStateContext();
  const primary = themeSettings?.primaryColor || '#FF8FA3';
  const secondary = themeSettings?.secondaryColor || '#70D6FF';

  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  // Dynamically derive available categories from listings
  const categories = useMemo(() => {
    const unique = new Set<string>();
    marketplaceListings.forEach((item) => {
      const catName =
        typeof item?.category === 'string'
          ? item.category
          : item?.category?.name || item?.categoryName;
      if (catName && typeof catName === 'string') {
        unique.add(catName.trim());
      }
    });
    return ['All', ...Array.from(unique).slice(0, 7)];
  }, [marketplaceListings]);

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'All') return marketplaceListings;
    return marketplaceListings.filter((item) => {
      const catName =
        typeof item?.category === 'string'
          ? item.category
          : item?.category?.name || item?.categoryName;
      return catName?.trim().toLowerCase() === selectedCategory.toLowerCase();
    });
  }, [marketplaceListings, selectedCategory]);

  if (!marketplaceListings || marketplaceListings.length === 0) return null;

  return (
    <section
      aria-label="Explore All Products"
      className="relative py-16 sm:py-20 lg:py-28 bg-white dark:bg-zinc-950 transition-colors duration-500 overflow-hidden"
    >
      {/* Ambient Dual-Tone Atmospheric Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-24 right-[12%] w-[320px] sm:w-[480px] lg:w-[620px] h-[320px] sm:h-[480px] lg:h-[620px] blur-[120px] sm:blur-[150px] opacity-25 dark:opacity-15 rounded-full"
          style={{ backgroundColor: `${primary}45` }}
        />
        <div
          className="absolute -bottom-24 left-[10%] w-[300px] sm:w-[460px] lg:w-[600px] h-[300px] sm:h-[460px] lg:h-[600px] blur-[120px] sm:blur-[150px] opacity-25 dark:opacity-15 rounded-full"
          style={{ backgroundColor: `${secondary}40` }}
        />
      </div>

      <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12 relative z-10">
        {/* Boutique Editorial Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 lg:gap-10 mb-8 sm:mb-12">
          <div className="space-y-3 sm:space-y-4 max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-zinc-50/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200/70 dark:border-zinc-800 shadow-2xs"
            >
              <SparklesIcon className="w-3.5 h-3.5" style={{ color: primary }} />
              <EditableElement
                targetId="home.all-products.badge"
                componentKey="AllProducts"
                elementKey="badge"
                label="AllProducts Badge"
                inline
              >
                <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.24em] text-zinc-600 dark:text-zinc-300">
                  Our Collection
                </span>
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="home.all-products.title"
              componentKey="AllProducts"
              elementKey="title"
              label="AllProducts Title"
            >
              <h2 className="text-[clamp(2.25rem,4.5vw,4.25rem)] font-black text-zinc-900 dark:text-white leading-[0.96] tracking-tight">
                Explore{' '}
                <span
                  className="bg-clip-text text-transparent"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${primary}, ${secondary})`,
                  }}
                >
                  Everything
                </span>
              </h2>
            </EditableElement>

            <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 font-medium max-w-lg leading-relaxed">
              Browse our complete nursery vault—thoughtfully crafted essentials, toys, and everyday favorites.
            </p>
          </div>

          {/* Primary Catalog CTA */}
          <div className="flex items-center gap-3 self-start md:self-auto">
            <Link href="/babyecommerce/products">
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                className="group inline-flex items-center gap-3 px-5 sm:px-7 py-3.5 sm:py-4 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 font-bold text-xs sm:text-sm tracking-wide shadow-lg shadow-zinc-900/10 dark:shadow-none transition-all duration-300 hover:shadow-xl cursor-pointer"
              >
                <Squares2X2Icon className="w-4 h-4 sm:w-5 sm:h-5 opacity-80" />
                <span>View Full Catalog</span>
                <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
              </motion.button>
            </Link>
          </div>
        </div>

        {/* Interactive Category Filter Bar (Shown when multiple categories exist) */}
        {categories.length > 1 && (
          <div className="mb-8 sm:mb-10 flex items-center gap-2.5 overflow-x-auto scrollbar-hide pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
            <div className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mr-1 shrink-0">
              <FunnelIcon className="w-3.5 h-3.5" />
              <span>Filter:</span>
            </div>

            {categories.map((category) => {
              const isActive = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`relative px-4 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs font-extrabold tracking-wide whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-white'
                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="allProductsFilterPill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-full shadow-md"
                      style={{
                        background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                      }}
                    />
                  )}
                  <span className="relative z-10">{category}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Responsive Product Grid: 2 Columns on Mobile -> 3 on Tablet -> 4/5 on Wide Desktop */}
        <motion.div
          layout
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3.5 sm:gap-6 lg:gap-8 items-stretch"
        >
          <AnimatePresence mode="popLayout">
            {filteredProducts.map((product, idx) => (
              <motion.div
                layout
                key={product.id || idx}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{
                  duration: 0.35,
                  delay: Math.min(idx * 0.04, 0.25),
                  ease: 'easeOut',
                }}
                className="flex"
              >
                <div className="w-full h-full transition-transform duration-300 hover:-translate-y-1.5">
                  <ProductCard product={product} />
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>

        {/* Refined Bottom Discovery Bar */}
        <div className="mt-14 sm:mt-20 pt-8 border-t border-zinc-200/70 dark:border-zinc-800/80 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs sm:text-sm font-semibold text-zinc-500 dark:text-zinc-400">
            Showing{' '}
            <span className="font-black text-zinc-900 dark:text-white tabular-nums">
              {filteredProducts.length}
            </span>{' '}
            of{' '}
            <span className="font-black text-zinc-900 dark:text-white tabular-nums">
              {marketplaceListings.length}
            </span>{' '}
            curated items from our nursery vault
          </p>

          <Link
            href="/babyecommerce/products"
            className="group inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest transition-opacity hover:opacity-80"
            style={{ color: primary }}
          >
            <span>Explore Complete Storefront</span>
            <ArrowRightIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </section>
  );
}