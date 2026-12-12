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
  SparklesIcon,
  ClockIcon,
  FireIcon
} from '@heroicons/react/24/solid';
import { createCachedFetcher } from '@/lib/swrCachedFetcher';
import { useStoreContext } from '@/contexts/StoreContext';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

// Subtle daily rolling countdown hook for live clearance urgency
function useDealCountdown() {
  const [timeLeft, setTimeLeft] = useState({ hours: '08', minutes: '42', seconds: '19' });

  useEffect(() => {
    const updateTimer = () => {
      const now = new Date();
      const endOfDay = new Date(now);
      endOfDay.setHours(23, 59, 59, 999);
      const diff = Math.max(0, endOfDay.getTime() - now.getTime());

      const h = Math.floor(diff / (1000 * 60 * 60));
      const m = Math.floor((diff / (1000 * 60)) % 60);
      const s = Math.floor((diff / 1000) % 60);

      setTimeLeft({
        hours: String(h).padStart(2, '0'),
        minutes: String(m).padStart(2, '0'),
        seconds: String(s).padStart(2, '0')
      });
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, []);

  return timeLeft;
}

export default function AutomotiveFlashDeals({ id }: { id: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { storeFormData } = useStoreContext();

  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';
  const countdown = useDealCountdown();

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [scrollProgress, setScrollProgress] = useState(0);

  const url = `${apiBaseUrl}/site/productsByFlag?companyId=${id}&flag=isOnOffer&limit=8`;
  const cacheKey = `products-${id}-isOnOffer`;
  const fetcher = createCachedFetcher(cacheKey);

  const { data, error, isLoading } = useSWR(url, fetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 30000
  });

  const products: any[] = data?.data || [];
  const isCompactDeals = products.length > 0 && products.length <= 3;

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
      style={{ '--deal-accent': primaryColor } as React.CSSProperties}
      className="relative py-14 sm:py-20 lg:py-24 bg-white dark:bg-[#09090b] transition-colors duration-300 overflow-hidden border-t border-zinc-200/80 dark:border-zinc-900"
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
        className="absolute -top-24 right-0 w-[380px] sm:w-[600px] h-[380px] sm:h-[600px] rounded-full opacity-10 dark:opacity-20 blur-[140px] pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Header: Balanced Motorsport Telemetry Layout */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-8 sm:mb-12 gap-6">
          <div className="max-w-3xl">
            {/* Live Event Pill + Countdown */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 mb-4">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-red-500/30 bg-red-500/10"
              >
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
                </span>

                <EditableElement
                  targetId="home.popular-products.badge"
                  componentKey="PopularProducts"
                  elementKey="badge"
                  label="PopularProducts Badge"
                  inline
                >
                  <span className="font-mono text-[10px] sm:text-xs font-black uppercase tracking-[0.22em] text-red-600 dark:text-red-400">
                    Live Clearance Event
                  </span>
                </EditableElement>
              </motion.div>

              {/* Rolling Countdown Telemetry Pill */}
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                <ClockIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
                <span className="font-mono text-[11px] font-extrabold text-zinc-800 dark:text-zinc-200 tracking-wider">
                  {countdown.hours}H : {countdown.minutes}M : {countdown.seconds}S
                </span>
              </div>
            </div>

            {/* Section Title */}
            <EditableElement
              targetId="home.popular-products.title"
              componentKey="PopularProducts"
              elementKey="title"
              label="PopularProducts Title"
            >
              <motion.h2
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ delay: 0.06 }}
                className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white leading-[0.96] tracking-tight uppercase"
              >
                Performance{' '}
                <span className="inline-flex items-center gap-2 sm:gap-3">
                  <span
                    className="text-transparent bg-clip-text"
                    style={{
                      backgroundImage: `linear-gradient(135deg, ${primaryColor}, #ef4444)`
                    }}
                  >
                    Upgrades
                  </span>
                  <BoltIcon
                    className="h-7 w-7 sm:h-10 sm:w-10 md:h-12 md:w-12 flex-shrink-0"
                    style={{ color: primaryColor }}
                  />
                </span>
              </motion.h2>
            </EditableElement>
          </div>

          {/* Action Controls */}
          <div className="flex items-center justify-between sm:justify-end gap-3">
            <Link
              href="/automotiveecommerce/products?flag=isOnOffer"
              className="group inline-flex items-center gap-2.5 px-5 sm:px-6 py-3 sm:py-3.5 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-extrabold text-xs uppercase tracking-[0.16em] shadow-md hover:opacity-95 transition-all active:scale-95"
            >
              <FireIcon className="w-4 h-4" style={{ color: primaryColor }} />
              <span>View All Deals ({products.length})</span>
              <ArrowUpRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>

            {!isCompactDeals && (
              <div className="hidden sm:flex items-center gap-2">
                <NavBtn
                  icon={<ChevronLeftIcon className="w-5 h-5" />}
                  onClick={() => scroll('left')}
                  disabled={!canScrollLeft}
                  ariaLabel="Previous deals"
                />
                <NavBtn
                  icon={<ChevronRightIcon className="w-5 h-5" />}
                  onClick={() => scroll('right')}
                  disabled={!canScrollRight}
                  ariaLabel="Next deals"
                  accentColor={primaryColor}
                />
              </div>
            )}
          </div>
        </div>

        {/* Deals Track / Grid */}
        <div className="relative">
          <div
            ref={scrollRef}
            onScroll={updateScrollState}
            className={
              isCompactDeals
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
                  isCompactDeals
                    ? 'w-full'
                    : 'flex-shrink-0 w-[275px] sm:w-[305px] lg:w-[330px] snap-start'
                }
              >
                <div className="h-full rounded-2xl sm:rounded-3xl border border-zinc-200/90 dark:border-zinc-800/90 bg-zinc-50/70 dark:bg-zinc-900/70 hover:bg-white dark:hover:bg-zinc-900 hover:shadow-xl hover:shadow-zinc-950/10 dark:hover:shadow-black/60 transition-all duration-300 relative group overflow-hidden flex flex-col">
                  {/* Top Accent Line on Hover */}
                  <div
                    className="absolute top-0 inset-x-0 h-1 transform -translate-y-full group-hover:translate-y-0 transition-transform duration-300 z-20"
                    style={{ backgroundColor: primaryColor }}
                  />

                  <ProductCard product={product} />
                </div>
              </motion.div>
            ))}

            {/* Industrial "Unlock Full Deals" End Card */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              className={
                isCompactDeals
                  ? 'w-full min-h-[340px]'
                  : 'flex-shrink-0 w-[260px] sm:w-[290px] lg:w-[310px] snap-start'
              }
            >
              <Link
                href="/automotiveecommerce/products?flag=isOnOffer"
                aria-label="View all flash deals"
                className="relative h-full min-h-[340px] rounded-2xl sm:rounded-3xl overflow-hidden group border-2 border-dashed border-zinc-300 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/40 flex flex-col items-center justify-center p-8 text-center transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
              >
                {/* Hover Radial Glow */}
                <div
                  className="absolute inset-0 opacity-0 group-hover:opacity-15 transition-opacity duration-500 pointer-events-none"
                  style={{
                    background: `radial-gradient(circle at center, ${primaryColor}, transparent 75%)`
                  }}
                />

                <div className="relative z-10 flex flex-col items-center space-y-5">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-zinc-200 dark:border-zinc-700/80 flex items-center justify-center bg-white dark:bg-zinc-900 group-hover:scale-105 transition-transform duration-300 shadow-lg">
                    <SparklesIcon className="w-8 h-8" style={{ color: primaryColor }} />
                  </div>

                  <div>
                    <span
                      className="block font-mono text-[10px] font-black uppercase tracking-[0.22em] mb-1.5"
                      style={{ color: primaryColor }}
                    >
                      Limited Stock
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-zinc-950 dark:text-white tracking-tight uppercase leading-none">
                      Unlock All
                      <br />
                      Flash Deals
                    </h3>
                    <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-zinc-600 dark:text-zinc-300 uppercase tracking-wider group-hover:text-zinc-950 dark:group-hover:text-white transition-colors">
                      <span>Browse Clearance</span>
                      <ArrowUpRightIcon
                        className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        style={{ color: primaryColor }}
                      />
                    </p>
                  </div>
                </div>
              </Link>
            </motion.div>
          </div>
        </div>

        {/* Bottom Scroll Telemetry Bar (Carousel mode) */}
        {!isCompactDeals && (
          <div className="mt-5 flex items-center justify-between gap-4">
            <div className="flex-1 h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden max-w-xs">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${Math.max(18, scrollProgress)}%`,
                  backgroundColor: primaryColor
                }}
              />
            </div>

            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 sm:hidden">
              Swipe deals →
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
      className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-95 disabled:opacity-35 disabled:pointer-events-none cursor-pointer ${
        accentColor
          ? 'text-zinc-950 shadow-md hover:opacity-90'
          : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-950 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950'
      }`}
    >
      {icon}
    </button>
  );
}