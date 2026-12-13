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
  ClipboardDocumentListIcon,
  SparklesIcon,
} from '@heroicons/react/24/solid';
import { createCachedFetcher } from '@/lib/swrCachedFetcher';
import { useStoreContext } from '@/contexts/StoreContext';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

export default function HardwareDailyDeals({ id }: { id: string }) {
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
      aria-label="Daily Best Sells"
      className="relative w-full py-14 sm:py-20 lg:py-24 bg-white dark:bg-[#09090b] border-t border-zinc-100 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
    >
      {/* Precision Blueprint Grid Underlay */}
      <div
        className="absolute inset-0 opacity-[0.03] dark:opacity-[0.055] pointer-events-none text-zinc-900 dark:text-white"
        style={{
          backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
          backgroundSize: '36px 36px',
        }}
      />

      {/* Ambient Radial Spotlights */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-24 right-0 w-[340px] sm:w-[560px] h-[340px] sm:h-[560px] rounded-full blur-[130px] opacity-15 dark:opacity-20"
          style={{ backgroundColor: primaryColor }}
        />
        <div
          className="hidden sm:block absolute -bottom-32 -left-24 w-[420px] h-[420px] rounded-full blur-[120px] opacity-10 dark:opacity-15"
          style={{ backgroundColor: primaryColor }}
        />
      </div>

      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        {/* =====================================================================
            TACTICAL SECTION HEADER
        ====================================================================== */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 sm:gap-8 mb-8 sm:mb-12 lg:mb-14">
          <div
            className="relative pl-4 sm:pl-6 border-l-4 max-w-3xl"
            style={{ borderColor: primaryColor }}
          >
            {/* Live Inventory Eyebrow Pill */}
            <motion.div
              initial={{ opacity: 0, x: -12 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 'some' }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-2xs mb-3 sm:mb-4"
            >
              <BoltIcon
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0"
                style={{ color: primaryColor }}
              />
              <span className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.24em] text-zinc-700 dark:text-zinc-300">
                Live Inventory Clearance
              </span>
              <span
                className="inline-flex items-center gap-1 font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: `${primaryColor}20`,
                  color: primaryColor,
                }}
              >
                <SparklesIcon className="w-3 h-3" />
                {String(products.length).padStart(2, '0')} ACTIVE
              </span>
            </motion.div>

            {/* Fluid Proportional Title */}
            <EditableElement
              targetId="home.daily-best-sells.title"
              componentKey="DailyBestSells"
              elementKey="title"
              label="DailyBestSells Title"
            >
              <h2 className="text-[clamp(2rem,5vw,4.5rem)] font-black text-zinc-900 dark:text-white leading-[0.95] tracking-tight uppercase">
                Daily{' '}
                <span className="block sm:inline text-zinc-400 dark:text-zinc-500">
                  Best Sells
                </span>
              </h2>
            </EditableElement>
          </div>

          {/* Right Controls: Full Catalog CTA + Carousel Navigation */}
          <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4">
            <Link
              href="/hardwareecommerce/products"
              className="group inline-flex items-center justify-center gap-2.5 px-5 py-3 sm:px-6 sm:py-3.5 rounded-xl sm:rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 font-extrabold uppercase tracking-[0.14em] text-xs shadow-md hover:shadow-xl transition-all active:scale-95"
            >
              <EditableElement
                targetId="home.daily-best-sells.badge"
                componentKey="DailyBestSells"
                elementKey="badge"
                label="DailyBestSells Badge"
                inline
              >
                <span>Full Catalog</span>
              </EditableElement>
              <ArrowUpRightIcon className="w-4 h-4 flex-shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>

            <div className="flex items-center gap-2">
              <NavBtn
                icon={<ChevronLeftIcon className="w-5 h-5" />}
                onClick={() => scroll('left')}
                disabled={!canScrollLeft}
                ariaLabel="Scroll daily deals left"
              />
              <NavBtn
                icon={<ChevronRightIcon className="w-5 h-5" />}
                onClick={() => scroll('right')}
                disabled={!canScrollRight}
                ariaLabel="Scroll daily deals right"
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
                  {/* Top Accent Hover Line */}
                  <div
                    className="absolute top-0 inset-x-0 h-1 origin-left scale-x-0 hover:scale-x-100 transition-transform duration-300 z-20 pointer-events-none"
                    style={{ backgroundColor: primaryColor }}
                  />
                  <ProductCard product={product} />
                </div>
              </motion.div>
            ))}

            {/* Logistic Terminal: "Batch Requisition" End Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              className="flex-shrink-0 snap-start w-[76vw] xs:w-[275px] sm:w-[295px] md:w-[310px]"
            >
              <Link
                href="/hardwareecommerce/products"
                className="group relative h-full min-h-[360px] rounded-2xl sm:rounded-3xl overflow-hidden border-2 border-dashed border-zinc-300 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 flex flex-col items-center justify-center p-8 sm:p-10 text-center transition-all duration-300 hover:border-transparent hover:shadow-xl"
              >
                {/* Slide-Up Brand Fill */}
                <div
                  className="absolute inset-0 translate-y-full group-hover:translate-y-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  style={{ backgroundColor: primaryColor }}
                />

                <div className="relative z-10 flex flex-col items-center">
                  <div
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-zinc-900 dark:border-white group-hover:border-white group-hover:bg-white/15 flex items-center justify-center mb-6 transition-all duration-300"
                  >
                    <ClipboardDocumentListIcon className="w-8 h-8 sm:w-10 sm:h-10 text-zinc-900 dark:text-white group-hover:text-white transition-colors" />
                  </div>

                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-zinc-400 dark:text-zinc-500 group-hover:text-white/80 mb-2 transition-colors">
                    Logistics Terminal
                  </span>

                  <h3 className="text-2xl sm:text-3xl font-black text-zinc-900 dark:text-white group-hover:text-white tracking-tight uppercase leading-none transition-colors">
                    Batch
                    <span className="block">Requisition</span>
                  </h3>

                  <p className="mt-3 text-[11px] font-bold text-zinc-500 dark:text-zinc-400 group-hover:text-white/90 uppercase tracking-[0.18em] transition-colors">
                    Access 150+ Technical Lines
                  </p>

                  <span className="mt-6 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 group-hover:bg-white group-hover:text-zinc-950 text-xs font-extrabold uppercase tracking-wider shadow-xs transition-colors">
                    <span>Open Catalog</span>
                    <ArrowUpRightIcon className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            </motion.div>
          </div>

          {/* Mobile / Tablet Swipe Progress Bar */}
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