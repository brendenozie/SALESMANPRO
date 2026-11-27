'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { EditableElement } from '@/components/site/EditableElement';
import useSWR from 'swr';
import Link from 'next/link';
import { motion, useScroll, useSpring } from 'framer-motion';
import ProductCard from '../ProductCard';
import { SkeletonGrid } from '../SkeletonGrid/SkeletonGrid';
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FireIcon,
} from '@heroicons/react/24/solid';
import { createCachedFetcher } from '@/lib/swrCachedFetcher';
import { useStoreContext } from '@/contexts/StoreContext';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

export default function DailyBestSells({ id }: { id: string }) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F43F5E';

  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const { scrollXProgress } = useScroll({ container: scrollRef });
  const scaleX = useSpring(scrollXProgress, { stiffness: 180, damping: 28 });

  const url = id
    ? `${apiBaseUrl}/site/productsByFlag?companyId=${id}&flag=isOnOffer&limit=8`
    : null;
  const cacheKey = `products-${id}-isOnOffer`;
  const fetcher = createCachedFetcher(cacheKey);

  const { data, error, isLoading } = useSWR(url, fetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 30000,
  });

  const products: any[] = Array.isArray(data?.data) ? data.data : [];

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState, products.length]);

  const scroll = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(el.clientWidth * 0.78, 280);
    el.scrollTo({
      left: direction === 'left' ? el.scrollLeft - step : el.scrollLeft + step,
      behavior: 'smooth',
    });
  };

  if (isLoading && products.length === 0) {
    return (
      <section className="py-16 sm:py-24 bg-white dark:bg-stone-950 transition-colors duration-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
          <SkeletonGrid count={4} />
        </div>
      </section>
    );
  }

  if (error || products.length === 0) return null;

  return (
    <section
      aria-label="Daily Best Sellers"
      className="relative py-16 sm:py-24 lg:py-28 bg-white dark:bg-stone-950 transition-colors duration-500 overflow-hidden"
    >
      {/* Ambient Spotlight Glow */}
      <div
        aria-hidden="true"
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[260px] rounded-full blur-[140px] opacity-15 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 relative z-10">
        {/* Editorial Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 sm:mb-14 gap-6">
          <div className="space-y-3 sm:space-y-4">
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-800/40"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
              </span>
              <FireIcon className="w-4 h-4 text-rose-500 shrink-0" />
              <EditableElement
                targetId="home.popular-products.badge"
                componentKey="PopularProducts"
                elementKey="badge"
                label="PopularProducts Badge"
                inline
              >
                <span className="text-[10px] sm:text-xs font-black uppercase tracking-[0.2em] text-rose-600 dark:text-rose-300">
                  Trending Now
                </span>
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="home.popular-products.title"
              componentKey="PopularProducts"
              elementKey="title"
              label="PopularProducts Title"
            >
              <h2 className="text-4xl sm:text-5xl lg:text-6xl font-black text-stone-900 dark:text-white tracking-tight leading-[1.02]">
                Daily Best{' '}
                <span className="block sm:inline font-serif italic font-bold text-stone-400 dark:text-stone-500">
                  Sellers.
                </span>
              </h2>
            </EditableElement>
          </div>

          {/* Navigation Arrows + Explore All CTA */}
          <div className="flex items-center gap-3 self-start md:self-end">
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => scroll('left')}
                disabled={!canScrollLeft}
                aria-label="Scroll best sellers left"
                className="w-12 h-12 rounded-2xl bg-stone-50 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 flex items-center justify-center text-stone-800 dark:text-stone-200 hover:bg-stone-900 hover:text-white dark:hover:bg-white dark:hover:text-stone-900 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer"
              >
                <ChevronLeftIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => scroll('right')}
                disabled={!canScrollRight}
                aria-label="Scroll best sellers right"
                className="w-12 h-12 rounded-2xl bg-stone-50 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 flex items-center justify-center text-stone-800 dark:text-stone-200 hover:bg-stone-900 hover:text-white dark:hover:bg-white dark:hover:text-stone-900 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer"
              >
                <ChevronRightIcon className="w-5 h-5" />
              </button>
            </div>

            <Link
              href="/petsecommerce/products?flag=isOnOffer"
              className="group inline-flex items-center gap-2.5 px-6 sm:px-7 py-3.5 rounded-2xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 font-extrabold text-xs uppercase tracking-widest shadow-md hover:opacity-90 active:scale-[0.98] transition-all"
            >
              <span>Explore All</span>
              <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </div>
        </div>

        {/* Responsive Snap Track (1.15 cards on mobile, 2 on tablet, 4 on desktop) */}
        <div
          ref={scrollRef}
          onScroll={updateScrollState}
          className="flex overflow-x-auto scrollbar-hide gap-4 sm:gap-6 pb-6 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x snap-mandatory items-stretch"
        >
          {products.map((product: any, idx: number) => (
            <motion.div
              key={product.id || idx}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{ duration: 0.4, delay: Math.min(idx * 0.05, 0.3) }}
              className="flex-none w-[82vw] sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)] snap-start"
            >
              <ProductCard product={product} />
            </motion.div>
          ))}
        </div>

        {/* Interactive Scroll Progress Bar + Mobile Arrows */}
        <div className="mt-2 flex items-center justify-between gap-4">
          <div className="h-1.5 w-36 sm:w-52 bg-stone-100 dark:bg-stone-800 rounded-full overflow-hidden">
            <motion.div
              style={{
                scaleX,
                transformOrigin: '0% 50%',
                backgroundColor: primaryColor,
              }}
              className="h-full w-full rounded-full"
            />
          </div>

          <div className="flex sm:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => scroll('left')}
              disabled={!canScrollLeft}
              aria-label="Scroll left"
              className="w-9 h-9 rounded-xl bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex items-center justify-center text-stone-700 dark:text-stone-200 disabled:opacity-35"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              disabled={!canScrollRight}
              aria-label="Scroll right"
              className="w-9 h-9 rounded-xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 flex items-center justify-center disabled:opacity-35"
            >
              <ChevronRightIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}