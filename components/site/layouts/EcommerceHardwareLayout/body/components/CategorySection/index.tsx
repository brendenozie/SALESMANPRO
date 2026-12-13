'use client';

import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { motion, Variants } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { EditableElement } from '@/components/site/EditableElement';
import { IStoreCategory, ISubcategory, StoreForm } from '@/types/typings';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  Square3Stack3DIcon,
  ArrowUpRightIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/solid';

function safeSlug(value?: string, fallback = 'category') {
  if (!value) return fallback;
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '');
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.055, delayChildren: 0.04 },
  },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 150, damping: 22 },
  },
};

function CategoryCard({
  cat,
  index,
  primaryColor,
  isGridMode,
}: {
  cat: IStoreCategory;
  index: number;
  primaryColor: string;
  isGridMode: boolean;
}) {
  const [isHovered, setIsHovered] = useState(false);

  const catSlug = safeSlug(cat.displayName || 'category');
  const imageUrl =
    cat.image ||
    cat.category?.image ||
    'https://images.unsplash.com/photo-1581244276891-6bc618f3a697';
  const categoryHref = `/hardwareecommerce/products?category=${
    cat.categoryId || cat.category?.id || catSlug
  }`;

  const subCount =
    cat.subcategories?.filter((s) => s.visible ?? true).length || 0;

  return (
    <motion.div
      variants={cardVariants}
      className={
        isGridMode
          ? 'w-full'
          : 'flex-shrink-0 snap-start w-[78vw] xs:w-[275px] sm:w-[290px] md:w-[310px] lg:w-[325px]'
      }
    >
      <Link
        href={categoryHref}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="group relative flex flex-col h-full min-h-[340px] sm:min-h-[385px] lg:min-h-[415px] rounded-2xl sm:rounded-3xl bg-gradient-to-b from-zinc-50 via-zinc-50/90 to-white dark:from-zinc-900 dark:via-[#121215] dark:to-zinc-950 border border-zinc-200/90 dark:border-zinc-800/90 overflow-hidden transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl dark:hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.7)]"
        style={{
          borderColor: isHovered ? `${primaryColor}66` : undefined,
        }}
      >
        {/* Top Accent Edge Bar on Hover */}
        <div
          className="absolute top-0 inset-x-0 h-1 origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 z-30"
          style={{ backgroundColor: primaryColor }}
        />

        {/* Subtle Blueprint Hover Grid */}
        <div
          className="absolute inset-0 opacity-0 group-hover:opacity-[0.07] dark:group-hover:opacity-[0.12] transition-opacity duration-500 pointer-events-none"
          style={{
            backgroundImage: `linear-gradient(${primaryColor} 1px, transparent 1px), linear-gradient(90deg, ${primaryColor} 1px, transparent 1px)`,
            backgroundSize: '24px 24px',
          }}
        />

        {/* Ambient Radial Spotlight Behind Product */}
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-44 sm:w-52 sm:h-52 rounded-full blur-2xl opacity-0 group-hover:opacity-20 dark:group-hover:opacity-25 transition-opacity duration-500 pointer-events-none"
          style={{ backgroundColor: primaryColor }}
        />

        {/* Top Bar: Index Code + Interactive Action Badge */}
        <div className="relative z-20 flex items-center justify-between px-4 pt-4 sm:px-6 sm:pt-6">
          <EditableElement
            targetId="home.categories.badge"
            componentKey="CategorySection"
            elementKey="badge"
            label="CategorySection Badge"
            inline
          >
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-200/60 dark:bg-zinc-800/80 font-mono text-[10px] sm:text-[11px] font-bold tracking-widest uppercase transition-colors duration-300"
              style={{ color: primaryColor }}
            >
              {String(index + 1).padStart(2, '0')} // CAT
            </span>
          </EditableElement>

          <span
            className="w-9 h-9 rounded-full border border-zinc-200 dark:border-zinc-700/90 flex items-center justify-center transition-all duration-300 group-hover:scale-105 group-hover:border-transparent shadow-2xs"
            style={{
              backgroundColor: isHovered ? primaryColor : undefined,
              color: isHovered ? '#ffffff' : undefined,
            }}
          >
            <ArrowUpRightIcon className="h-4 w-4 text-zinc-700 dark:text-zinc-300 group-hover:text-white transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>

        {/* Product Visual Bay with Technical Ring */}
        <div className="relative flex-1 w-full px-6 py-4 sm:px-8 sm:py-6 flex items-center justify-center">
          <div
            className="absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full border border-dashed opacity-20 dark:opacity-15 group-hover:scale-110 group-hover:opacity-35 transition-all duration-500 pointer-events-none"
            style={{ borderColor: primaryColor }}
          />

          <div className="relative w-full h-[165px] sm:h-[200px] lg:h-[220px] transition-transform duration-500 ease-out group-hover:scale-105 group-hover:-translate-y-1">
            <Image
              decoding="async"
              src={imageUrl}
              alt={cat.displayName || 'Hardware Category'}
              fill
              sizes="(max-width: 640px) 78vw, (max-width: 1024px) 310px, 325px"
              className="object-contain drop-shadow-[0_14px_22px_rgba(0,0,0,0.12)] dark:drop-shadow-[0_22px_32px_rgba(0,0,0,0.55)]"
            />
          </div>
        </div>

        {/* Bottom Info Panel */}
        <div className="relative z-20 px-4 pb-4 pt-3.5 sm:px-6 sm:pb-6 sm:pt-4 bg-white/95 dark:bg-zinc-950/85 backdrop-blur-md border-t border-zinc-200/80 dark:border-zinc-800/90">
          <EditableElement
            targetId="home.categories.title"
            componentKey="CategorySection"
            elementKey="title"
            label="CategorySection Title"
          >
            <h3 className="font-black tracking-tight text-base sm:text-lg lg:text-xl text-zinc-900 dark:text-white uppercase leading-snug line-clamp-1">
              {cat.displayName}
            </h3>
          </EditableElement>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: primaryColor }}
              />
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">
                Inventory Ready
              </span>
            </div>

            {subCount > 0 ? (
              <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-[10px] font-mono font-bold text-zinc-600 dark:text-zinc-400">
                {subCount} {subCount === 1 ? 'line' : 'lines'}
              </span>
            ) : (
              <span
                className="text-[10px] font-mono font-bold uppercase tracking-wider opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                style={{ color: primaryColor }}
              >
                Explore
              </span>
            )}
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

