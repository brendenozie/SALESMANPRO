'use client';

import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { EditableElement } from '@/components/site/EditableElement';
import { motion, AnimatePresence, useScroll, useSpring } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { StoreForm, IStoreCategory, ISubcategory } from '@/types/typings';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SparklesIcon,
  ArrowRightIcon,
  Squares2X2Icon,
} from '@heroicons/react/24/outline';

function safeSlug(value?: string, fallback = 'category') {
  if (!value) return fallback;
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '');
}

function resolveCategoryTheme(index: number) {
  const themes = [
    {
      bg: 'from-amber-50/90 via-white to-orange-50/50 dark:from-amber-950/30 dark:via-stone-900 dark:to-stone-900',
      badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
      text: 'text-amber-700 dark:text-amber-300',
      border: 'border-amber-200/70 dark:border-amber-800/40',
      glow: '#FFB344',
    },
    {
      bg: 'from-violet-50/90 via-white to-purple-50/50 dark:from-violet-950/30 dark:via-stone-900 dark:to-stone-900',
      badge: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-300',
      text: 'text-violet-700 dark:text-violet-300',
      border: 'border-violet-200/70 dark:border-violet-800/40',
      glow: '#9575CD',
    },
    {
      bg: 'from-sky-50/90 via-white to-cyan-50/50 dark:from-sky-950/30 dark:via-stone-900 dark:to-stone-900',
      badge: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300',
      text: 'text-sky-700 dark:text-sky-300',
      border: 'border-sky-200/70 dark:border-sky-800/40',
      glow: '#38BDF8',
    },
    {
      bg: 'from-rose-50/90 via-white to-pink-50/50 dark:from-rose-950/30 dark:via-stone-900 dark:to-stone-900',
      badge: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300',
      text: 'text-rose-700 dark:text-rose-300',
      border: 'border-rose-200/70 dark:border-rose-800/40',
      glow: '#FB7185',
    },
  ];
  return themes[index % themes.length];
}

/* -------------------------------------------------------------------------- */
/* Subcategory Pill                                                           */
/* -------------------------------------------------------------------------- */

function SubcategoryPill({ sub, index }: { sub: ISubcategory; index: number }) {
  const theme = resolveCategoryTheme(index);
  const subSlug = sub.slug || safeSlug(sub.name);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.04, 0.32) }}
    >
      <Link
        href={`/petsecommerce/products?subcategory=${subSlug}`}
        className="group block h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 rounded-2xl"
      >
        <div className="relative h-full bg-white dark:bg-stone-900 border border-stone-200/75 dark:border-stone-800 px-5 py-4 rounded-2xl shadow-2xs transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 hover:border-stone-300 dark:hover:border-stone-700 flex items-center justify-between gap-3 overflow-hidden">
          <div className="flex items-center gap-3 min-w-0 relative z-10">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: theme.glow }}
            />
            <span className="font-bold text-sm text-stone-800 dark:text-stone-100 group-hover:text-stone-950 dark:group-hover:text-white transition-colors truncate">
              {sub.name}
            </span>
          </div>

          <div
            className={`relative z-10 w-8 h-8 rounded-xl ${theme.badge} flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:translate-x-0.5`}
          >
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Category Card                                                              */
/* -------------------------------------------------------------------------- */

