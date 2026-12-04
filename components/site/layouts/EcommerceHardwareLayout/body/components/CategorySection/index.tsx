'use client';

import React, { useMemo, useRef } from 'react';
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
    transition: { staggerChildren: 0.06, delayChildren: 0.05 },
  },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 140, damping: 22 },
  },
};

function CategoryCard({
  cat,
  index,
  primaryColor,
}: {
  cat: IStoreCategory;
  index: number;
  primaryColor: string;
}) {
  const catSlug = safeSlug(cat.displayName || 'category');
  const imageUrl =
    cat.image ||
    cat.category?.image ||
    'https://images.unsplash.com/photo-1581244276891-6bc618f3a697';
  const categoryHref = `/hardwareecommerce/products?category=${cat.categoryId || cat.category?.id || catSlug
    }`;

  return (
    <motion.div
      variants={cardVariants}
      className="flex-shrink-0 snap-start w-[74vw] sm:w-[270px] md:w-[290px] lg:w-[310px]"
    >
      <Link
        href={categoryHref}
        className="group relative flex flex-col h-full aspect-[4/5] rounded-2xl sm:rounded-3xl bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200/90 dark:border-zinc-800/90 overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-xl dark:hover:shadow-2xl"
      >
        {/* Subtle Blueprint Hover Grid */}
        <div
          className="absolute inset-0 opacity-0 group-hover:opacity-[0.07] dark:group-hover:opacity-[0.12] transition-opacity duration-500 pointer-events-none"
          style={{
            backgroundImage: `linear-gradient(${primaryColor} 1px, transparent 1px), linear-gradient(90deg, ${primaryColor} 1px, transparent 1px)`,
            backgroundSize: '22px 22px',
          }}
        />

        {/* Top Bar: Index Code + Quick Arrow */}
        <div className="relative z-20 flex items-center justify-between px-5 pt-5 sm:px-6 sm:pt-6">
          <EditableElement
            targetId="home.categories.badge"
            componentKey="CategorySection"
            elementKey="badge"
            label="CategorySection Badge"
            inline
          >
            <span
              className="font-mono text-[11px] font-bold tracking-widest uppercase transition-colors duration-300"
              style={{ color: primaryColor }}
            >
              {String(index + 1).padStart(2, '0')} // CAT
            </span>
          </EditableElement>

          <span className="w-8 h-8 rounded-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-600 dark:text-zinc-300 group-hover:text-white transition-all duration-300 group-hover:scale-105 group-hover:border-transparent"
            style={{
              backgroundColor: undefined,
            }}
          >
            <ArrowUpRightIcon className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>

        {/* Product Visual Bay */}
        <div className="relative flex-1 w-full px-6 py-4 sm:px-8 sm:py-5 flex items-center justify-center">
          <div className="relative w-full h-full max-h-[190px] sm:max-h-[220px] transition-transform duration-500 ease-out group-hover:scale-105">
            <Image
              decoding="async"
              src={imageUrl}
              alt={cat.displayName || 'Hardware Category'}
              fill
              sizes="(max-width: 640px) 74vw, (max-width: 1024px) 290px, 310px"
              className="object-contain drop-shadow-[0_14px_22px_rgba(0,0,0,0.12)] dark:drop-shadow-[0_20px_30px_rgba(0,0,0,0.5)]"
            />
          </div>
        </div>

        {/* Bottom Info Panel */}
        <div className="relative z-20 px-5 pb-5 pt-3 sm:px-6 sm:pb-6 bg-white/90 dark:bg-zinc-950/75 backdrop-blur-sm border-t border-zinc-200/70 dark:border-zinc-800/80">
          <EditableElement
            targetId="home.categories.title"
            componentKey="CategorySection"
            elementKey="title"
            label="CategorySection Title"
          >
            <h3 className="font-black tracking-tight text-lg sm:text-xl text-zinc-900 dark:text-white uppercase leading-snug line-clamp-1">
              {cat.displayName}
            </h3>
          </EditableElement>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: primaryColor }}
              />
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                Inventory Ready
              </span>
            </div>

            {cat.subcategories && cat.subcategories.length > 0 && (
              <span className="text-[10px] font-mono font-semibold text-zinc-400 dark:text-zinc-500">
                {cat.subcategories.length} lines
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
  return (
    <motion.div variants={cardVariants}>
      <Link
        href={`/hardwareecommerce/products?subcategory=${sub.slug || sub.name}`}
        className="group flex items-center justify-between gap-3 rounded-xl sm:rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800/90 px-4 py-3.5 sm:px-5 sm:py-4 transition-all duration-200 hover:bg-white dark:hover:bg-zinc-900 hover:shadow-md"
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

        <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 flex items-center justify-center flex-shrink-0 text-zinc-500 dark:text-zinc-400 group-hover:text-white transition-colors">
          <ArrowUpRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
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

  const scroll = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    const step = Math.max(280, clientWidth * 0.65);
    const target =
      direction === 'left' ? scrollLeft - step : scrollLeft + step;
    scrollRef.current.scrollTo({ left: target, behavior: 'smooth' });
  };

  if (categoriesToShow.length === 0) return null;

  return (
    <section className="w-full bg-white dark:bg-[#09090b] py-14 sm:py-20 lg:py-24 transition-colors duration-300">
      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-8 sm:mb-12 lg:mb-14">
          <div className="max-w-3xl">
            <motion.div
              initial={{ opacity: 0, x: -12 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 'some' }}
              className="inline-flex items-center gap-2.5 mb-2.5 sm:mb-3"
            >
              <Square3Stack3DIcon
                className="h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0"
                style={{ color: primaryColor }}
              />
              <span className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.28em] text-zinc-500 dark:text-zinc-400">
                Departmental Catalog
              </span>
            </motion.div>

            <h2 className="text-[clamp(2.1rem,5.5vw,4.75rem)] font-black text-zinc-900 dark:text-white leading-[0.95] tracking-tight uppercase">
              {isFew ? (
                <>
                  Engineered
                  <span className="block">Selections</span>
                </>
              ) : (
                <>
                  Industrial
                  <span className="block">Solutions</span>
                </>
              )}
            </h2>
          </div>

          {/* Scroll Controls (Desktop / Tablet Quick Jump) */}
          {!isFew && categoriesToShow.length > 1 && (
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => scroll('left')}
                aria-label="Scroll categories left"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 flex items-center justify-center hover:bg-zinc-900 dark:hover:bg-white hover:text-white dark:hover:text-zinc-950 transition-all active:scale-95"
              >
                <ChevronLeftIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => scroll('right')}
                aria-label="Scroll categories right"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl text-white flex items-center justify-center shadow-sm hover:opacity-90 transition-all active:scale-95"
                style={{ backgroundColor: primaryColor }}
              >
                <ChevronRightIcon className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>

        {/* Horizontal Snap Strip (or Balanced Grid when <= 4 categories on wide screens) */}
        <motion.div
          ref={scrollRef}
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 'some' }}
          className={`flex gap-4 sm:gap-5 lg:gap-6 overflow-x-auto snap-x snap-mandatory pb-4 scrollbar-none ${isFew ? 'xl:grid xl:grid-cols-4 xl:overflow-visible' : ''
            }`}
        >
          {categoriesToShow.map((cat, idx) => (
            <CategoryCard
              key={cat.id || idx}
              cat={cat}
              index={idx}
              primaryColor={primaryColor}
            />
          ))}
        </motion.div>

        {/* Sub-Departments Grid when store has 1-4 primary categories */}
        {isFew && subcategoriesForGrid.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.35 }}
            className="mt-10 sm:mt-14 pt-8 sm:pt-12 border-t border-zinc-200/80 dark:border-zinc-800/80"
          >
            <div className="flex items-center justify-between gap-4 mb-5 sm:mb-7">
              <h3 className="font-mono text-xs sm:text-sm font-bold uppercase tracking-[0.2em] text-zinc-900 dark:text-white">
                Technical Sub-Departments
              </h3>
              <div
                className="h-[2px] w-16 sm:w-28 rounded-full"
                style={{ backgroundColor: primaryColor }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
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