function SubcategoryCard({
  sub,
  primaryColor,
}: {
  sub: ISubcategory;
  primaryColor: string;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.div variants={cardVariants}>
      <Link
        href={`/hardwareecommerce/products?subcategory=${sub.slug || sub.name}`}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="group flex items-center justify-between gap-3 rounded-xl sm:rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200/90 dark:border-zinc-800/90 px-4 py-3.5 sm:px-5 sm:py-4 transition-all duration-200 hover:-translate-y-0.5 hover:bg-white dark:hover:bg-zinc-900 hover:shadow-md"
        style={{
          borderColor: hovered ? `${primaryColor}66` : undefined,
        }}
      >
        <div className="min-w-0">
          <span
            className="block font-mono text-[9px] font-bold uppercase tracking-[0.2em] mb-0.5"
            style={{ color: primaryColor }}
          >
            Sub-Dept
          </span>
          <span className="block font-bold text-xs sm:text-sm text-zinc-800 dark:text-zinc-100 uppercase tracking-tight truncate">
            {sub.name}
          </span>
        </div>

        <span
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl border border-zinc-200 dark:border-zinc-700 flex items-center justify-center flex-shrink-0 transition-all duration-200"
          style={{
            backgroundColor: hovered ? primaryColor : undefined,
            borderColor: hovered ? primaryColor : undefined,
          }}
        >
          <ArrowUpRightIcon className="h-4 w-4 text-zinc-600 dark:text-zinc-300 group-hover:text-white transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </span>
      </Link>
    </motion.div>
  );
}

