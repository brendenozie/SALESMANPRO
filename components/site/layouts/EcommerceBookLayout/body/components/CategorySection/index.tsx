'use client';

import React, { useMemo, useRef, useState, useEffect, useCallback } from "react";
import { motion, Variants, AnimatePresence } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { EditableElement } from '@/components/site/EditableElement';
import { IStoreCategory, ISubcategory, StoreForm } from "@/types/typings";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";

/* -------------------------------------------------------------------------- */
/* Helpers & Animation Curves */
/* -------------------------------------------------------------------------- */

function safeSlug(value?: string, fallback = "category") {
  if (!value) return fallback;
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "");
}

const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.1 },
  },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 32 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.75, ease: EASE_EDITORIAL },
  },
};

/* -------------------------------------------------------------------------- */
/* Category Folio Card */
/* -------------------------------------------------------------------------- */

interface CategoryCardProps {
  cat: IStoreCategory;
  index: number;
  primaryColor: string;
  isGridMode: boolean;
}

function CategoryCard({ cat, index, primaryColor, isGridMode }: CategoryCardProps) {
  const catSlug = safeSlug(cat.displayName || "category");
  const imageUrl =
    cat.image ||
    cat.category?.image ||
    "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=900&q=80";

  const subCount = cat.subcategories?.filter((s) => s.visible ?? true).length || 0;
  const formattedIndex = index < 9 ? `0${index + 1}` : `${index + 1}`;

  return (
    <motion.article
      variants={cardVariants}
      className={
        isGridMode
          ? "w-full group"
          : "flex-shrink-0 snap-start w-[265px] xs:w-[290px] sm:w-[320px] md:w-[350px] lg:w-[380px] group"
      }
    >
      <Link
        href={`/bookecommerce/products?category=${cat.categoryId || cat.category?.id || catSlug}`}
        className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-4 focus-visible:ring-stone-800 dark:focus-visible:ring-stone-200 rounded-sm"
      >
        {/* Book Cover / Folio Frame */}
        <div className="relative aspect-[3/4] overflow-hidden rounded-[3px] bg-stone-200 dark:bg-stone-900 border border-stone-300/80 dark:border-stone-800 shadow-[0_8px_30px_rgb(0,0,0,0.06)] dark:shadow-[0_12px_35px_rgb(0,0,0,0.45)] transition-all duration-500 group-hover:shadow-[0_20px_45px_rgb(0,0,0,0.14)] group-hover:-translate-y-1.5">

          {/* Subtle Book Spine Crease Effect */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-3.5 z-20 bg-gradient-to-r from-black/35 via-white/15 to-transparent pointer-events-none"
          />

          {/* Top Metadata Bar */}
          <div className="absolute top-3.5 inset-x-3.5 sm:top-5 sm:inset-x-5 z-20 flex items-center justify-between gap-2">
            <EditableElement
              targetId="home.categories.badge"
              componentKey="CategorySection"
              elementKey="badge"
              label="CategorySection Badge"
              inline
            >
              <span className="px-2.5 py-1 rounded-full bg-stone-950/65 backdrop-blur-md border border-white/15 font-mono text-[10px] text-stone-100 uppercase tracking-[0.2em]">
                Vol. {formattedIndex}
              </span>
            </EditableElement>

            {subCount > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-white/85 dark:bg-stone-950/80 backdrop-blur-md text-stone-800 dark:text-stone-200 font-mono text-[10px] tracking-wider shadow-sm">
                {subCount} {subCount === 1 ? "Section" : "Sections"}
              </span>
            )}
          </div>

          {/* Cover Photography */}
          <Image
            decoding="async"
            src={imageUrl}
            alt={cat.displayName || "Book Genre"}
            fill
            sizes="(max-width: 640px) 290px, (max-width: 1024px) 350px, 380px"
            className="object-cover transition-transform duration-1000 ease-out group-hover:scale-105 saturate-[0.85] group-hover:saturate-105"
          />

          {/* Bottom Vignette & Interactive Action Pill */}
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-stone-950/15 to-transparent opacity-60 group-hover:opacity-85 transition-opacity duration-500" />

          <div className="absolute bottom-4 inset-x-4 sm:bottom-5 sm:inset-x-5 z-20 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.18em] text-white/90 translate-y-1 opacity-90 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300">
              <BookOpenIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
              Browse Shelf
            </span>

            <div
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white text-stone-950 flex items-center justify-center shadow-lg transform translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300"
            >
              <ArrowUpRightIcon className="w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </div>
        </div>

        {/* Editorial Title Caption */}
        <div className="mt-4 sm:mt-5 pt-3 border-t border-stone-200/80 dark:border-stone-800/80 flex items-baseline justify-between gap-3">
          <EditableElement
            targetId="home.categories.title"
            componentKey="CategorySection"
            elementKey="title"
            label="CategorySection Title"
          >
            <h3 className="text-xl sm:text-2xl font-serif text-stone-900 dark:text-stone-100 group-hover:italic transition-all duration-300 truncate">
              {cat.displayName}
            </h3>
          </EditableElement>

          <span
            className="font-mono text-[10px] uppercase tracking-[0.2em] text-stone-400 group-hover:text-stone-900 dark:group-hover:text-stone-100 transition-colors flex-shrink-0"
          >
            Explore &rarr;
          </span>
        </div>
      </Link>
    </motion.article>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Categories Section */
/* -------------------------------------------------------------------------- */

export default function CategoriesSectionMerged({ store }: { store: StoreForm | null }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const primaryColor = store?.themeSettings?.primaryColor || "#B45309"; // Warm literary amber fallback

  /* --- Data Filtering & Sorting --- */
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

  /* --- Scroll Telemetry --- */
  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) {
      setScrollProgress(100);
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const current = el.scrollLeft;
    setScrollProgress(Math.min(100, Math.max(0, (current / maxScroll) * 100)));
    setCanScrollLeft(current > 8);
    setCanScrollRight(current < maxScroll - 8);
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener("resize", updateScrollState);
    return () => window.removeEventListener("resize", updateScrollState);
  }, [updateScrollState, categoriesToShow.length]);

  const scroll = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const { scrollLeft, clientWidth } = scrollRef.current;
    const step = Math.max(280, clientWidth * 0.72);
    scrollRef.current.scrollTo({
      left: direction === "left" ? scrollLeft - step : scrollLeft + step,
      behavior: "smooth",
    });
  };

  if (categoriesToShow.length === 0) return null;

  return (
    <section
      aria-label="Bookstore Genres and Collections"
      className="relative bg-[#FAF8F5] dark:bg-[#11100E] py-16 sm:py-24 lg:py-32 transition-colors duration-500 overflow-hidden border-t border-stone-200/80 dark:border-stone-800/80"
    >
      {/* Subtle Ambient Accent Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 right-0 w-[500px] h-[500px] rounded-full opacity-[0.04] dark:opacity-[0.06] blur-3xl"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1560px] mx-auto px-4 sm:px-8 lg:px-12 relative z-10">
        {/* Editorial Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 sm:mb-16 lg:mb-20 gap-8">
          <div className="max-w-3xl space-y-4 sm:space-y-5">
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, ease: EASE_EDITORIAL }}
              className="inline-flex items-center gap-3 px-3.5 py-1.5 rounded-full bg-stone-200/60 dark:bg-stone-900 border border-stone-300/70 dark:border-stone-800"
            >
              <SparklesIcon className="h-3.5 w-3.5" style={{ color: primaryColor }} />
              <span className="font-mono text-[10px] uppercase tracking-[0.28em] text-stone-700 dark:text-stone-300">
                {isFew ? "Curated Reading Rooms" : "The Literary Index"}
              </span>
            </motion.div>

            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.75, ease: EASE_EDITORIAL }}
              className="font-serif text-stone-900 dark:text-stone-50 tracking-tight leading-[0.95]"
              style={{ fontSize: "clamp(2.5rem, 6vw, 5.75rem)" }}
            >
              {isFew ? (
                <>
                  Curated <span className="italic font-normal text-stone-600 dark:text-stone-400">Collections</span>
                </>
              ) : (
                <>
                  Browse <span className="italic font-normal text-stone-600 dark:text-stone-400">by</span> Genre
                </>
              )}
            </motion.h2>

            <p className="text-sm sm:text-base lg:text-lg text-stone-600 dark:text-stone-400 max-w-xl leading-relaxed font-normal">
              {isFew
                ? "Step inside our flagship literary departments, thoughtfully assembled for curious readers and collectors."
                : "From timeless classics and rare editions to contemporary fiction—wander through our shelves by subject."}
            </p>
          </div>

          {/* Carousel Controls & Progress (Shown when scrollable) */}
          {!isFew && (
            <div className="flex flex-col items-start md:items-end gap-4 self-stretch md:self-end">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => scroll("left")}
                  disabled={!canScrollLeft}
                  aria-label="Previous genres"
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-stone-300 dark:border-stone-700 bg-white/80 dark:bg-stone-900/80 flex items-center justify-center text-stone-800 dark:text-stone-200 hover:bg-stone-900 hover:text-white dark:hover:bg-stone-100 dark:hover:text-stone-950 disabled:opacity-30 disabled:pointer-events-none transition-all duration-300 active:scale-95"
                >
                  <ChevronLeftIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => scroll("right")}
                  disabled={!canScrollRight}
                  aria-label="Next genres"
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-stone-300 dark:border-stone-700 bg-white/80 dark:bg-stone-900/80 flex items-center justify-center text-stone-800 dark:text-stone-200 hover:bg-stone-900 hover:text-white dark:hover:bg-stone-100 dark:hover:text-stone-950 disabled:opacity-30 disabled:pointer-events-none transition-all duration-300 active:scale-95"
                >
                  <ChevronRightIcon className="h-5 w-5" />
                </button>
              </div>

              {/* Reading Progress Bar */}
              <div className="w-36 sm:w-44 h-[2px] bg-stone-200 dark:bg-stone-800 rounded-full overflow-hidden">
                <div
                  className="h-full transition-all duration-200 ease-out rounded-full"
                  style={{
                    width: `${Math.max(18, scrollProgress)}%`,
                    backgroundColor: primaryColor,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Proportional Grid (<= 4 Categories) OR Horizontal Shelf (> 4 Categories) */}
        {isFew ? (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-60px" }}
            className={`grid gap-6 sm:gap-8 lg:gap-10 ${categoriesToShow.length === 1
                ? "grid-cols-1 max-w-md"
                : categoriesToShow.length === 2
                  ? "grid-cols-1 sm:grid-cols-2 max-w-4xl"
                  : categoriesToShow.length === 3
                    ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                    : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
              }`}
          >
            {categoriesToShow.map((cat, idx) => (
              <CategoryCard
                key={cat.id || idx}
                cat={cat}
                index={idx}
                primaryColor={primaryColor}
                isGridMode={true}
              />
            ))}
          </motion.div>
        ) : (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-60px" }}
            ref={scrollRef}
            onScroll={updateScrollState}
            className="flex overflow-x-auto snap-x snap-mandatory scrollbar-hide gap-5 sm:gap-7 lg:gap-9 pb-6 -mx-4 px-4 sm:mx-0 sm:px-0"
          >
            {categoriesToShow.map((cat, idx) => (
              <CategoryCard
                key={cat.id || idx}
                cat={cat}
                index={idx}
                primaryColor={primaryColor}
                isGridMode={false}
              />
            ))}
          </motion.div>
        )}

        {/* Interactive Library Index Directory (When <= 4 Categories have Subcategories) */}
        <AnimatePresence>
          {isFew && subcategoriesForGrid.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 32 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.75, ease: EASE_EDITORIAL }}
              className="mt-16 sm:mt-24 pt-12 sm:pt-16 border-t border-stone-200/90 dark:border-stone-800/90"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
                <div className="lg:col-span-4 space-y-3">
                  <span
                    className="inline-block font-mono text-[10px] uppercase tracking-[0.25em] px-2.5 py-1 rounded bg-stone-200/70 dark:bg-stone-900 text-stone-600 dark:text-stone-400"
                  >
                    Catalog Directory
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-serif text-stone-900 dark:text-stone-100 leading-snug">
                    Refine your search by sub-genre
                  </h3>
                  <p className="text-sm text-stone-500 dark:text-stone-400">
                    Jump directly into specialized shelves and curated reading lists.
                  </p>
                </div>

                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  {subcategoriesForGrid.map((sub, idx) => (
                    <Link
                      key={sub.id || idx}
                      href={`/bookecommerce/products?subcategory=${sub.slug || safeSlug(sub.name)}`}
                      className="group flex items-center justify-between p-4 sm:p-5 rounded-md bg-white/70 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 hover:border-stone-400 dark:hover:border-stone-600 hover:bg-white dark:hover:bg-stone-900 shadow-xs hover:shadow-md transition-all duration-300"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-[11px] text-stone-400 group-hover:text-stone-900 dark:group-hover:text-stone-100 transition-colors">
                          {idx < 9 ? `0${idx + 1}` : idx + 1}
                        </span>
                        <span className="text-base font-medium text-stone-700 dark:text-stone-300 group-hover:text-stone-950 dark:group-hover:text-white truncate transition-colors">
                          {sub.name}
                        </span>
                      </div>

                      <span className="w-8 h-8 rounded-full border border-stone-200 dark:border-stone-700 flex items-center justify-center flex-shrink-0 group-hover:bg-stone-900 group-hover:border-stone-900 group-hover:text-white dark:group-hover:bg-stone-100 dark:group-hover:border-stone-100 dark:group-hover:text-stone-950 transition-all duration-300">
                        <ArrowUpRightIcon className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}