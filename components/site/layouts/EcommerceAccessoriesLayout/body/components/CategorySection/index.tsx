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
  Cog6ToothIcon,
  FunnelIcon,
  SparklesIcon
} from '@heroicons/react/24/solid';

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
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
    transition: { staggerChildren: 0.06, delayChildren: 0.05 }
  }
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 150, damping: 22 }
  }
};

/* -------------------------------------------------------------------------- */
/* Subcomponents                                                              */
/* -------------------------------------------------------------------------- */

function CategoryCard({
  cat,
  index,
  primaryColor,
  isGridMode
}: {
  cat: IStoreCategory;
  index: number;
  primaryColor: string;
  isGridMode: boolean;
}) {
  const catSlug = safeSlug(cat.displayName || 'category');
  const categoryId = cat.categoryId || cat.category?.id || catSlug;
  const categoryHref = `/automotiveecommerce/products?category=${encodeURIComponent(
    String(categoryId)
  )}`;
  const imageSrc = getCategoryImage(cat);

  const visibleSubs = useMemo(
    () => (cat.subcategories ?? []).filter((s) => s.visible ?? true),
    [cat.subcategories]
  );

  return (
    <motion.article
      variants={cardVariants}
      className={`group relative flex flex-col rounded-2xl sm:rounded-3xl bg-zinc-50/90 dark:bg-zinc-900/90 border border-zinc-200/90 dark:border-zinc-800/90 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-2xl hover:shadow-zinc-950/10 dark:hover:shadow-black/60 overflow-hidden ${isGridMode
          ? 'w-full h-full'
          : 'flex-shrink-0 w-[265px] sm:w-[295px] md:w-[315px] lg:w-[335px] snap-start'
        }`}
    >
      {/* Hover Accent Border Glow */}
      <div
        className="absolute inset-0 rounded-2xl sm:rounded-3xl border-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none z-30"
        style={{ borderColor: primaryColor }}
      />

      {/* Subtle Blueprint Grid on Hover */}
      <div
        className="absolute inset-0 opacity-0 group-hover:opacity-[0.06] dark:group-hover:opacity-[0.11] transition-opacity duration-500 pointer-events-none z-10"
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

      {/* Primary Clickable Surface */}
      <Link
        href={categoryHref}
        className="relative z-20 flex-1 flex flex-col justify-between focus:outline-none"
      >
        {/* Top Bar: Index + Subcategory Count */}
        <div className="flex items-center justify-between px-4 pt-4 sm:px-5 sm:pt-5">
          <span className="font-mono text-[11px] font-black tracking-wider px-2.5 py-1 rounded-md bg-white/90 dark:bg-zinc-950/90 backdrop-blur-sm border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
            <span style={{ color: primaryColor }}>
              {String(index + 1).padStart(2, '0')}
            </span>{' '}
            / DIV
          </span>

          {visibleSubs.length > 0 && (
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-600 dark:text-zinc-300 bg-zinc-200/70 dark:bg-zinc-800/80 px-2.5 py-1 rounded-full">
              {visibleSubs.length} {visibleSubs.length === 1 ? 'Spec' : 'Specs'}
            </span>
          )}
        </div>

        {/* Center Stage: Image or Precision Monogram Fallback */}
        <div className="flex-1 flex items-center justify-center px-5 py-4 sm:px-6 sm:py-5">
          {imageSrc ? (
            <div className="relative w-full aspect-[16/11] rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-800 transition-transform duration-500 group-hover:scale-[1.04]">
              <img
                src={imageSrc}
                alt={cat.displayName || 'Automotive Category'}
                className="w-full h-full object-cover"
                loading="lazy"
              />
            </div>
          ) : (
            <div className="relative w-full aspect-[16/11] rounded-xl bg-gradient-to-br from-zinc-100 via-zinc-100/70 to-zinc-200/80 dark:from-zinc-800/80 dark:via-zinc-900 dark:to-zinc-950 border border-zinc-200/90 dark:border-zinc-800 flex flex-col items-center justify-center shadow-inner overflow-hidden">
              <div
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/80 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-700/70 flex flex-col items-center justify-center shadow-sm transition-transform duration-500 group-hover:scale-105"
              >
                <Cog6ToothIcon
                  className="w-5 h-5 mb-1 opacity-60 group-hover:rotate-45 transition-transform duration-500"
                  style={{ color: primaryColor }}
                />
                <span className="font-black text-xl sm:text-2xl tracking-tight text-zinc-900 dark:text-zinc-100 uppercase">
                  {(cat.displayName || 'PT')
                    .split(' ')
                    .map((w) => w[0])
                    .join('')
                    .slice(0, 2)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Title & Status Row */}
        <div className="px-4 sm:px-5 pb-3">
          <h3 className="font-black tracking-tight text-lg sm:text-xl uppercase leading-snug text-zinc-950 dark:text-white group-hover:opacity-90 transition-opacity line-clamp-1">
            {cat.displayName}
          </h3>

          <div className="mt-2.5 pt-2.5 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: primaryColor }}
              />
              Ready to Ship
            </span>

            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-zinc-800 dark:text-zinc-200">
              Explore
              <ArrowUpRightIcon
                className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                style={{ color: primaryColor }}
              />
            </span>
          </div>
        </div>
      </Link>

      {/* Quick Subcategory Pills (Interactive Direct Deep-Links) */}
      {visibleSubs.length > 0 && (
        <div className="relative z-20 px-4 sm:px-5 pb-4 pt-1 flex flex-wrap gap-1.5">
          {visibleSubs.slice(0, 3).map((sub, sIdx) => (
            <Link
              key={sub.id || sIdx}
              href={`/automotiveecommerce/products?subcategory=${encodeURIComponent(
                sub.slug || sub.name
              )}`}
              className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200/90 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-900 dark:hover:border-white hover:text-zinc-950 dark:hover:text-white transition-colors truncate max-w-[135px]"
            >
              {sub.name}
            </Link>
          ))}
          {visibleSubs.length > 3 && (
            <Link
              href={categoryHref}
              className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-1 rounded-md bg-zinc-200/70 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:opacity-80 transition-opacity"
            >
              +{visibleSubs.length - 3}
            </Link>
          )}
        </div>
      )}
    </motion.article>
  );
}

function SubcategoryTile({
  sub,
  parentName,
  primaryColor
}: {
  sub: ISubcategory;
  parentName?: string;
  primaryColor: string;
}) {
  return (
    <motion.div variants={cardVariants} layout>
      <Link
        href={`/automotiveecommerce/products?subcategory=${encodeURIComponent(
          sub.slug || sub.name
        )}`}
        className="block h-full focus:outline-none"
      >
        <div className="group h-full flex items-center justify-between gap-3 rounded-xl bg-zinc-50/90 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800/90 px-4 py-3.5 sm:px-5 sm:py-4 hover:bg-white dark:hover:bg-zinc-900 hover:border-zinc-400 dark:hover:border-zinc-700 hover:shadow-md transition-all duration-200">
          <div className="flex flex-col min-w-0">
            <span
              className="text-[9px] font-black uppercase tracking-[0.2em] mb-0.5 truncate"
              style={{ color: primaryColor }}
            >
              {parentName || 'Sub-Assembly'}
            </span>
            <span className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 uppercase tracking-tight truncate">
              {sub.name}
            </span>
          </div>

          <div className="w-8 h-8 sm:w-9 sm:h-9 flex-shrink-0 rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-950 flex items-center justify-center transition-all duration-200 group-hover:scale-105">
            <ArrowUpRightIcon
              className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 transition-colors"
              style={{ color: undefined }}
            />
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Section                                                               */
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
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeSubFilter, setActiveSubFilter] = useState<string>('ALL');

  const categoriesToShow = useMemo(() => {
    return (store?.StoreCategory ?? [])
      .filter((c) => c.visible ?? true)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [store]);

  const isCompactCatalog = categoriesToShow.length > 0 && categoriesToShow.length <= 4;

  // Responsive grid columns when catalog has 1–4 categories
  const compactGridClass = useMemo(() => {
    const count = categoriesToShow.length;
    if (count === 1) return 'grid-cols-1 max-w-md mx-auto';
    if (count === 2) return 'grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto';
    if (count === 3) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
    return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
  }, [categoriesToShow.length]);

  // Flatten subcategories with parent metadata for interactive filtering
  const allSubcategories = useMemo(() => {
    const list: Array<{ sub: ISubcategory; parentId: string; parentName: string }> = [];
    categoriesToShow.forEach((cat, idx) => {
      const pId = String(cat.id || cat.categoryId || idx);
      if (cat.subcategories) {
        cat.subcategories
          .filter((s) => s.visible ?? true)
          .forEach((sub) => {
            list.push({
              sub,
              parentId: pId,
              parentName: cat.displayName || 'Division'
            });
          });
      }
    });
    return list;
  }, [categoriesToShow]);

  const filteredSubcategories = useMemo(() => {
    const base =
      activeSubFilter === 'ALL'
        ? allSubcategories
        : allSubcategories.filter((item) => item.parentId === activeSubFilter);
    return base.slice(0, 12);
  }, [allSubcategories, activeSubFilter]);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(maxScroll > 8 && el.scrollLeft < maxScroll - 8);
    setScrollProgress(maxScroll > 0 ? Math.min(100, Math.max(0, (el.scrollLeft / maxScroll) * 100)) : 100);
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState, categoriesToShow]);

  const scroll = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(300, Math.round(el.clientWidth * 0.72));
    const target = direction === 'left' ? el.scrollLeft - step : el.scrollLeft + step;
    el.scrollTo({ left: target, behavior: 'smooth' });
  };

  if (categoriesToShow.length === 0) return null;

  return (
    <section
      style={{ '--cat-accent': primaryColor } as React.CSSProperties}
      className="relative bg-white dark:bg-[#09090b] py-12 sm:py-16 lg:py-24 transition-colors duration-300 overflow-hidden"
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px'
        }}
      />

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 sm:mb-12 gap-6">
          <div className="max-w-3xl">
            <EditableElement
              targetId="home.categories.badge"
              componentKey="CategorySection"
              elementKey="badge"
              label="CategorySection Badge"
              inline
            >
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 mb-3.5"
              >
                <Square3Stack3DIcon className="h-4 w-4" style={{ color: primaryColor }} />
                <span className="font-mono text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
                  Parts Catalog · {categoriesToShow.length}{' '}
                  {categoriesToShow.length === 1 ? 'Division' : 'Divisions'}
                </span>
              </motion.div>
            </EditableElement>

            <EditableElement
              targetId="home.categories.title"
              componentKey="CategorySection"
              elementKey="title"
              label="CategorySection Title"
            >
              <motion.h2
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ delay: 0.06 }}
                className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white leading-[0.96] tracking-tight uppercase"
              >
                {isCompactCatalog ? 'Engineered Divisions' : 'Performance Categories'}
              </motion.h2>
            </EditableElement>
          </div>

          {/* Right Controls: View All Link + Carousel Nav */}
          <div className="flex items-center justify-between sm:justify-end gap-3">
            <Link
              href="/automotiveecommerce/products"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 text-xs font-extrabold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 hover:border-zinc-950 dark:hover:border-white transition-colors"
            >
              <span>Full Catalog</span>
              <ArrowUpRightIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
            </Link>

            {!isCompactCatalog && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scroll('left')}
                  disabled={!canScrollLeft}
                  aria-label="Scroll categories left"
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-800 dark:text-zinc-200 hover:bg-zinc-950 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer"
                >
                  <ChevronLeftIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => scroll('right')}
                  disabled={!canScrollRight}
                  aria-label="Scroll categories right"
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full text-zinc-950 flex items-center justify-center shadow-md hover:opacity-90 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95 cursor-pointer"
                  style={{ backgroundColor: primaryColor }}
                >
                  <ChevronRightIcon className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Categories Grid or Horizontal Track */}
        <motion.div
          ref={scrollRef}
          onScroll={updateScrollState}
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.1 }}
          className={
            isCompactCatalog
              ? `grid ${compactGridClass} gap-4 sm:gap-6`
              : 'flex overflow-x-auto no-scrollbar gap-4 sm:gap-6 pb-4 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x snap-mandatory scroll-smooth'
          }
        >
          {categoriesToShow.map((cat, idx) => (
            <CategoryCard
              key={cat.id || idx}
              cat={cat}
              index={idx}
              primaryColor={primaryColor}
              isGridMode={isCompactCatalog}
            />
          ))}
        </motion.div>

        {/* Horizontal Scroll Progress Bar (Multi-category carousel mode) */}
        {!isCompactCatalog && (
          <div className="mt-4 flex items-center justify-between gap-4">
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
              Swipe to explore →
            </span>
          </div>
        )}

        {/* Interactive Sub-Departments Explorer (Shown whenever subcategories exist) */}
        {allSubcategories.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.4 }}
            className="mt-12 sm:mt-16 pt-8 sm:pt-12 border-t border-zinc-200/90 dark:border-zinc-800/90"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 sm:mb-8">
              <div className="flex items-center gap-2.5">
                <SparklesIcon className="w-4 h-4" style={{ color: primaryColor }} />
                <h3 className="font-black text-xs sm:text-sm uppercase tracking-[0.2em] text-zinc-900 dark:text-white">
                  Technical Sub-Assemblies
                </h3>
                <span className="font-mono text-xs text-zinc-400 dark:text-zinc-500">
                  ({filteredSubcategories.length})
                </span>
              </div>

              {/* Interactive Division Filter Pills */}
              {categoriesToShow.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400 mr-1 flex-shrink-0">
                    <FunnelIcon className="w-3 h-3" />
                    Filter:
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveSubFilter('ALL')}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider transition-all flex-shrink-0 cursor-pointer ${activeSubFilter === 'ALL'
                        ? 'text-zinc-950 shadow-sm'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                      }`}
                    style={
                      activeSubFilter === 'ALL' ? { backgroundColor: primaryColor } : undefined
                    }
                  >
                    All ({allSubcategories.length})
                  </button>

                  {categoriesToShow.map((cat, idx) => {
                    const pId = String(cat.id || cat.categoryId || idx);
                    const count = allSubcategories.filter((s) => s.parentId === pId).length;
                    if (count === 0) return null;
                    const isSelected = activeSubFilter === pId;

                    return (
                      <button
                        key={pId}
                        type="button"
                        onClick={() => setActiveSubFilter(pId)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider transition-all flex-shrink-0 cursor-pointer ${isSelected
                            ? 'text-zinc-950 shadow-sm'
                            : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                          }`}
                        style={isSelected ? { backgroundColor: primaryColor } : undefined}
                      >
                        {cat.displayName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <motion.div
              layout
              variants={containerVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.1 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4"
            >
              <AnimatePresence mode="popLayout">
                {filteredSubcategories.map((item, idx) => (
                  <SubcategoryTile
                    key={item.sub.id || `${item.parentId}-${idx}`}
                    sub={item.sub}
                    parentName={item.parentName}
                    primaryColor={primaryColor}
                  />
                ))}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </div>
    </section>
  );
}