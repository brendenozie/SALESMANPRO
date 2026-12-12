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
  BoltIcon,
  ArrowUpRightIcon,
  CpuChipIcon,
  FireIcon
} from '@heroicons/react/24/solid';
import { createCachedFetcher } from '@/lib/swrCachedFetcher';
import { useStoreContext } from '@/contexts/StoreContext';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

export default function AutomotiveTrendingCarousel({ id }: { id: string }) {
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
    dedupingInterval: 30000
  });

  const products: any[] = data?.data || [];
  const isCompactList = products.length > 0 && products.length <= 3;

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(maxScroll > 8 && el.scrollLeft < maxScroll - 8);
    setScrollProgress(
      maxScroll > 0 ? Math.min(100, Math.max(0, (el.scrollLeft / maxScroll) * 100)) : 100
    );
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState, products.length]);

  const scroll = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(300, Math.round(el.clientWidth * 0.72));
    const target = direction === 'left' ? el.scrollLeft - step : el.scrollLeft + step;
    el.scrollTo({ left: target, behavior: 'smooth' });
  };

  if (isLoading) {
    return (
      <section className="py-14 sm:py-20 bg-white dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900">
        <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8">
          <SkeletonGrid count={4} />
        </div>
      </section>
    );
  }

  if (error || products.length === 0) return null;

  return (
    <section
      style={{ '--primary-color': primaryColor } as React.CSSProperties}
      className="relative py-14 sm:py-20 lg:py-24 bg-zinc-50/60 dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px'
        }}
      />

      {/* Ambient Accent Glow */}
      <div
        className="absolute -bottom-28 left-1/4 w-[380px] sm:w-[620px] h-[380px] sm:h-[620px] rounded-full opacity-10 dark:opacity-15 blur-[150px] pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Header: Performance Telemetry Layout */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-8 sm:mb-12 gap-6">
          <div className="max-w-3xl">
            {/* Telemetry Eyebrow Pill */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-sm mb-4"
            >
              <BoltIcon className="w-4 h-4 animate-pulse" style={{ color: primaryColor }} />
              <span className="font-mono text-[10px] sm:text-xs font-black uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
                Core Status · High Demand
              </span>
            </motion.div>

            {/* Section Headline */}
            <EditableElement
              targetId="home.trending.title"
              componentKey="Trending"
              elementKey="title"
              label="Trending Section Title"
              defaultValue="Trending Products"
            >
              <motion.h2
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ delay: 0.06 }}
                className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white leading-[0.96] tracking-tight uppercase"
              >
                Systems{' '}
                <span style={{ color: primaryColor }}>
                  Core Series
                </span>
              </motion.h2>
            </EditableElement>
          </div>

          {/* Right Controls: Primary Dispatch CTA + Carousel Arrows */}
          <div className="flex items-center justify-between sm:justify-end gap-3">
            <Link
              href="/automotiveecommerce/products"
              className="group inline-flex items-center gap-2.5 px-5 sm:px-6 py-3 sm:py-3.5 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-extrabold text-xs uppercase tracking-[0.16em] shadow-md hover:opacity-95 transition-all active:scale-95"
            >
              <FireIcon className="w-4 h-4" style={{ color: primaryColor }} />
              <EditableElement
                targetId="home.trending.ctaText"
                componentKey="Trending"
                elementKey="ctaText"
                label="Trending CTA"
                defaultValue="Catalog Dispatch"
                inline
              >
                <span>Catalog Dispatch</span>
              </EditableElement>
              <ArrowUpRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>

            {!isCompactList && (
              <div className="hidden sm:flex items-center gap-2">
                <NavBtn
                  icon={<ChevronLeftIcon className="w-5 h-5" />}
                  onClick={() => scroll('left')}
                  disabled={!canScrollLeft}
                  ariaLabel="Previous trending systems"
                />
                <NavBtn
                  icon={<ChevronRightIcon className="w-5 h-5" />}
                  onClick={() => scroll('right')}
                  disabled={!canScrollRight}
                  ariaLabel="Next trending systems"
                  accentColor={primaryColor}
                />
              </div>
            )}
          </div>
        </div>

        {/* Product Carousel / Responsive Grid */}
        <div className="relative">
          <div
            ref={scrollRef}
            onScroll={updateScrollState}
            className={
              isCompactList
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 items-stretch'
                : 'flex overflow-x-auto no-scrollbar gap-4 sm:gap-6 pb-4 -mx-4 px-4 sm:mx-0 sm:px-0 scroll-smooth items-stretch snap-x snap-mandatory'
            }
          >
            {products.map((product: any, idx: number) => (
              <motion.div
                key={product.id || idx}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05, type: 'spring', stiffness: 130, damping: 20 }}
                viewport={{ once: true, amount: 0.1 }}
                className={
                  isCompactList
                    ? 'w-full'
                    : 'flex-shrink-0 w-[275px] sm:w-[305px] lg:w-[330px] snap-start'
                }
              >
                <div className="h-full rounded-2xl sm:rounded-3xl border border-zinc-200/90 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/75 hover:bg-white dark:hover:bg-zinc-900 hover:shadow-xl hover:shadow-zinc-950/10 dark:hover:shadow-black/60 transition-all duration-300 relative group overflow-hidden flex flex-col">
                  {/* Top Accent Line on Hover */}
                  <div
                    className="absolute top-0 inset-x-0 h-1 scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300 z-20"
                    style={{ backgroundColor: primaryColor }}
                  />

                  <ProductCard product={product} />
                </div>
              </motion.div>
            ))}

            {/* OEM Schematic Dispatch End-Card */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              className={
                isCompactList
                  ? 'w-full min-h-[340px]'
                  : 'flex-shrink-0 w-[260px] sm:w-[290px] lg:w-[310px] snap-start'
              }
            >
              <Link
                href="/automotiveecommerce/products"
                aria-label="Explore full OEM systems catalog"
                className="relative h-full min-h-[340px] rounded-2xl sm:rounded-3xl bg-white dark:bg-zinc-900/50 border-2 border-dashed border-zinc-300 dark:border-zinc-800 flex flex-col items-center justify-center p-8 text-center group overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
              >
                {/* Subtle Blueprint Grid */}
                <div
                  className="absolute inset-0 opacity-[0.05] dark:opacity-[0.08] pointer-events-none"
                  style={{
                    backgroundImage:
                      'linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)',
                    backgroundSize: '20px 20px'
                  }}
                />

                {/* Corner Technical Dots */}
                <span className="absolute top-4 left-4 w-1.5 h-1.5 rounded-full bg-zinc-400/50" />
                <span className="absolute top-4 right-4 w-1.5 h-1.5 rounded-full bg-zinc-400/50" />
                <span className="absolute bottom-4 left-4 w-1.5 h-1.5 rounded-full bg-zinc-400/50" />
                <span className="absolute bottom-4 right-4 w-1.5 h-1.5 rounded-full bg-zinc-400/50" />

                <div className="relative z-10 flex flex-col items-center">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center mb-6 shadow-md group-hover:scale-105 transition-transform duration-300">
                    <CpuChipIcon className="w-8 h-8 sm:w-9 sm:h-9" style={{ color: primaryColor }} />
                  </div>

                  <span
                    className="font-mono text-[10px] font-black uppercase tracking-[0.22em] mb-1.5"
                    style={{ color: primaryColor }}
                  >
                    OEM+ Series
                  </span>

                  <h3 className="text-2xl sm:text-3xl font-black text-zinc-950 dark:text-white tracking-tight uppercase leading-none">
                    Dispatch
                    <br />
                    Systems
                  </h3>

                  <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-zinc-600 dark:text-zinc-300 uppercase tracking-wider group-hover:text-zinc-950 dark:group-hover:text-white transition-colors">
                    <span>Full Inventory</span>
                    <ArrowUpRightIcon
                      className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      style={{ color: primaryColor }}
                    />
                  </p>
                </div>
              </Link>
            </motion.div>
          </div>
        </div>

        {/* Bottom Scroll Telemetry Bar (Carousel mode) */}
        {!isCompactList && (
          <div className="mt-5 flex items-center justify-between gap-4">
            <div className="flex-1 h-1.5 rounded-full bg-zinc-200/80 dark:bg-zinc-900 overflow-hidden max-w-xs">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${Math.max(18, scrollProgress)}%`,
                  backgroundColor: primaryColor
                }}
              />
            </div>

            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 sm:hidden">
              Swipe systems →
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

function NavBtn({
  icon,
  onClick,
  disabled,
  ariaLabel,
  accentColor
}: {
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  ariaLabel: string;
  accentColor?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      style={accentColor && !disabled ? { backgroundColor: accentColor } : undefined}
      className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-95 disabled:opacity-35 disabled:pointer-events-none cursor-pointer ${accentColor
          ? 'text-zinc-950 shadow-md hover:opacity-90'
          : 'bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-950 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950'
        }`}
    >
      {icon}
    </button>
  );
}