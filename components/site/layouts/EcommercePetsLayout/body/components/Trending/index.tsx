'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { EditableElement } from '@/components/site/EditableElement';
import useSWR from 'swr';
import Link from 'next/link';
import { motion } from 'framer-motion';
import ProductCard from '../ProductCard';
import { SkeletonGrid } from '../SkeletonGrid/SkeletonGrid';
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FireIcon,
} from '@heroicons/react/24/outline';
import { createCachedFetcher } from '@/lib/swrCachedFetcher';
import { useStoreContext } from '@/contexts/StoreContext';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

export default function TrendingProducts({ id }: { id: string }) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#FFB344';
  const secondaryColor = storeFormData?.themeSettings?.secondaryColor || '#9575CD';

  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [fallbackData, setFallbackData] = useState<any>(undefined);

  const url = id
    ? `${apiBaseUrl}/site/productsByFlag?companyId=${id}&flag=trending&limit=8`
    : null;
  const cacheKey = `products-${id}-trending`;
  const fallbackKey = `swr-cache:${cacheKey}:${url}`;

  // Hydrate cached data safely after mount
  useEffect(() => {
    if (!url) return;
    try {
      const cached = localStorage.getItem(fallbackKey);
      if (cached) {
        setFallbackData(JSON.parse(cached));
      }
    } catch {
      // Ignore storage errors
    }
  }, [fallbackKey, url]);

  const fetcher = createCachedFetcher(cacheKey);

  const { data, error, isLoading } = useSWR(url, fetcher, {
    fallbackData,
    revalidateOnFocus: true,
    dedupingInterval: 30000,
    refreshInterval: 120000,
  });

  const products: any[] = Array.isArray(data?.data) ? data.data : [];

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || products.length === 0) return;
    const cardWidth = el.scrollWidth / products.length;
    if (cardWidth > 0) {
      const idx = Math.round(el.scrollLeft / cardWidth);
      setActiveSlide(Math.min(Math.max(idx, 0), products.length - 1));
    }
  }, [products.length]);

  const scrollByStep = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(el.clientWidth * 0.85, 280);
    el.scrollTo({
      left: direction === 'left' ? el.scrollLeft - step : el.scrollLeft + step,
      behavior: 'smooth',
    });
  };

  const scrollToIndex = (index: number) => {
    const el = scrollRef.current;
    if (!el || products.length === 0) return;
    const target = (el.scrollWidth / products.length) * index;
    el.scrollTo({ left: target, behavior: 'smooth' });
    setActiveSlide(index);
  };

  if (isLoading && products.length === 0) {
    return (
      <section className="py-16 sm:py-24 bg-stone-100/75 dark:bg-stone-900/60 transition-colors duration-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
          <SkeletonGrid count={4} />
        </div>
      </section>
    );
  }

  if (error || products.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Trending Pet Products"
      className="relative py-16 sm:py-24 lg:py-28 bg-stone-100/75 dark:bg-stone-900/60 border-y border-stone-200/60 dark:border-stone-800/80 transition-colors duration-500 overflow-hidden"
    >
      {/* Ambient Dual-Tone Glows */}
      <div
        aria-hidden="true"
        className="absolute -bottom-24 -left-24 w-[420px] h-[420px] rounded-full blur-[130px] opacity-15 pointer-events-none"
        style={{ backgroundColor: secondaryColor }}
      />
      <div
        aria-hidden="true"
        className="absolute -top-24 -right-24 w-[380px] h-[380px] rounded-full blur-[130px] opacity-15 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 sm:mb-12">
          <div>
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 shadow-2xs mb-3"
            >
              <FireIcon className="w-4 h-4 shrink-0" style={{ color: secondaryColor }} />
              <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.2em] text-stone-600 dark:text-stone-300">
                Most Loved by Pet Parents
              </span>
            </motion.div>

            <EditableElement
              targetId="home.trending.title"
              componentKey="Trending"
              elementKey="title"
              label="Trending Section Title"
              defaultValue="Trending Products"
            >
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-stone-900 dark:text-white tracking-tight leading-tight">
                Trending{' '}
                <span
                  className="font-serif italic font-bold"
                  style={{ color: secondaryColor }}
                >
                  Favorites
                </span>
              </h2>
            </EditableElement>
          </div>

          <Link
            href={`/petsecommerce/products?companyId=${id}&flag=trending`}
            className="group inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-stone-900 dark:bg-white text-white dark:text-stone-950 text-xs font-extrabold uppercase tracking-wider hover:opacity-90 transition-all shadow-sm self-start sm:self-auto"
          >
            <EditableElement
              targetId="home.trending.ctaText"
              componentKey="Trending"
              elementKey="ctaText"
              label="Trending CTA"
              defaultValue="See All"
              inline
            >
              <span>See All</span>
            </EditableElement>
            <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Mobile & Tablet (< lg): Smooth Snap Carousel */}
        <div className="lg:hidden">
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="flex overflow-x-auto scrollbar-hide gap-4 sm:gap-5 pb-4 -mx-4 px-4 snap-x snap-mandatory"
          >
            {products.map((product: any, idx: number) => (
              <div
                key={product.id || idx}
                className="relative flex-none w-[82vw] sm:w-[46%] md:w-[36%] snap-start"
              >
                {idx < 3 && (
                  <span
                    style={{ backgroundColor: secondaryColor }}
                    className="absolute -top-2.5 left-4 z-20 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider text-white shadow-sm pointer-events-none"
                  >
                    #{idx + 1} Trending
                  </span>
                )}
                <ProductCard product={product} />
              </div>
            ))}
          </div>

          {/* Mobile Carousel Controls */}
          <div className="mt-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollByStep('left')}
                aria-label="Previous trending products"
                className="w-10 h-10 rounded-xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 flex items-center justify-center text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
              >
                <ChevronLeftIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollByStep('right')}
                aria-label="Next trending products"
                style={{ backgroundColor: secondaryColor }}
                className="w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-xs hover:brightness-105 transition-all cursor-pointer"
              >
                <ChevronRightIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {products.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Go to trending product ${idx + 1}`}
                  onClick={() => scrollToIndex(idx)}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    activeSlide === idx
                      ? 'w-7'
                      : 'w-2 bg-stone-300 dark:bg-stone-700'
                  }`}
                  style={{
                    backgroundColor:
                      activeSlide === idx ? secondaryColor : undefined,
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Desktop (lg+): Balanced 4-Column Grid */}
        <div className="hidden lg:grid lg:grid-cols-4 gap-6 xl:gap-7">
          {products.map((product: any, idx: number) => (
            <motion.div
              key={product.id || idx}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.4, delay: Math.min(idx * 0.05, 0.35) }}
              className="relative"
            >
              {idx < 3 && (
                <span
                  style={{ backgroundColor: secondaryColor }}
                  className="absolute -top-2.5 left-5 z-20 px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider text-white shadow-sm pointer-events-none"
                >
                  #{idx + 1} Trending
                </span>
              )}
              <ProductCard product={product} />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}