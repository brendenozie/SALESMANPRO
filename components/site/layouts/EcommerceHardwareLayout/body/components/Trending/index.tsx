'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import useSWR from 'swr';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { EditableElement } from '@/components/site/EditableElement';
import ProductCard from '../ProductShowcaseGrid/ProductCard';
import { SkeletonGrid } from '../SkeletonGrid/SkeletonGrid';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FireIcon,
  ArrowUpRightIcon,
  CpuChipIcon,
  ArrowTrendingUpIcon,
} from '@heroicons/react/24/solid';
import { createCachedFetcher } from '@/lib/swrCachedFetcher';
import { useStoreContext } from '@/contexts/StoreContext';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

export default function HardwareTrendingProducts({ id }: { id: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { storeFormData } = useStoreContext();

  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [scrollProgress, setScrollProgress] = useState(0);

  const url = `${apiBaseUrl}/site/productsByFlag?companyId=${id}&flag=isOnOffer&limit=8`;
  const cacheKey = `products-${id}-trending`;
  const fetcher = createCachedFetcher(cacheKey);

  const { data, error, isLoading } = useSWR(url, fetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 30000,
  });

  const products = data?.data || [];

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = scrollWidth - clientWidth;

    setCanScrollLeft(scrollLeft > 8);
    setCanScrollRight(maxScroll > 8 && scrollLeft < maxScroll - 8);
    setScrollProgress(
      maxScroll > 0 ? Math.min(1, Math.max(0, scrollLeft / maxScroll)) : 0
    );
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState, products.length]);

  const scroll = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    const step = Math.max(290, clientWidth * 0.72);
    const target = direction === 'left' ? scrollLeft - step : scrollLeft + step;
    scrollRef.current.scrollTo({ left: target, behavior: 'smooth' });
  };

  if (isLoading) {
    return (
      <section className="w-full py-14 sm:py-20 bg-white dark:bg-[#09090b]">
        <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8">
          <SkeletonGrid count={4} />
        </div>
      </section>
    );
  }

  if (error || !products.length) return null;

  return (
    <section
      aria-label="Trending Hardware Products"
      className="relative w-full py-14 sm:py-20 lg:py-24 bg-white dark:bg-[#09090b] border-t border-zinc-100 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
    >
      {/* Structural Precision Dot Matrix */}
      <div
        className="absolute inset-0 opacity-[0.18] dark:opacity-[0.07] pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(${primaryColor} 0.75px, transparent 0.75px)`,
          backgroundSize: '28px 28px',
        }}
      />

      {/* Subtle Ambient Spotlight */}
      <div
        className="absolute -bottom-24 left-1/4 w-[320px] sm:w-[460px] h-[320px] sm:h-[460px] rounded-full blur-[120px] opacity-12 dark:opacity-18 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        {/* =====================================================================
            SECTION HEADER
        ====================================================================== */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 sm:gap-8 mb-8 sm:mb-12 lg:mb-14">
          <div className="max-w-3xl">
            {/* Market Demand Eyebrow Pill */}
            <motion.div
              initial={{ opacity: 0, x: -12 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 'some' }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-2xs mb-3 sm:mb-4"
            >
              <FireIcon
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0"
                style={{ color: primaryColor }}
              />
              <span className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.24em] text-zinc-700 dark:text-zinc-300">
                Market Demand High
              </span>
              <span
                className="inline-flex items-center gap-1 font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: `${primaryColor}20`,
                  color: primaryColor,
                }}
              >
                <ArrowTrendingUpIcon className="w-3 h-3" />
                TOP {products.length}
              </span>
            </motion.div>

            {/* Fluid Proportional Title */}
            <EditableElement
              targetId="home.trending.title"
              componentKey="Trending"
              elementKey="title"
              label="Trending Section Title"
              defaultValue="Trending Products"
            >
              <h2 className="text-[clamp(2rem,5vw,4.5rem)] font-black text-zinc-900 dark:text-white leading-[0.95] tracking-tight uppercase">
                Trending
                <span className="block text-zinc-400 dark:text-zinc-500">
                  Hardware
                </span>
              </h2>
            </EditableElement>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4">
            <Link
              href="/hardwareecommerce/products"
              className="group inline-flex items-center justify-center gap-2.5 px-5 py-3 sm:px-6 sm:py-3.5 rounded-xl sm:rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 font-extrabold uppercase tracking-[0.14em] text-xs shadow-md hover:shadow-lg transition-all active:scale-95"
            >
              <span>View Full Catalog</span>
              <ArrowUpRightIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>

            <div className="flex items-center gap-2">
              <NavBtn
                icon={<ChevronLeftIcon className="w-5 h-5" />}
                onClick={() => scroll('left')}
                disabled={!canScrollLeft}
                ariaLabel="Scroll trending products left"
              />
              <NavBtn
                icon={<ChevronRightIcon className="w-5 h-5" />}
                onClick={() => scroll('right')}
                disabled={!canScrollRight}
                ariaLabel="Scroll trending products right"
                accentColor={primaryColor}
              />
            </div>
          </div>
        </div>

        {/* =====================================================================
            HORIZONTAL SNAP PRODUCT RAIL
        ====================================================================== */}
        <div className="relative">
          <div
            ref={scrollRef}
            onScroll={updateScrollState}
            className="flex overflow-x-auto snap-x snap-mandatory gap-4 sm:gap-5 lg:gap-6 pb-4 scrollbar-none scroll-smooth items-stretch"
          >
            {products.map((product: any, idx: number) => (
              <motion.div
                key={product.id || idx}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: Math.min(idx * 0.05, 0.25) }}
                viewport={{ once: true, amount: 'some' }}
                className="flex-shrink-0 snap-start w-[82vw] xs:w-[300px] sm:w-[320px] md:w-[345px] lg:w-[365px]"
              >
                <div className="relative h-full rounded-2xl sm:rounded-3xl overflow-hidden border border-zinc-200/90 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/90 shadow-xs hover:shadow-xl dark:hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)] transition-all duration-300 hover:-translate-y-1">
                  {/* Rank Telemetry Pill */}
                  <div className="absolute top-3 left-3 z-20 pointer-events-none px-2 py-0.5 rounded-md bg-zinc-950/80 dark:bg-zinc-950/90 backdrop-blur-md border border-white/10 font-mono text-[10px] font-bold text-white">
                    #{String(idx + 1).padStart(2, '0')}
                  </div>

                  <ProductCard product={product} />
                </div>
              </motion.div>
            ))}

            {/* Industrial "Complete Series" End Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              className="flex-shrink-0 snap-start w-[76vw] xs:w-[275px] sm:w-[295px] md:w-[310px]"
            >
              <Link
                href="/hardwareecommerce/products"
                className="group relative h-full min-h-[360px] rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-br from-zinc-900 via-zinc-950 to-black dark:from-zinc-100 dark:via-white dark:to-zinc-200 border border-zinc-800 dark:border-zinc-300 flex flex-col items-center justify-center p-8 sm:p-10 text-center shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-1"
              >
                {/* Corner Precision Rivets */}
                <span className="absolute top-4 left-4 w-1.5 h-1.5 rounded-full bg-zinc-700 dark:bg-zinc-400" />
                <span className="absolute top-4 right-4 w-1.5 h-1.5 rounded-full bg-zinc-700 dark:bg-zinc-400" />
                <span className="absolute bottom-4 left-4 w-1.5 h-1.5 rounded-full bg-zinc-700 dark:bg-zinc-400" />
                <span className="absolute bottom-4 right-4 w-1.5 h-1.5 rounded-full bg-zinc-700 dark:bg-zinc-400" />

                {/* Ambient Hover Glow */}
                <div
                  className="absolute inset-0 opacity-0 group-hover:opacity-15 transition-opacity duration-500 pointer-events-none"
                  style={{ backgroundColor: primaryColor }}
                />

                <div className="relative z-10 flex flex-col items-center">
                  <div
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 flex items-center justify-center mb-6 rotate-12 group-hover:rotate-0 transition-transform duration-500"
                    style={{
                      borderColor: primaryColor,
                      backgroundColor: `${primaryColor}15`,
                    }}
                  >
                    <CpuChipIcon
                      className="w-8 h-8 sm:w-10 sm:h-10 -rotate-12 group-hover:rotate-0 transition-transform duration-500"
                      style={{ color: primaryColor }}
                    />
                  </div>

                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-zinc-400 dark:text-zinc-500 mb-2">
                    Pro Grade
                  </span>

                  <h3 className="text-2xl sm:text-3xl font-black text-white dark:text-zinc-950 tracking-tight uppercase leading-none">
                    Complete
                    <span className="block">Series</span>
                  </h3>

                  <p className="mt-3 text-[11px] font-bold text-zinc-400 dark:text-zinc-600 uppercase tracking-[0.2em]">
                    Built for Professionals
                  </p>

                  <span
                    className="mt-6 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-extrabold uppercase tracking-wider shadow-sm transition-transform duration-200 group-hover:scale-105"
                    style={{ backgroundColor: primaryColor }}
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
                    <ArrowUpRightIcon className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            </motion.div>
          </div>

          {/* Mobile / Tablet Swipe Progress Indicator */}
          {(canScrollLeft || canScrollRight) && (
            <div className="mt-4 flex items-center gap-3">
              <div className="flex-1 h-1.5 rounded-full bg-zinc-200/90 dark:bg-zinc-800/90 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    backgroundColor: primaryColor,
                    width: `${Math.max(20, scrollProgress * 100)}%`,
                  }}
                />
              </div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 select-none">
                Swipe / Scroll
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function NavBtn({
  icon,
  onClick,
  disabled,
  ariaLabel,
  accentColor,
}: {
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  accentColor?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      style={
        accentColor && !disabled
          ? { backgroundColor: accentColor, borderColor: accentColor, color: '#ffffff' }
          : undefined
      }
      className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 shadow-2xs hover:bg-zinc-900 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95"
    >
      {icon}
    </button>
  );
}