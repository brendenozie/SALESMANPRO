'use client';

import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { motion, Variants, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import { EditableElement } from '@/components/site/EditableElement';
import { IStoreCategory, ISubcategory, StoreForm } from '@/types/typings';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  Square3Stack3DIcon,
  ArrowUpRightIcon,
  Cog6ToothIcon
} from '@heroicons/react/24/solid';

/* -------------------------------------------------------------------------- */
/* Helpers */
/* -------------------------------------------------------------------------- */

function safeSlug(value?: string, fallback = 'category') {
  if (!value) return fallback;
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '');
}

function getCategoryImage(cat: any): string | undefined {
  return (
    cat?.imageUrl ||
    cat?.image ||
    cat?.thumbnailUrl ||
    cat?.category?.imageUrl ||
    cat?.category?.image ||
    undefined
  );
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.07, delayChildren: 0.08 }
  }
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 140, damping: 22 }
  }
};

/* -------------------------------------------------------------------------- */
/* Subcomponents */
/* -------------------------------------------------------------------------- */

function CategoryCard({
  cat,
  index,
  primaryColor
}: {
  cat: IStoreCategory;
  index: number;
  primaryColor: string;
}) {
  const catSlug = safeSlug(cat.displayName || 'category');
  const categoryHref = `/automotiveecommerce/products?category=${cat.categoryId || cat.category?.id || catSlug
    }`;
  const imageSrc = getCategoryImage(cat);
  const subCount = cat.subcategories?.filter((s) => s.visible ?? true).length ?? 0;

  return (
    <motion.div variants={cardVariants} className="flex-shrink-0 group">
      <Link
        href={categoryHref}
        className="flex flex-col w-[260px] sm:w-[280px] md:w-[300px] lg:w-[320px] focus:outline-none"
      >
        <div className="relative w-full aspect-[4/5] rounded-2xl sm:rounded-3xl bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200/90 dark:border-zinc-800/90 transition-all duration-300 group-hover:-translate-y-1.5 group-hover:shadow-2xl group-hover:shadow-zinc-950/10 dark:group-hover:shadow-black/60 overflow-hidden flex flex-col justify-between">

          {/* Hover Accent Border Glow */}
          <div
            className="absolute inset-0 rounded-2xl sm:rounded-3xl border-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none z-30"
            style={{ borderColor: primaryColor }}
          />

          {/* Subtle Blueprint Grid on Hover */}
          <div
            className="absolute inset-0 opacity-0 group-hover:opacity-[0.07] dark:group-hover:opacity-[0.12] transition-opacity duration-500 pointer-events-none z-10"
            style={{
              backgroundImage: `linear-gradient(${primaryColor} 1px, transparent 1px), linear-gradient(90deg, ${primaryColor} 1px, transparent 1px)`,
              backgroundSize: '24px 24px'
            }}
          />

          {/* Ambient Top Spotlight */}
          <div
            className="absolute -top-16 -right-16 w-44 h-44 rounded-full opacity-0 group-hover:opacity-20 blur-3xl transition-opacity duration-500 pointer-events-none z-0"
            style={{ backgroundColor: primaryColor }}
          />

          {/* Top Bar: Index + Subcategory Count */}
          <div className="relative z-20 flex items-center justify-between px-5 pt-5 sm:px-6 sm:pt-6">
            <EditableElement
              targetId="home.categories.badge"
              componentKey="CategorySection"
              elementKey="badge"
              label="CategorySection Badge"
              inline
            >
              <span
                className="font-mono text-xs font-black tracking-wider px-2.5 py-1 rounded-md bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm border border-zinc-200/70 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 transition-colors"
              >
                <span style={{ color: primaryColor }}>
                  {String(index + 1).padStart(2, '0')}
                </span>{' '}
                / CAT
              </span>
            </EditableElement>

            {subCount > 0 && (
              <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400 bg-zinc-200/60 dark:bg-zinc-800/70 px-2.5 py-1 rounded-full">
                {subCount} {subCount === 1 ? 'Spec' : 'Specs'}
              </span>
            )}
          </div>

          {/* Center Stage: Image or Precision Monogram Fallback */}
          <div className="relative z-20 flex-1 flex items-center justify-center px-6 py-4">
            {imageSrc ? (
              <div className="relative w-full h-44 sm:h-52 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200/60 dark:border-zinc-800 transition-transform duration-500 group-hover:scale-105">
                <img
                  src={imageSrc}
                  alt={cat.displayName || 'Automotive Category'}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </div>
            ) : (
              <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-gradient-to-br from-zinc-100 to-zinc-200/80 dark:from-zinc-800/90 dark:to-zinc-900 border border-zinc-200/90 dark:border-zinc-700/70 flex flex-col items-center justify-center shadow-inner transition-transform duration-500 group-hover:scale-105">
                <Cog6ToothIcon
                  className="w-6 h-6 mb-1.5 opacity-40 group-hover:rotate-45 transition-transform duration-500"
                  style={{ color: primaryColor }}
                />
                <span className="font-black text-2xl sm:text-3xl tracking-tight text-zinc-800 dark:text-zinc-200 uppercase">
                  {(cat.displayName || 'PT')
                    .split(' ')
                    .map((w) => w[0])
                    .join('')
                    .slice(0, 2)}
                </span>
              </div>
            )}
          </div>

          {/* Bottom Content Footer */}
          <div className="relative z-20 p-5 sm:p-6 pt-3 bg-gradient-to-t from-white via-white/95 to-transparent dark:from-zinc-950 dark:via-zinc-950/95 dark:to-transparent">
            <EditableElement
              targetId="home.categories.title"
              componentKey="CategorySection"
              elementKey="title"
              label="CategorySection Title"
            >
              <h3 className="font-black tracking-tight text-lg sm:text-xl uppercase leading-snug text-zinc-900 dark:text-white transition-colors truncate">
                {cat.displayName}
              </h3>
            </EditableElement>

            <div className="mt-3 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: primaryColor }}
                />
                In Stock
              </span>

              <span
                className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-zinc-700 dark:text-zinc-200 transition-transform duration-300 group-hover:translate-x-0.5"
              >
                Browse
                <ArrowUpRightIcon
                  className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  style={{ color: primaryColor }}
                />
              </span>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

function SubcategoryTile({
  sub,
  primaryColor
}: {
  sub: ISubcategory;
  primaryColor: string;
}) {
  return (
    <motion.div variants={cardVariants}>
      <Link
        href={`/automotiveecommerce/products?subcategory=${encodeURIComponent(
          sub.slug || sub.name
        )}`}
        className="block h-full focus:outline-none"
      >
        <div className="group h-full flex items-center justify-between gap-3 rounded-xl bg-zinc-50/90 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800/90 px-4 py-3.5 sm:px-5 sm:py-4 hover:bg-white dark:hover:bg-zinc-900 hover:shadow-md transition-all duration-200">
          <div className="flex flex-col min-w-0">
            <span
              className="text-[9px] font-black uppercase tracking-[0.2em] mb-0.5"
              style={{ color: primaryColor }}
            >
              Sub-Assembly
            </span>
            <span className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 uppercase tracking-tight truncate">
              {sub.name}
            </span>
          </div>

          <div className="w-8 h-8 sm:w-9 sm:h-9 flex-shrink-0 rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-950 flex items-center justify-center transition-all duration-200 group-hover:scale-105">
            <ArrowUpRightIcon className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-white transition-colors" />
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Section */
/* -------------------------------------------------------------------------- */

export default function AutomotiveCategoriesSection({
  store
}: {
  store: StoreForm | null;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const primaryColor = store?.themeSettings?.primaryColor || '#F59E0B';

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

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

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener('resize', updateScrollButtons);
    return () => window.removeEventListener('resize', updateScrollButtons);
  }, [updateScrollButtons, categoriesToShow]);

  const scroll = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(320, Math.round(el.clientWidth * 0.75));
    const target =
      direction === 'left' ? el.scrollLeft - step : el.scrollLeft + step;
    el.scrollTo({ left: target, behavior: 'smooth' });
  };

  if (categoriesToShow.length === 0) return null;

  return (
    <section
      style={{ '--cat-accent': primaryColor } as React.CSSProperties}
      className="relative bg-white dark:bg-[#09090b] py-14 sm:py-20 lg:py-24 transition-colors duration-300 overflow-hidden"
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px'
        }}
      />

      <div className="max-w-[1800px] mx-auto px-4 sm:px-6 md:px-10 lg:px-12 relative z-10">

        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 sm:mb-14 gap-6">
          <div className="max-w-3xl">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 mb-4"
            >
              <Square3Stack3DIcon
                className="h-4 w-4"
                style={{ color: primaryColor }}
              />
              <span className="font-mono text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.25em] text-zinc-600 dark:text-zinc-300">
                Parts Catalog · {categoriesToShow.length}{' '}
                {categoriesToShow.length === 1 ? 'Division' : 'Divisions'}
              </span>
            </motion.div>

            <motion.h2
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ delay: 0.08 }}
              className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-black text-zinc-950 dark:text-white leading-[0.95] tracking-tight uppercase"
            >
              {isFew ? 'Engineered Selections' : 'Performance Categories'}
            </motion.h2>
          </div>

          {/* Carousel Controls (Shown when scrolling horizontally) */}
          {!isFew && (
            <div className="flex items-center gap-2.5 self-start md:self-auto">
              <button
                type="button"
                onClick={() => scroll('left')}
                disabled={!canScrollLeft}
                aria-label="Scroll categories left"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-800 dark:text-zinc-200 hover:bg-zinc-950 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer"
              >
                <ChevronLeftIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => scroll('right')}
                disabled={!canScrollRight}
                aria-label="Scroll categories right"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full text-zinc-950 flex items-center justify-center shadow-md hover:opacity-90 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer"
                style={{ backgroundColor: primaryColor }}
              >
                <ChevronRightIcon className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>

        {/* Categories Horizontal Track / Grid */}
        <motion.div
          ref={scrollRef}
          onScroll={updateScrollButtons}
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className={
            isFew
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6 justify-items-center'
              : 'flex overflow-x-auto no-scrollbar gap-4 sm:gap-6 pb-4 snap-x snap-mandatory scroll-smooth'
          }
        >
          {categoriesToShow.map((cat, idx) => (
            <div
              key={cat.id || idx}
              className={isFew ? 'w-full flex justify-center' : 'snap-start'}
            >
              <CategoryCard cat={cat} index={idx} primaryColor={primaryColor} />
            </div>
          ))}
        </motion.div>

        {/* Sub-Departments Grid when Category Count is Compact (1-4) */}
        <AnimatePresence>
          {isFew && subcategoriesForGrid.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.4 }}
              className="mt-12 sm:mt-16 pt-10 sm:pt-12 border-t border-zinc-200/90 dark:border-zinc-800/90"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6 sm:mb-8">
                <div className="flex items-center gap-3">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: primaryColor }}
                  />
                  <h3 className="font-black text-xs sm:text-sm uppercase tracking-[0.2em] text-zinc-900 dark:text-white">
                    Technical Sub-Departments
                  </h3>
                </div>
                <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  {subcategoriesForGrid.length} Specialized Modules
                </span>
              </div>

              <motion.div
                variants={containerVariants}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.15 }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4"
              >
                {subcategoriesForGrid.map((sub, idx) => (
                  <SubcategoryTile
                    key={sub.id || idx}
                    sub={sub}
                    primaryColor={primaryColor}
                  />
                ))}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}