'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import useSWR from 'swr';
import { motion } from 'framer-motion';
import Link from 'next/link';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SparklesIcon,
  ArrowRightIcon,
  FireIcon,
} from '@heroicons/react/24/outline';

import { EditableElement } from '@/components/site/EditableElement';
import ProductCard from '../ProductCard';
import { SkeletonGrid } from '../SkeletonGrid/SkeletonGrid';
import { createCachedFetcher } from '@/lib/swrCachedFetcher';
import { useStoreContext } from '@/contexts/StoreContext';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

export default function DailyBestSells({ id }: { id: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { storeFormData } = useStoreContext();

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [scrollProgress, setScrollProgress] = useState(0);

  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#FF8FA3';
  const secondaryColor = storeFormData?.themeSettings?.secondaryColor || '#70D6FF';

  const url = `${apiBaseUrl}/site/productsByFlag?companyId=${id}&flag=isOnOffer&limit=8`;
  const cacheKey = `products-${id}-isOnOffer`;
  const fetcher = createCachedFetcher(cacheKey);

  const { data, error, isLoading } = useSWR(url, fetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 30000,
  });

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = scrollWidth - clientWidth;

    setCanScrollLeft(scrollLeft > 10);
    setCanScrollRight(maxScroll > 10 && scrollLeft < maxScroll - 10);
    setScrollProgress(maxScroll > 0 ? Math.min(100, Math.max(0, (scrollLeft / maxScroll) * 100)) : 100);
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [data, updateScrollState]);

  const scroll = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    // Scroll ~75% of viewport width for smooth, predictable card alignment
    const offset = clientWidth * 0.75;
    const scrollTo = direction === 'left' ? scrollLeft - offset : scrollLeft + offset;
    scrollRef.current.scrollTo({ left: scrollTo, behavior: 'smooth' });
  };

  if (isLoading) {
    return (
      <div className="py-16 md:py-24 bg-zinc-50/50 dark:bg-zinc-950">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12">
          <SkeletonGrid count={4} />
        </div>
      </div>
    );
  }

  if (error || !data?.data?.length) return null;

  return (
    <section className="relative py-16 sm:py-20 lg:py-28 bg-white dark:bg-zinc-950 transition-colors duration-500 overflow-hidden">
      {/* Ambient Atmospheric Mesh */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-24 left-[15%] w-[320px] sm:w-[480px] lg:w-[600px] h-[320px] sm:h-[480px] lg:h-[600px] rounded-full blur-[110px] sm:blur-[140px] opacity-35 dark:opacity-15 transition-all duration-700"
          style={{ backgroundColor: `${primaryColor}40` }}
        />
        <div
          className="absolute -bottom-32 right-[10%] w-[300px] sm:w-[450px] lg:w-[580px] h-[300px] sm:h-[450px] lg:h-[580px] rounded-full blur-[110px] sm:blur-[140px] opacity-30 dark:opacity-10 transition-all duration-700"
          style={{ backgroundColor: `${secondaryColor}35` }}
        />
      </div>

      <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12 relative z-10">
        {/* Editorial Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 sm:mb-14 gap-6 lg:gap-10">
          <div className="space-y-3 sm:space-y-4 max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-zinc-50/90 dark:bg-zinc-900/90 backdrop-blur-md border border-zinc-200/70 dark:border-zinc-800 shadow-xs"
            >
              <span
                className="flex h-2 w-2 rounded-full animate-pulse"
                style={{ backgroundColor: primaryColor }}
              />
              <SparklesIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
              <EditableElement
                targetId="home.popular-products.badge"
                componentKey="PopularProducts"
                elementKey="badge"
                label="PopularProducts Badge"
                inline
              >
                <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.24em] text-zinc-600 dark:text-zinc-300">
                  Limited Arrivals
                </span>
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="home.popular-products.title"
              componentKey="PopularProducts"
              elementKey="title"
              label="PopularProducts Title"
            >
              <h2 className="text-[clamp(2.25rem,4.5vw,4.25rem)] font-black text-zinc-900 dark:text-white leading-[0.96] tracking-tight">
                Daily{' '}
                <span
                  className="bg-clip-text text-transparent"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
                  }}
                >
                  Best Sells
                </span>
              </h2>
            </EditableElement>

            <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 font-medium max-w-lg leading-relaxed">
              Curated daily essentials and parent-approved favorites at exclusive limited-time pricing.
            </p>
          </div>

          {/* Action Bar: Carousel Controls + Primary CTA */}
          <div className="flex items-center justify-between md:justify-end gap-3 sm:gap-4 pt-2 md:pt-0">
            <div className="flex items-center gap-2">
              <NavBtn
                icon={<ChevronLeftIcon className="w-5 h-5" />}
                onClick={() => scroll('left')}
                disabled={!canScrollLeft}
                ariaLabel="Scroll previous products"
              />
              <NavBtn
                icon={<ChevronRightIcon className="w-5 h-5" />}
                onClick={() => scroll('right')}
                disabled={!canScrollRight}
                ariaLabel="Scroll next products"
              />
            </div>

            <Link
              href="/babyecommerce/products?flag=isOnOffer"
              className="group relative inline-flex items-center gap-2.5 px-5 sm:px-7 py-3.5 sm:py-4 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 font-bold text-xs sm:text-sm tracking-wide shadow-lg shadow-zinc-900/10 dark:shadow-none transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0"
            >
              <span>Shop All Deals</span>
              <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </div>
        </div>

        {/* Carousel Track */}
        <div className="relative group/track">
          {/* Subtle Desktop Edge Masks */}
          <div
            className={`hidden xl:block absolute -left-1 top-0 bottom-8 w-16 bg-gradient-to-r from-white dark:from-zinc-950 to-transparent z-20 pointer-events-none transition-opacity duration-300 ${
              canScrollLeft ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <div
            className={`hidden xl:block absolute -right-1 top-0 bottom-8 w-16 bg-gradient-to-l from-white dark:from-zinc-950 to-transparent z-20 pointer-events-none transition-opacity duration-300 ${
              canScrollRight ? 'opacity-100' : 'opacity-0'
            }`}
          />

          <div
            ref={scrollRef}
            onScroll={updateScrollState}
            className="flex overflow-x-auto scrollbar-hide snap-x snap-mandatory gap-5 sm:gap-6 lg:gap-8 pb-8 -mx-4 px-4 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0 scroll-smooth items-stretch"
          >
            {data.data.map((product: any, idx: number) => (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: Math.min(idx * 0.06, 0.3), ease: 'easeOut' }}
                viewport={{ once: true, margin: '-40px' }}
                className="snap-start flex-shrink-0 w-[82vw] max-w-[330px] sm:w-[310px] md:w-[335px] lg:w-[355px] xl:w-[375px] flex"
              >
                <div className="w-full h-full transition-transform duration-300 hover:-translate-y-1.5">
                  <ProductCard product={product} />
                </div>
              </motion.div>
            ))}

            {/* High-Impact Discovery Portal Card */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.2 }}
              viewport={{ once: true }}
              className="snap-start flex-shrink-0 w-[75vw] max-w-[300px] sm:w-[280px] lg:w-[310px] flex"
            >
              <Link
                href="/babyecommerce/products?flag=isOnOffer"
                className="group relative w-full rounded-[2rem] sm:rounded-[2.5rem] overflow-hidden border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 backdrop-blur-sm flex flex-col items-center justify-between p-8 sm:p-10 text-center transition-all duration-500 hover:border-transparent hover:shadow-2xl"
              >
                {/* Hover Radial Glow */}
                <div
                  className="absolute inset-0 opacity-0 group-hover:opacity-15 transition-opacity duration-500"
                  style={{
                    background: `radial-gradient(circle at center, ${primaryColor}, ${secondaryColor})`,
                  }}
                />

                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-zinc-800 border border-zinc-100 dark:border-zinc-700 text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-300">
                  <FireIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
                  <span>Full Collection</span>
                </div>

                <div className="my-6 flex flex-col items-center">
                  <div
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl flex items-center justify-center text-white mb-6 shadow-xl transition-all duration-500 group-hover:scale-110 group-hover:rotate-6"
                    style={{
                      background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
                    }}
                  >
                    <ArrowRightIcon className="w-7 h-7 sm:w-8 sm:h-8 transition-transform duration-300 group-hover:translate-x-1" />
                  </div>

                  <h3 className="text-2xl sm:text-3xl font-black text-zinc-900 dark:text-white tracking-tight leading-tight">
                    Discover
                    <br />
                    More Magic
                  </h3>
                  <p className="mt-2.5 text-xs sm:text-sm font-medium text-zinc-500 dark:text-zinc-400">
                    Explore 50+ exclusive daily offers
                  </p>
                </div>

                <span
                  className="text-xs font-extrabold uppercase tracking-widest underline underline-offset-4 transition-opacity group-hover:opacity-80"
                  style={{ color: primaryColor }}
                >
                  Browse Catalog
                </span>
              </Link>
            </motion.div>
          </div>

          {/* Interactive Scroll Progress Bar */}
          <div className="mt-2 sm:mt-4 flex items-center gap-4">
            <div className="h-1 flex-1 bg-zinc-100 dark:bg-zinc-900 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-200 ease-out"
                style={{
                  width: `${Math.max(15, scrollProgress)}%`,
                  background: `linear-gradient(90deg, ${primaryColor}, ${secondaryColor})`,
                }}
              />
            </div>
            <span className="text-[11px] font-bold tabular-nums text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
              {data.data.length} Featured
            </span>
          </div>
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
}: {
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-white hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:pointer-events-none transition-all duration-200 shadow-xs active:scale-95"
    >
      {icon}
    </button>
  );
}