export default function HardwareCategoriesSection({
  store,
}: {
  store: StoreForm | null;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const primaryColor = store?.themeSettings?.primaryColor || '#F59E0B';

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [scrollProgress, setScrollProgress] = useState(0);

  const categoriesToShow = useMemo(() => {
    return (store?.StoreCategory ?? [])
      .filter((c) => c.visible ?? true)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [store]);

  const isFew = categoriesToShow.length > 0 && categoriesToShow.length <= 4;

  const subcategoriesForGrid = useMemo(() => {
    if (!isFew) return [];
    const list: ISubcategory[] = [];
    categoriesToShow.forEach((cat) => {
      if (cat.subcategories) {
        list.push(...cat.subcategories.filter((s) => s.visible ?? true));
      }
    });
    return list.slice(0, 12);
  }, [categoriesToShow, isFew]);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = scrollWidth - clientWidth;

    setCanScrollLeft(scrollLeft > 8);
    setCanScrollRight(maxScroll > 8 && scrollLeft < maxScroll - 8);
    setScrollProgress(maxScroll > 0 ? Math.min(1, Math.max(0, scrollLeft / maxScroll)) : 0);
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState, categoriesToShow.length]);

  const scroll = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    const step = Math.max(280, clientWidth * 0.68);
    const target = direction === 'left' ? scrollLeft - step : scrollLeft + step;
    scrollRef.current.scrollTo({ left: target, behavior: 'smooth' });
  };

  if (categoriesToShow.length === 0) return null;

  return (
    <section
      aria-label="Hardware Product Categories"
      className="w-full bg-white dark:bg-[#09090b] py-12 sm:py-18 lg:py-24 transition-colors duration-300 border-t border-zinc-100 dark:border-zinc-900"
    >
      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8">
        {/* =====================================================================
            SECTION HEADER
        ====================================================================== */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8 sm:mb-11 lg:mb-14">
          <div className="max-w-3xl">
            <motion.div
              initial={{ opacity: 0, x: -12 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 'some' }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 mb-3 sm:mb-4"
            >
              <Square3Stack3DIcon
                className="h-3.5 w-3.5 sm:h-4 sm:w-4 flex-shrink-0"
                style={{ color: primaryColor }}
              />
              <span className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.24em] text-zinc-600 dark:text-zinc-400">
                Departmental Catalog
              </span>
              <span className="font-mono text-[10px] font-bold text-zinc-400 dark:text-zinc-600">
                ({String(categoriesToShow.length).padStart(2, '0')})
              </span>
            </motion.div>

            <h2 className="text-[clamp(2rem,5vw,4.5rem)] font-black text-zinc-900 dark:text-white leading-[0.95] tracking-tight uppercase">
              {isFew ? (
                <>
                  Engineered
                  <span className="block text-zinc-400 dark:text-zinc-500">
                    Selections
                  </span>
                </>
              ) : (
                <>
                  Industrial
                  <span className="block text-zinc-400 dark:text-zinc-500">
                    Solutions
                  </span>
                </>
              )}
            </h2>
          </div>

          {/* Right Action Cluster: View All Link + Carousel Controls */}
          <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4">
            <Link
              href="/hardwareecommerce/products"
              className="inline-flex items-center gap-2 px-4 py-2.5 sm:px-5 sm:py-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/90 text-xs font-extrabold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950 transition-all"
            >
              <WrenchScrewdriverIcon className="w-4 h-4 opacity-75" />
              <span>Full Catalog</span>
              <ArrowUpRightIcon className="w-3.5 h-3.5 opacity-60" />
            </Link>

            {categoriesToShow.length > 1 && (
              <div
                className={`flex items-center gap-2 ${
                  isFew ? 'xl:hidden' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => scroll('left')}
                  disabled={!canScrollLeft}
                  aria-label="Scroll categories left"
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 flex items-center justify-center hover:bg-zinc-900 dark:hover:bg-white hover:text-white dark:hover:text-zinc-950 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95"
                >
                  <ChevronLeftIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => scroll('right')}
                  disabled={!canScrollRight}
                  aria-label="Scroll categories right"
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl text-white flex items-center justify-center shadow-sm hover:opacity-90 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95"
                  style={{ backgroundColor: primaryColor }}
                >
                  <ChevronRightIcon className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* =====================================================================
            CATEGORY CARDS RAIL / ADAPTIVE GRID
        ====================================================================== */}
        <div className="relative">
          <motion.div
            ref={scrollRef}
            onScroll={updateScrollState}
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 'some' }}
            className={`flex gap-4 sm:gap-5 lg:gap-6 overflow-x-auto snap-x snap-mandatory pb-4 scrollbar-none ${
              isFew
                ? 'xl:grid xl:grid-cols-4 xl:overflow-visible xl:pb-0'
                : ''
            }`}
          >
            {categoriesToShow.map((cat, idx) => (
              <CategoryCard
                key={cat.id || idx}
                cat={cat}
                index={idx}
                primaryColor={primaryColor}
                isGridMode={isFew}
              />
            ))}
          </motion.div>

          {/* Mobile/Tablet Scroll Progress Track */}
          {(canScrollLeft || canScrollRight) && (
            <div
              className={`mt-4 flex items-center gap-3 ${
                isFew ? 'xl:hidden' : ''
              }`}
            >
              <div className="flex-1 h-1.5 rounded-full bg-zinc-200/80 dark:bg-zinc-800/80 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    backgroundColor: primaryColor,
                    width: `${Math.max(22, scrollProgress * 100)}%`,
                  }}
                />
              </div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                Swipe / Scroll
              </span>
            </div>
          )}
        </div>

        {/* =====================================================================
            SUB-DEPARTMENTS GRID (When store has 1–4 primary categories)
        ====================================================================== */}
        {isFew && subcategoriesForGrid.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.35 }}
            className="mt-10 sm:mt-14 pt-8 sm:pt-12 border-t border-zinc-200/80 dark:border-zinc-800/80"
          >
            <div className="flex items-center justify-between gap-4 mb-5 sm:mb-7">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: primaryColor }}
                />
                <h3 className="font-mono text-xs sm:text-sm font-bold uppercase tracking-[0.2em] text-zinc-900 dark:text-white">
                  Technical Sub-Departments
                </h3>
              </div>
              <div
                className="h-[2px] w-16 sm:w-28 rounded-full"
                style={{ backgroundColor: primaryColor }}
              />
            </div>

            <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
              {subcategoriesForGrid.map((sub, idx) => (
                <SubcategoryCard
                  key={sub.id || idx}
                  sub={sub}
                  primaryColor={primaryColor}
                />
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </section>
  );
}