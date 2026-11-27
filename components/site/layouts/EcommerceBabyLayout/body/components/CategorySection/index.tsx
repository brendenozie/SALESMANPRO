'use client';

import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { motion, Variants, AnimatePresence, useScroll, useSpring } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { IStoreCategory, ISubcategory } from '@/types/typings';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SparklesIcon,
  ArrowRightIcon,
  Squares2X2Icon,
} from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/site/EditableElement';

/* -------------------------------------------------------------------------- */
/* Helpers & Nursery Pastel Themes                                            */
/* -------------------------------------------------------------------------- */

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
      cardBg: 'from-rose-50/90 via-white to-rose-50/40 dark:from-rose-950/30 dark:via-zinc-900 dark:to-zinc-900',
      pillBg: 'bg-rose-100/90 dark:bg-rose-900/50',
      accentText: 'text-rose-600 dark:text-rose-300',
      border: 'border-rose-200/60 dark:border-rose-800/40',
      aura: '#FDA4AF',
    },
    {
      cardBg: 'from-sky-50/90 via-white to-sky-50/40 dark:from-sky-950/30 dark:via-zinc-900 dark:to-zinc-900',
      pillBg: 'bg-sky-100/90 dark:bg-sky-900/50',
      accentText: 'text-sky-600 dark:text-sky-300',
      border: 'border-sky-200/60 dark:border-sky-800/40',
      aura: '#7DD3FC',
    },
    {
      cardBg: 'from-amber-50/90 via-white to-amber-50/40 dark:from-amber-950/30 dark:via-zinc-900 dark:to-zinc-900',
      pillBg: 'bg-amber-100/90 dark:bg-amber-900/50',
      accentText: 'text-amber-700 dark:text-amber-300',
      border: 'border-amber-200/60 dark:border-amber-800/40',
      aura: '#FCD34D',
    },
    {
      cardBg: 'from-emerald-50/90 via-white to-emerald-50/40 dark:from-emerald-950/30 dark:via-zinc-900 dark:to-zinc-900',
      pillBg: 'bg-emerald-100/90 dark:bg-emerald-900/50',
      accentText: 'text-emerald-700 dark:text-emerald-300',
      border: 'border-emerald-200/60 dark:border-emerald-800/40',
      aura: '#6EE7B7',
    },
    {
      cardBg: 'from-violet-50/90 via-white to-violet-50/40 dark:from-violet-950/30 dark:via-zinc-900 dark:to-zinc-900',
      pillBg: 'bg-violet-100/90 dark:bg-violet-900/50',
      accentText: 'text-violet-600 dark:text-violet-300',
      border: 'border-violet-200/60 dark:border-violet-800/40',
      aura: '#C4B5FD',
    },
  ];
  return themes[index % themes.length];
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.07, delayChildren: 0.05 },
  },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 24, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring', stiffness: 120, damping: 18 },
  },
};

/* -------------------------------------------------------------------------- */
/* Category Card                                                              */
/* -------------------------------------------------------------------------- */