function CategoryCard({
  cat,
  index,
  expanded = false,
}: {
  cat: IStoreCategory;
  index: number;
  expanded?: boolean;
}) {
  const theme = resolveCategoryTheme(index);
  const title = cat.displayName || cat.category?.name || 'Pet Collection';
  const slug = safeSlug(
    cat.category?.id || cat.categoryId || cat.displayName || cat.category?.name
  );
  const imgSrc =
    (cat as any).image ||
    cat.category?.image ||
    'https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&w=800&q=80';

  const subCount =
    cat.subcategories?.filter((s) => s.visible ?? true).length || 0;

  return (
    <Link
      href={`/petsecommerce/products?category=${slug}`}
      className={`group block focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 rounded-[2.25rem] ${
        expanded ? 'w-full' : 'flex-shrink-0 w-[250px] sm:w-[280px] lg:w-[300px]'
      }`}
    >
      <div
        className={`relative h-full rounded-[2.25rem] bg-gradient-to-b ${theme.bg} border ${theme.border} p-5 sm:p-6 transition-all duration-500 hover:-translate-y-2 hover:shadow-[0_24px_48px_-14px_rgba(0,0,0,0.1)] dark:hover:shadow-[0_24px_48px_-14px_rgba(0,0,0,0.5)] flex flex-col items-center text-center overflow-hidden`}
      >
        {/* Ambient Glow */}
        <div
          className="absolute -top-10 left-1/2 -translate-x-1/2 w-40 h-40 rounded-full blur-3xl opacity-20 group-hover:opacity-35 transition-opacity duration-500 pointer-events-none"
          style={{ backgroundColor: theme.glow }}
        />

        {/* Top Bar */}
        <div className="w-full flex items-center justify-between mb-4 relative z-10">
          <span
            className={`text-[10px] font-extrabold uppercase tracking-[0.16em] px-3 py-1 rounded-full ${theme.badge}`}
          >
            {subCount > 0 ? `${subCount} Collections` : 'Curated'}
          </span>

          <span className="w-8 h-8 rounded-full bg-white/85 dark:bg-stone-800/90 border border-stone-200/60 dark:border-stone-700 flex items-center justify-center text-stone-600 dark:text-stone-300 group-hover:bg-stone-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-stone-900 transition-colors">
            <ArrowRightIcon className="w-3.5 h-3.5 -rotate-45 group-hover:rotate-0 transition-transform duration-300" />
          </span>
        </div>

        {/* Arched Studio Image */}
        <div className="relative w-40 h-44 sm:w-44 sm:h-48 my-1 rounded-t-full rounded-b-[1.75rem] overflow-hidden border-4 border-white dark:border-stone-800 shadow-lg bg-stone-100 dark:bg-stone-800 z-10">
          <Image
            decoding="async"
            src={imgSrc}
            alt={title}
            fill
            sizes="(max-width: 639px) 160px, 192px"
            className="object-cover object-center transition-transform duration-700 group-hover:scale-108"
          />
        </div>

        {/* Title & CTA Prompt */}
        <div className="w-full mt-4 pt-2 relative z-10">
          <h3 className="font-serif italic font-bold text-2xl text-stone-900 dark:text-white tracking-tight leading-snug">
            {title}
          </h3>

          <div className="mt-2 inline-flex items-center gap-1.5">
            <span
              className={`text-[11px] font-extrabold uppercase tracking-[0.18em] ${theme.text}`}
            >
              Explore Picks
            </span>
            <ArrowRightIcon
              className={`w-3.5 h-3.5 ${theme.text} transition-transform duration-300 group-hover:translate-x-1`}
            />
          </div>
        </div>
      </div>
    </Link>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Section                                                               */
/* -------------------------------------------------------------------------- */

export default function CategoriesSection({
  store,
}: {
  store: StoreForm | null;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const primaryColor = store?.themeSettings?.primaryColor || '#FFB344';

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [selectedFilterCatId, setSelectedFilterCatId] = useState<string>('all');

  const { scrollXProgress } = useScroll({ container: scrollRef });
  const scaleX = useSpring(scrollXProgress, { stiffness: 180, damping: 28 });

  const categoriesToShow = useMemo(() => {
    return (store?.StoreCategory ?? [])
      .filter((c) => c.visible ?? true)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [store]);

  const isFew = categoriesToShow.length > 0 && categoriesToShow.length <= 2;

  const subcategoriesForGrid = useMemo(() => {
    if (!isFew) return [];
    const targetCats =
      selectedFilterCatId === 'all'
        ? categoriesToShow
        : categoriesToShow.filter(
            (c, i) => (c.id || String(i)) === selectedFilterCatId
          );

    const list: ISubcategory[] = [];
    targetCats.forEach((cat) => {
      if (cat.subcategories) {
        list.push(...cat.subcategories.filter((s) => s.visible ?? true));
      }
    });
    return list.slice(0, 12);
  }, [categoriesToShow, isFew, selectedFilterCatId]);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState, categoriesToShow.length]);

  const scroll = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    const step = clientWidth * 0.72;
    scrollRef.current.scrollTo({
      left: direction === 'left' ? scrollLeft - step : scrollLeft + step,
      behavior: 'smooth',
    });
  };

  if (categoriesToShow.length === 0) return null;

  return (
    <section
      aria-label="Shop by Pet Category"
      className="relative bg-[#FDFCFB] dark:bg-stone-950 py-16 sm:py-24 lg:py-28 transition-colors duration-500 overflow-hidden"
    >
      {/* Ambient Soft Glows */}
      <div
        className="absolute -top-24 -right-24 w-[420px] h-[420px] rounded-full blur-[130px] opacity-15 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />
      <div className="absolute -bottom-24 -left-24 w-[380px] h-[380px] bg-violet-300 dark:bg-violet-900/25 rounded-full blur-[130px] opacity-15 pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 sm:mb-14 gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 shadow-2xs mb-4">
              <SparklesIcon className="h-4 w-4 shrink-0" style={{ color: primaryColor }} />
              <EditableElement
                targetId="home.categories.badge"
                componentKey="CategorySection"
                elementKey="badge"
                label="CategorySection Badge"
                inline
              >
                <span className="font-extrabold text-[10px] sm:text-xs uppercase tracking-[0.22em] text-stone-500 dark:text-stone-400">
                  {isFew ? 'Curated Essentials' : 'Browse by Species'}
                </span>
              </EditableElement>
            </div>

            <EditableElement
              targetId="home.categories.title"
              componentKey="CategorySection"
              elementKey="title"
              label="CategorySection Title"
            >
              <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black text-stone-900 dark:text-white leading-[1.05] tracking-tight">
                {isFew ? (
                  <>
                    Tailored Just{' '}
                    <span className="font-serif italic font-bold text-stone-700 dark:text-stone-200">
                      For Them
                    </span>
                  </>
                ) : (
                  <>
                    Explore Our{' '}
                    <span className="font-serif italic font-bold text-stone-700 dark:text-stone-200">
                      Little Worlds
                    </span>
                  </>
                )}
              </h2>
            </EditableElement>
          </div>

          {/* Right Controls: All Products + Carousel Arrows */}
          <div className="flex items-center gap-3 self-start md:self-end">
            <Link
              href="/petsecommerce/products"
              className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 text-xs font-extrabold uppercase tracking-wider text-stone-700 dark:text-stone-200 hover:bg-stone-900 hover:text-white dark:hover:bg-white dark:hover:text-stone-900 transition-colors shadow-2xs"
            >
              <Squares2X2Icon className="w-4 h-4" />
              <span>All Pet Gear</span>
            </Link>

            {!isFew && (
              <div className="hidden sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scroll('left')}
                  disabled={!canScrollLeft}
                  aria-label="Scroll categories left"
                  className="w-12 h-12 rounded-2xl bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 border border-stone-200/80 dark:border-stone-800 flex items-center justify-center shadow-2xs hover:bg-stone-900 hover:text-white dark:hover:bg-white dark:hover:text-stone-900 disabled:opacity-35 disabled:pointer-events-none transition-all cursor-pointer"
                >
                  <ChevronLeftIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => scroll('right')}
                  disabled={!canScrollRight}
                  aria-label="Scroll categories right"
                  style={{ backgroundColor: primaryColor }}
                  className="w-12 h-12 rounded-2xl text-stone-950 font-bold flex items-center justify-center shadow-md hover:brightness-105 disabled:opacity-35 disabled:pointer-events-none transition-all cursor-pointer"
                >
                  <ChevronRightIcon className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Adaptive Layout: Centered Grid (<= 2) OR Smooth Carousel (> 2) */}
        {isFew ? (
          <div
            className={`grid gap-6 sm:gap-8 mx-auto ${
              categoriesToShow.length === 1
                ? 'grid-cols-1 max-w-sm'
                : 'grid-cols-1 sm:grid-cols-2 max-w-4xl'
            }`}
          >
            {categoriesToShow.map((cat, idx) => (
              <CategoryCard key={cat.id || idx} cat={cat} index={idx} expanded />
            ))}
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              onScroll={updateScrollState}
              className="flex overflow-x-auto scrollbar-hide gap-5 sm:gap-7 pb-5 -mx-4 px-4 sm:-mx-6 sm:px-6 snap-x snap-mandatory"
            >
              {categoriesToShow.map((cat, idx) => (
                <div key={cat.id || idx} className="snap-start">
                  <CategoryCard cat={cat} index={idx} />
                </div>
              ))}
            </div>

            {/* Scroll Progress Indicator */}
            <div className="mt-3 flex justify-center">
              <div className="h-1.5 w-32 sm:w-44 bg-stone-200/80 dark:bg-stone-800 rounded-full overflow-hidden">
                <motion.div
                  style={{
                    scaleX,
                    transformOrigin: '0% 50%',
                    backgroundColor: primaryColor,
                  }}
                  className="h-full w-full rounded-full"
                />
              </div>
            </div>
          </>
        )}

        {/* Subcategory Quick-Browse Grid with Interactive Category Filter */}
        <AnimatePresence>
          {isFew && subcategoriesForGrid.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.45 }}
              className="mt-14 sm:mt-20 pt-10 sm:pt-14 border-t border-stone-200/70 dark:border-stone-800"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                <div className="flex items-center gap-4 flex-1">
                  <span className="font-extrabold text-[11px] uppercase tracking-[0.24em] text-stone-400 dark:text-stone-500 whitespace-nowrap">
                    Specific Collections
                  </span>
                  <div className="h-px flex-1 bg-gradient-to-r from-stone-200 dark:from-stone-800 to-transparent" />
                </div>

                {categoriesToShow.length > 1 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setSelectedFilterCatId('all')}
                      className={`px-3.5 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${
                        selectedFilterCatId === 'all'
                          ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900'
                          : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200/80 dark:border-stone-800'
                      }`}
                    >
                      All
                    </button>
                    {categoriesToShow.map((c, i) => {
                      const cid = c.id || String(i);
                      const active = selectedFilterCatId === cid;
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => setSelectedFilterCatId(cid)}
                          className={`px-3.5 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${
                            active
                              ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900'
                              : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border border-stone-200/80 dark:border-stone-800'
                          }`}
                        >
                          {c.displayName || c.category?.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {subcategoriesForGrid.map((sub, idx) => (
                  <SubcategoryPill key={sub.id || idx} sub={sub} index={idx} />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}