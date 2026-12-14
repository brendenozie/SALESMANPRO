'use client';

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { AnimatePresence, motion, PanInfo } from 'framer-motion';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ShoppingBagIcon,
  SparklesIcon,
  BookOpenIcon,
} from '@heroicons/react/24/solid';
import Image from 'next/image';
import Link from 'next/link';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

export interface BookSlide {
  imageUrl: string;
  productImgUrl?: string;
  productImageUrl?: string;
  headline: string;
  badgeText: string;
  subline?: string;
  description: string;
  ctaText: string;
  ctaLink: string;
  price: string;
  author?: string;
}

export interface BookDukaHeroProps {
  heroSlides?: BookSlide[] | null;
  autoPlayInterval?: number;
}

export default function BookDukaResponsiveHero({
  heroSlides,
  autoPlayInterval = 6500,
}: BookDukaHeroProps) {
  const { buildUrl, isEditorMode } = useEditableContent();
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isPaused, setIsPaused] = useState(false);

  const defaultSlides: BookSlide[] = useMemo(
    () => [
      {
        imageUrl: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f',
        productImgUrl: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f',
        headline: 'The Silence of Modern Ink',
        badgeText: 'COLLECTION 001',
        author: 'Curated African Press',
        description:
          'A deep dive into contemporary African literature, architectural storytelling, and the quiet power of print.',
        ctaText: 'Shop Edition',
        ctaLink: '/bookecommerce/products',
        price: 'KES 2,450',
      },
      {
        imageUrl: 'https://images.unsplash.com/photo-1512820790803-83ca734da794',
        productImgUrl: 'https://images.unsplash.com/photo-1512820790803-83ca734da794',
        headline: 'Heritage in Hardback',
        badgeText: 'LIMITED EDITION',
        author: 'Archival Series',
        description:
          'Collector’s editions featuring cloth-bound hand-pressed covers, ribbon markers, and acid-free archival paper.',
        ctaText: 'Explore Collection',
        ctaLink: '/bookecommerce/products',
        price: 'KES 4,200',
      },
    ],
    []
  );

  const slides = useMemo(() => {
    return heroSlides && heroSlides.length > 0 ? heroSlides : defaultSlides;
  }, [heroSlides, defaultSlides]);

  const paginate = useCallback(
    (newDirection: number) => {
      if (slides.length <= 1) return;
      setDirection(newDirection);
      setCurrent((prev) => (prev + newDirection + slides.length) % slides.length);
    },
    [slides.length]
  );

  const goToSlide = useCallback(
    (index: number) => {
      if (index === current) return;
      setDirection(index > current ? 1 : -1);
      setCurrent(index);
    },
    [current]
  );

  // Auto-advance when not hovered/focused or in editor mode
  useEffect(() => {
    if (isEditorMode || isPaused || slides.length <= 1) return;
    const timer = setInterval(() => paginate(1), autoPlayInterval);
    return () => clearInterval(timer);
  }, [isEditorMode, isPaused, slides.length, paginate, autoPlayInterval]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') paginate(-1);
      if (e.key === 'ArrowRight') paginate(1);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paginate]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const threshold = 50;
    if (info.offset.x > threshold) {
      paginate(-1);
    } else if (info.offset.x < -threshold) {
      paginate(1);
    }
  };

  const activeSlide = slides[current] || defaultSlides[0];
  const resolvedImage =
    activeSlide.productImageUrl ||
    activeSlide.productImgUrl ||
    activeSlide.imageUrl ||
    defaultSlides[0].imageUrl;

  return (
    <section
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      aria-roledescription="carousel"
      aria-label="Featured Books Showcase"
      className="relative w-full min-h-[88svh] lg:min-h-[82vh] bg-[#FAF9F6] dark:bg-zinc-950 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden transition-colors duration-300 border-b border-zinc-200/70 dark:border-zinc-900"
    >
      {/* Subtle Paper Grain & Editorial Grid Lines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(#0d9488_0.75px,transparent_0.75px)] [background-size:24px_24px] opacity-[0.04] dark:opacity-[0.06]"
      />

      {/* Editor Slide Switcher */}
      {isEditorMode && slides.length > 1 && (
        <div className="absolute top-4 right-4 z-40 flex items-center gap-1.5 bg-zinc-900/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/15 text-xs font-medium text-white shadow-xl">
          <span className="text-white/60 text-[10px] uppercase tracking-wider mr-1">Slide</span>
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => goToSlide(idx)}
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                current === idx
                  ? 'bg-teal-500 text-white scale-105 shadow-sm'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* Oversized Watermark Numeral */}
      <div
        aria-hidden="true"
        className="absolute -bottom-10 right-4 lg:right-12 opacity-[0.035] dark:opacity-[0.04] pointer-events-none select-none z-0"
      >
        <AnimatePresence mode="wait">
          <motion.span
            key={current}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.5 }}
            className="text-[14rem] sm:text-[22rem] lg:text-[28rem] font-serif font-black tracking-tighter leading-none text-zinc-900 dark:text-white"
          >
            0{current + 1}
          </motion.span>
        </AnimatePresence>
      </div>

      {/* LEFT / TOP: TACTILE 3D BOOK STAGE */}
      <div className="relative lg:col-span-6 w-full h-[46svh] sm:h-[52svh] lg:h-full flex flex-col items-center justify-center px-6 pt-10 pb-6 lg:p-12 bg-gradient-to-b from-stone-100/80 to-stone-200/40 dark:from-zinc-900/50 dark:to-zinc-950 border-b lg:border-b-0 lg:border-r border-zinc-200/70 dark:border-zinc-900 z-10 [perspective:1400px]">
        {/* Ambient Spotlight Behind Book */}
        <div
          aria-hidden="true"
          className="absolute w-64 h-64 sm:w-80 sm:h-80 rounded-full bg-teal-500/15 dark:bg-teal-400/10 blur-3xl pointer-events-none"
        />

        {/* Pedestal Shadow */}
        <div
          aria-hidden="true"
          className="absolute bottom-8 sm:bottom-12 lg:bottom-16 w-48 sm:w-64 h-6 rounded-[100%] bg-zinc-900/15 dark:bg-black/60 blur-xl pointer-events-none"
        />

        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={current}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.35}
            onDragEnd={handleDragEnd}
            initial={{
              opacity: 0,
              rotateY: direction > 0 ? 32 : -32,
              x: direction > 0 ? 40 : -40,
              scale: 0.94,
            }}
            animate={{
              opacity: 1,
              rotateY: -14,
              x: 0,
              scale: 1,
            }}
            exit={{
              opacity: 0,
              rotateY: direction > 0 ? -32 : 32,
              x: direction > 0 ? -40 : 40,
              scale: 0.94,
            }}
            transition={{ type: 'spring', stiffness: 120, damping: 20 }}
            whileHover={{
              rotateY: -4,
              y: -6,
              scale: 1.02,
              transition: { duration: 0.35, ease: 'easeOut' },
            }}
            className="relative h-[82%] max-h-[460px] lg:max-h-[520px] aspect-[2/3] z-10 cursor-grab active:cursor-grabbing [transform-style:preserve-3d]"
          >
            {/* Realistic Book Hardcover Container */}
            <div className="relative w-full h-full rounded-r-xl rounded-l-[3px] overflow-hidden shadow-[20px_28px_50px_-12px_rgba(0,0,0,0.32)] dark:shadow-[20px_28px_60px_-10px_rgba(0,0,0,0.75)] ring-1 ring-black/10 dark:ring-white/15 bg-zinc-200 dark:bg-zinc-800">
              <EditableElement
                targetId={`home.hero-slider.slides.${current}.imageUrl`}
                componentKey="HeroSlider"
                elementKey="imageUrl"
                label="Book Cover Image"
                type="image"
                defaultValue={resolvedImage}
                className="w-full h-full"
              >
                {(val) => (
                  <Image
                    decoding="async"
                    src={val || resolvedImage}
                    alt={activeSlide.headline || 'Featured Book Cover'}
                    fill
                    sizes="(max-width: 768px) 60vw, 35vw"
                    className="object-cover select-none pointer-events-none"
                    priority
                  />
                )}
              </EditableElement>

              {/* Tactile Book Spine Groove & Lighting Overlay */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-black/35 via-white/20 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/10 via-transparent to-white/15"
              />
            </div>

            {/* Simulated Page Edges on Right */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 bottom-1.5 -right-2 w-2 rounded-r-sm bg-gradient-to-r from-stone-300 via-stone-100 to-stone-300 dark:from-zinc-700 dark:via-zinc-500 dark:to-zinc-700 shadow-sm"
            />
          </motion.div>
        </AnimatePresence>

        {/* Mobile Swipe Hint */}
        {slides.length > 1 && (
          <div className="mt-4 flex items-center gap-2 lg:hidden text-zinc-400 dark:text-zinc-500 select-none pointer-events-none">
            <ChevronLeftIcon className="w-3 h-3" />
            <span className="text-[10px] font-bold tracking-[0.22em] uppercase">
              Swipe Cover
            </span>
            <ChevronRightIcon className="w-3 h-3" />
          </div>
        )}
      </div>

      {/* RIGHT / BOTTOM: EDITORIAL TYPOGRAPHY & CONTROLS */}
      <div className="relative lg:col-span-6 w-full flex-1 flex flex-col justify-between lg:justify-center px-6 sm:px-12 lg:px-14 xl:px-20 py-8 sm:py-10 lg:py-16 z-20">
        <div className="max-w-xl w-full mx-auto lg:mx-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={current}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-5 sm:space-y-6"
            >
              {/* Eyebrow Pill Badge */}
              <div className="flex flex-wrap items-center gap-3">
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.badgeText`}
                  componentKey="HeroSlider"
                  elementKey="badgeText"
                  label="Slide Badge / Category"
                  type="text"
                  defaultValue={activeSlide.badgeText || 'COLLECTION 001'}
                >
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/10 dark:bg-teal-400/10 border border-teal-600/20 dark:border-teal-400/20 text-teal-700 dark:text-teal-300 font-bold text-[10px] sm:text-xs tracking-[0.22em] uppercase">
                    <SparklesIcon className="w-3 h-3" />
                    {activeSlide.badgeText || 'COLLECTION 001'}
                  </span>
                </EditableElement>

                {activeSlide.author && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    <BookOpenIcon className="w-3.5 h-3.5 text-zinc-400" />
                    {activeSlide.author}
                  </span>
                )}
              </div>

              {/* Headline */}
              <EditableElement
                targetId={`home.hero-slider.slides.${current}.headline`}
                componentKey="HeroSlider"
                elementKey="headline"
                label="Slide Headline"
                type="multiline"
                defaultValue={activeSlide.headline || ''}
                className="block"
              >
                {(val) => (
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl xl:text-[3.5rem] font-extrabold text-zinc-900 dark:text-white leading-[1.08] tracking-tight text-balance">
                    {val || activeSlide.headline}
                  </h1>
                )}
              </EditableElement>

              {/* Description */}
              <EditableElement
                targetId={`home.hero-slider.slides.${current}.subline`}
                componentKey="HeroSlider"
                elementKey="subline"
                label="Slide Subtitle / Description"
                type="text"
                defaultValue={activeSlide.description || activeSlide.subline || ''}
                className="block"
              >
                <p className="text-zinc-600 dark:text-zinc-400 text-sm sm:text-base xl:text-lg max-w-lg leading-relaxed">
                  {activeSlide.description || activeSlide.subline}
                </p>
              </EditableElement>

              {/* Price + Primary CTA Row */}
              <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-7">
                <Link
                  href={buildUrl(activeSlide.ctaLink || '/bookecommerce/products')}
                  className="w-full sm:w-auto"
                >
                  <motion.span
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-3 bg-zinc-900 hover:bg-teal-700 dark:bg-white dark:hover:bg-teal-300 text-white dark:text-zinc-950 px-7 py-4 rounded-xl font-bold cursor-pointer shadow-lg shadow-zinc-900/10 dark:shadow-none transition-colors duration-200 text-xs sm:text-sm uppercase tracking-wider"
                  >
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.ctaText`}
                      componentKey="HeroSlider"
                      elementKey="ctaText"
                      label="Slide Button Text"
                      type="text"
                      defaultValue={activeSlide.ctaText || 'Shop Now'}
                    >
                      <span>{activeSlide.ctaText}</span>
                    </EditableElement>
                    <ShoppingBagIcon className="w-4 h-4 flex-shrink-0" />
                  </motion.span>
                </Link>

                {/* Price Tag */}
                <div className="flex items-center justify-between sm:justify-start gap-4 px-4 py-2.5 sm:p-0 rounded-xl bg-white/70 dark:bg-zinc-900/60 sm:bg-transparent sm:dark:bg-transparent border border-zinc-200/70 dark:border-zinc-800 sm:border-0">
                  <div className="hidden sm:block h-9 w-[1px] bg-zinc-200 dark:bg-zinc-800" />
                  <div>
                    <span className="block text-[10px] text-zinc-400 dark:text-zinc-500 uppercase font-bold tracking-[0.18em]">
                      Edition Price
                    </span>
                    <span className="text-lg sm:text-xl xl:text-2xl font-black text-zinc-900 dark:text-white tracking-tight">
                      {activeSlide.price}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* INTEGRATED CAROUSEL CONTROLS & PROGRESS BAR */}
          {slides.length > 1 && (
            <div className="mt-8 sm:mt-10 pt-6 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-4">
              {/* Slide Counter + Progress Indicators */}
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono font-bold text-zinc-900 dark:text-white">
                  {String(current + 1).padStart(2, '0')}
                </span>

                <div className="flex items-center gap-1.5" role="tablist" aria-label="Choose slide">
                  {slides.map((slide, idx) => {
                    const isActive = idx === current;
                    return (
                      <button
                        key={idx}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-label={`Go to slide ${idx + 1}: ${slide.headline}`}
                        onClick={() => goToSlide(idx)}
                        className={`h-1.5 rounded-full transition-all duration-300 ${
                          isActive
                            ? 'w-8 bg-teal-600 dark:bg-teal-400'
                            : 'w-2 bg-zinc-300 dark:bg-zinc-700 hover:bg-zinc-400 dark:hover:bg-zinc-600'
                        }`}
                      />
                    );
                  })}
                </div>

                <span className="text-xs font-mono text-zinc-400 dark:text-zinc-500">
                  {String(slides.length).padStart(2, '0')}
                </span>
              </div>

              {/* Prev / Next Controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => paginate(-1)}
                  className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-teal-600 hover:text-teal-600 dark:hover:border-teal-400 dark:hover:text-teal-400 transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                  aria-label="Previous book"
                >
                  <ChevronLeftIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => paginate(1)}
                  className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-teal-600 hover:text-teal-600 dark:hover:border-teal-400 dark:hover:text-teal-400 transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                  aria-label="Next book"
                >
                  <ChevronRightIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}