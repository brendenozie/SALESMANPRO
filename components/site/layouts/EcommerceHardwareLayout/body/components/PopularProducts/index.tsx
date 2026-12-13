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
  ArchiveBoxIcon,
  FireIcon,
} from '@heroicons/react/24/solid';
import { createCachedFetcher } from '@/lib/swrCachedFetcher';
import { useStoreContext } from '@/contexts/StoreContext';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

export default function HardwareDailyBestSells({ id }: { id: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { storeFormData } = useStoreContext();

  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [scrollProgress, setScrollProgress] = useState(0);

  const url = `${apiBaseUrl}/site/productsByFlag?companyId=${id}&flag=isOnOffer&limit=8`;
  const cacheKey = `products-${id}-isOnOffer`;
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
      <section className="w-full py-14 sm:py-20 bg-zinc-50 dark:bg-[#09090b]">
        <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8">
          <SkeletonGrid count={4} />
        </div>
      </section>
    );
  }

  if (error || !products.length) return null;

  return (
    <section
      aria-label="Flash Hardware Deals"
      className="relative w-full py-14 sm:py-20 lg:py-24 bg-zinc-50 dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
    >
      {/* Subtle Precision Blueprint Grid */}
      <div
        className="absolute inset-0 opacity-[0.03] dark:opacity-[0.055] pointer-events-none text-zinc-900 dark:text-white"
        style={{
          backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
          backgroundSize: '36px 36px',
        }}
      />

      {/* Ambient Accent Glow */}
      <div
        className="absolute -top-24 right-1/4 w-[320px] sm:w-[460px] h-[320px] sm:h-[460px] rounded-full blur-[120px] opacity-15 dark:opacity-20 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        {/* =====================================================================
            SECTION HEADER
        ====================================================================== */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 sm:gap-8 mb-8 sm:mb-12 lg:mb-14">
          <div className="max-w-3xl">
            {/* Live Offer Eyebrow Pill */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-2xs mb-3 sm:mb-4"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
              </span>
              <EditableElement
                targetId="home.popular-products.badge"
                componentKey="PopularProducts"
                elementKey="badge"
                label="PopularProducts Badge"
                inline
              >
                <span className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.24em] text-zinc-700 dark:text-zinc-300">
                  Inventory Clearance
                </span>
              </EditableElement>
              <span
                className="font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: `${primaryColor}20`,
                  color: primaryColor,
                }}
              >
                {String(products.length).padStart(2, '0')} ITEMS
              </span>
            </motion.div>

            {/* Fluid Proportional Title */}
            <EditableElement
              targetId="home.popular-products.title"
              componentKey="PopularProducts"
              elementKey="title"
              label="PopularProducts Title"
            >
              <h2 className="text-[clamp(2rem,5vw,4.5rem)] font-black text-zinc-900 dark:text-white leading-[0.95] tracking-tight uppercase">
                Flash{' '}
                <span
                  className="text-transparent bg-clip-text"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${primaryColor}, #f97316)`,
                  }}
                >
                  Hardware
                </span>
                <span className="flex items-center gap-2.5 sm:gap-3.5 mt-0.5">
                  <span>Deals</span>
                  <span
                    className="inline-flex items-center justify-center w-9 h-9 sm:w-12 sm:h-12 lg:w-14 lg:h-14 rounded-xl sm:rounded-2xl shadow-sm"
                    style={{
                      backgroundColor: `${primaryColor}18`,
                      color: primaryColor,
                    }}
                  >
                    <BoltIcon className="w-5 h-5 sm:w-7 sm:h-7 lg:w-8 lg:h-8" />
                  </span>
                </span>
              </h2>
            </EditableElement>
          </div>

          {/* Right Controls: Bulk Catalog CTA + Carousel Nav */}
          <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4">
            <Link
              href="/hardwareecommerce/products?flag=isOnOffer"
              className="group inline-flex items-center justify-center gap-2.5 px-5 py-3 sm:px-6 sm:py-3.5 rounded-xl sm:rounded-2xl font-extrabold uppercase tracking-[0.14em] text-xs text-white shadow-md hover:shadow-lg transition-all active:scale-95"
              style={{ backgroundColor: primaryColor }}
            >
              <FireIcon className="w-4 h-4 flex-shrink-0" />
              <span>Bulk Catalog</span>
              <ArrowUpRightIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>

            <div className="flex items-center gap-2">
              <NavBtn
                icon={<ChevronLeftIcon className="w-5 h-5" />}
                onClick={() => scroll('left')}
                disabled={!canScrollLeft}
                ariaLabel="Scroll deals left"
              />
              <NavBtn
                icon={<ChevronRightIcon className="w-5 h-5" />}
                onClick={() => scroll('right')}
                disabled={!canScrollRight}
                ariaLabel="Scroll deals right"
                accentColor={primaryColor}
              />
            </div>
          </div>
        </div>

        {/* =====================================================================
            HORIZONTAL SNAP PRODUCT CAROUSEL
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
                <div className="h-full rounded-2xl sm:rounded-3xl overflow-hidden border border-zinc-200/90 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/90 shadow-xs hover:shadow-xl dark:hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)] transition-all duration-300 hover:-translate-y-1">
                  <ProductCard product={product} />
                </div>
              </motion.div>
            ))}

            {/* Industrial "Entire Warehouse" End Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              className="flex-shrink-0 snap-start w-[76vw] xs:w-[275px] sm:w-[295px] md:w-[310px]"
            >
              <Link
                href="/hardwareecommerce/products?flag=isOnOffer"
                className="group relative h-full min-h-[360px] rounded-2xl sm:rounded-3xl overflow-hidden border-2 border-dashed border-zinc-300 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/50 flex flex-col items-center justify-center p-8 sm:p-10 text-center transition-all duration-300 hover:border-transparent hover:shadow-xl"
              >
                {/* Slide-up Accent Fill */}
                <div
                  className="absolute inset-0 translate-y-full group-hover:translate-y-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  style={{ backgroundColor: primaryColor }}
                />

                <div className="relative z-10 flex flex-col items-center space-y-5">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-zinc-100 dark:bg-zinc-800/90 group-hover:bg-white/20 flex items-center justify-center transition-colors duration-300">
                    <ArchiveBoxIcon className="w-8 h-8 sm:w-10 sm:h-10 text-zinc-500 dark:text-zinc-400 group-hover:text-white transition-colors duration-300" />
                  </div>

                  <div>
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-zinc-400 dark:text-zinc-500 group-hover:text-white/80 mb-1.5 transition-colors">
                      Full Inventory
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-zinc-900 dark:text-white tracking-tight uppercase leading-none group-hover:text-white transition-colors">
                      Entire
                      <span className="block">Warehouse</span>
                    </h3>
                    <p
                      className="mt-3 text-[11px] font-extrabold uppercase tracking-widest group-hover:text-white/95 transition-colors"
                      style={{ color: primaryColor }}
                    >
                      Clearance Pricing Applied
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 group-hover:bg-white group-hover:text-zinc-950 text-[11px] font-extrabold uppercase tracking-wider transition-colors">
                    <span>Explore All</span>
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
      className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 shadow-2xs hover:bg-zinc-900 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95"
    >
      {icon}
    </button>
  );
}