function CategoryCard({
  cat,
  index,
  fullWidth = false,
}: {
  cat: IStoreCategory;
  index: number;
  fullWidth?: boolean;
}) {
  const theme = resolveCategoryTheme(index);
  const catSlug = safeSlug(cat.displayName || 'category');
  const categoryParam = cat.categoryId || cat.category?.id || catSlug;
  const imageUrl =
    cat.image ||
    cat.category?.image ||
    'https://images.unsplash.com/photo-1595113316349-9fa4ee24f884?auto=format&fit=crop&w=800&q=80';

  const subCount =
    cat.subcategories?.filter((s) => s.visible ?? true).length || 0;

  return (
    <motion.div
      variants={cardVariants}
      className={fullWidth ? 'w-full' : 'flex-shrink-0 w-[235px] sm:w-[265px] lg:w-[285px]'}
    >
      <Link
        href={`/babyecommerce/products?category=${categoryParam}`}
        className="group block h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-[2.25rem]"
      >
        <div
          className={`relative h-full rounded-[2.25rem] bg-gradient-to-b ${theme.cardBg} border ${theme.border} p-5 sm:p-6 transition-all duration-500 ease-out group-hover:-translate-y-2 group-hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.08)] dark:group-hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.45)] flex flex-col items-center text-center overflow-hidden`}
        >
          {/* Ambient Pastel Glow */}
          <div
            className="absolute top-12 left-1/2 -translate-x-1/2 w-36 h-36 rounded-full blur-3xl opacity-25 group-hover:opacity-45 group-hover:scale-125 transition-all duration-700 pointer-events-none"
            style={{ backgroundColor: theme.aura }}
          />

          {/* Top Metadata Pill */}
          <div className="w-full flex items-center justify-between mb-3 relative z-10">
            <span
              className={`text-[10px] font-extrabold uppercase tracking-[0.16em] px-3 py-1 rounded-full ${theme.pillBg} ${theme.accentText}`}
            >
              {subCount > 0 ? `${subCount} Collections` : 'Featured'}
            </span>
            <span className="w-8 h-8 rounded-full bg-white/80 dark:bg-zinc-800/80 border border-zinc-200/50 dark:border-zinc-700/60 flex items-center justify-center text-zinc-500 dark:text-zinc-300 group-hover:bg-zinc-900 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-zinc-900 transition-colors duration-300">
              <ArrowRightIcon className="w-3.5 h-3.5 -rotate-45 group-hover:rotate-0 transition-transform duration-300" />
            </span>
          </div>

          {/* Arched Studio Portrait Image */}
          <div className="relative w-36 h-40 sm:w-44 sm:h-48 my-2 rounded-t-full rounded-b-[1.75rem] overflow-hidden border-4 border-white dark:border-zinc-800 shadow-[0_14px_30px_rgba(0,0,0,0.08)] bg-white dark:bg-zinc-800 z-10">
            <Image
              decoding="async"
              src={imageUrl}
              alt={cat.displayName || 'Category'}
              fill
              sizes="(max-width: 639px) 144px, 176px"
              className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-110"
            />
          </div>

          {/* Category Title & Action Prompt */}
          <div className="w-full mt-4 pt-2 z-10">
            <EditableElement
              targetId={`home.categories.items.${index}.title`}
              componentKey="CategorySection"
              elementKey="title"
              label="Category Title"
            >
              <h3 className="font-serif italic font-bold text-xl sm:text-2xl text-zinc-900 dark:text-white leading-snug tracking-tight">
                {cat.displayName}
              </h3>
            </EditableElement>

            <div className="mt-2 flex items-center justify-center gap-1.5">
              <span
                className={`text-[11px] font-extrabold uppercase tracking-[0.18em] ${theme.accentText} opacity-80 group-hover:opacity-100 transition-opacity`}
              >
                Shop Collection
              </span>
              <ArrowRightIcon
                className={`w-3.5 h-3.5 ${theme.accentText} transition-transform duration-300 group-hover:translate-x-1`}
              />
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Subcategory Pill                                                           */
/* -------------------------------------------------------------------------- */

function SubcategoryPill({ sub, index }: { sub: ISubcategory; index: number }) {
  const theme = resolveCategoryTheme(index);
  return (
    <motion.div
      variants={cardVariants}
      whileHover={{ y: -3 }}
      className="h-full"
    >
      <Link
        href={`/babyecommerce/products?subcategory=${sub.slug || safeSlug(sub.name)}`}
        className="group block h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-2xl"
      >
        <div className="relative h-full bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 px-5 py-4 rounded-2xl shadow-2xs transition-all duration-300 hover:shadow-md hover:border-zinc-300 dark:hover:border-zinc-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: theme.aura }}
            />
            <span className="font-bold text-sm text-zinc-700 dark:text-zinc-200 group-hover:text-zinc-950 dark:group-hover:text-white transition-colors truncate">
              {sub.name}
            </span>
          </div>

          <div
            className={`w-8 h-8 rounded-xl ${theme.pillBg} flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:translate-x-0.5`}
          >
            <ArrowRightIcon className={`h-3.5 w-3.5 ${theme.accentText}`} />
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Categories Section                                                    */
/* -------------------------------------------------------------------------- */

export default function CategoriesSectionV5({
  StoreCategory,
  themeSettings,
}: {
  StoreCategory: IStoreCategory[];
  themeSettings: any;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const primaryColor = themeSettings?.primaryColor || '#FF8FA3';

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const { scrollXProgress } = useScroll({ container: scrollRef });
  const scaleX = useSpring(scrollXProgress, { stiffness: 180, damping: 28 });

  const categoriesToShow = useMemo(() => {
    return (StoreCategory ?? [])
      .filter((c) => c.visible ?? true)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [StoreCategory]);

  // Use a balanced responsive grid when <= 4 categories, carousel when > 4
  const isGridMode = categoriesToShow.length > 0 && categoriesToShow.length <= 4;

  const subcategoriesForGrid = useMemo(() => {
    const list: ISubcategory[] = [];
    categoriesToShow.forEach((cat) => {
      if (cat.subcategories) {
        list.push(...cat.subcategories.filter((s) => s.visible ?? true));
      }
    });
    return list.slice(0, 12);
  }, [categoriesToShow]);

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
  }, [updateScrollButtons, categoriesToShow.length]);

  const scroll = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    const offset = clientWidth * 0.72;
    scrollRef.current.scrollTo({
      left: direction === 'left' ? scrollLeft - offset : scrollLeft + offset,
      behavior: 'smooth',
    });
  };

  if (categoriesToShow.length === 0) return null;

  return (
    <section
      aria-label="Shop by Category"
      className="relative bg-[#FAF9F6] dark:bg-zinc-950 py-16 sm:py-24 lg:py-28 transition-colors duration-500 overflow-hidden"
    >
      {/* Decorative Ambient Nursery Gradients */}
      <div
        className="absolute top-0 right-0 w-[520px] h-[520px] rounded-full blur-[140px] -mr-40 -mt-40 opacity-20 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />
      <div className="absolute bottom-0 left-0 w-[460px] h-[460px] bg-sky-200 dark:bg-sky-900/25 rounded-full blur-[130px] -ml-40 -mb-40 opacity-20 pointer-events-none" />

      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 md:px-10 lg:px-12 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 sm:mb-14 gap-6">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 shadow-2xs mb-4"
            >
              <SparklesIcon className="h-4 w-4" style={{ color: primaryColor }} />
              <EditableElement
                targetId="home.categories.badge"
                componentKey="CategorySection"
                elementKey="badge"
                label="Category Section Badge"
                inline
              >
                <span className="font-extrabold text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-zinc-500 dark:text-zinc-400">
                  {isGridMode ? 'Handpicked Collections' : 'Curated for Tiny Dreamers'}
                </span>
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="home.categories.heading"
              componentKey="CategorySection"
              elementKey="heading"
              label="Category Section Heading"
            >
              <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black text-zinc-900 dark:text-white leading-[1.06] tracking-tight">
                {isGridMode ? (
                  <>
                    Pure Intent,{' '}
                    <span className="font-serif italic font-bold text-zinc-700 dark:text-zinc-200">
                      Simple Choices
                    </span>
                  </>
                ) : (
                  <>
                    Explore Our{' '}
                    <span className="font-serif italic font-bold text-zinc-700 dark:text-zinc-200">
                      Little Worlds
                    </span>
                  </>
                )}
              </h2>
            </EditableElement>
          </div>

          {/* Right Header Controls: Carousel Arrows or View All Link */}
          <div className="flex items-center gap-3 self-start md:self-end">
            <Link
              href="/babyecommerce/products"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-xs font-extrabold uppercase tracking-widest text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900 hover:text-white dark:hover:bg-white dark:hover:text-zinc-900 transition-colors shadow-2xs"
            >
              <Squares2X2Icon className="w-4 h-4" />
              <span>All Products</span>
            </Link>

            {!isGridMode && (
              <div className="hidden sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scroll('left')}
                  disabled={!canScrollLeft}
                  aria-label="Scroll Left"
                  className="w-12 h-12 rounded-2xl bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center hover:bg-zinc-950 dark:hover:bg-white hover:text-white dark:hover:text-zinc-950 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95 shadow-2xs cursor-pointer"
                >
                  <ChevronLeftIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => scroll('right')}
                  disabled={!canScrollRight}
                  aria-label="Scroll Right"
                  className="w-12 h-12 rounded-2xl text-white flex items-center justify-center hover:brightness-105 disabled:opacity-35 disabled:pointer-events-none transition-all active:scale-95 shadow-md cursor-pointer"
                  style={{
                    backgroundColor: primaryColor,
                    boxShadow: `0 10px 22px -6px ${primaryColor}66`,
                  }}
                >
                  <ChevronRightIcon className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Adaptive Showcase: Balanced Grid (<= 4 items) OR Smooth Carousel (> 4 items) */}
        {isGridMode ? (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              categoriesToShow.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
            } gap-5 sm:gap-6 lg:gap-8`}
          >
            {categoriesToShow.map((cat, idx) => (
              <CategoryCard key={cat.id || idx} cat={cat} index={idx} fullWidth />
            ))}
          </motion.div>
        ) : (
          <>
            <motion.div
              variants={containerVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.1 }}
              ref={scrollRef}
              onScroll={updateScrollButtons}
              className="flex overflow-x-auto scrollbar-hide gap-5 sm:gap-6 lg:gap-7 pb-6 -mx-4 px-4 sm:-mx-6 sm:px-6 snap-x snap-mandatory"
            >
              {categoriesToShow.map((cat, idx) => (
                <div key={cat.id || idx} className="snap-start">
                  <CategoryCard cat={cat} index={idx} />
                </div>
              ))}
            </motion.div>

            {/* Real Scroll-Linked Progress Bar */}
            <div className="mt-4 flex items-center justify-center">
              <div className="h-1.5 w-32 sm:w-44 bg-zinc-200/80 dark:bg-zinc-800 rounded-full overflow-hidden">
                <motion.div
                  style={{ scaleX, transformOrigin: '0% 50%', backgroundColor: primaryColor }}
                  className="h-full w-full rounded-full"
                />
              </div>
            </div>
          </>
        )}

        {/* Quick-Shop Subcategory Pill Directory */}
        <AnimatePresence>
          {subcategoriesForGrid.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="mt-14 sm:mt-20 pt-10 sm:pt-14 border-t border-zinc-200/70 dark:border-zinc-800/70"
            >
              <div className="flex items-center gap-4 mb-7 sm:mb-9">
                <span className="font-extrabold text-[11px] uppercase tracking-[0.25em] text-zinc-400 dark:text-zinc-500 whitespace-nowrap">
                  Quick Browse Essentials
                </span>
                <div className="h-px flex-1 bg-gradient-to-r from-zinc-200 dark:from-zinc-800 to-transparent" />
              </div>

              <motion.div
                variants={containerVariants}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4"
              >
                {subcategoriesForGrid.map((sub, idx) => (
                  <SubcategoryPill key={sub.id || idx} sub={sub} index={idx} />
                ))}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}