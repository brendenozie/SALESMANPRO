'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AnimatePresence, motion, PanInfo } from 'framer-motion';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  BeakerIcon,
  SunIcon,
  SparklesIcon,
  ArrowUpRightIcon,
  CheckBadgeIcon,
} from '@heroicons/react/24/outline';
import Image from 'next/image';
import Link from 'next/link';
import { HeroSlide } from '@/types/typings';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

const AUTO_ADVANCE_DELAY = 8000;
const SWIPE_CONFIDENCE_THRESHOLD = 50;

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? '14%' : '-14%',
    scale: 0.96,
    opacity: 0,
    filter: 'blur(6px)',
  }),
  center: {
    x: 0,
    scale: 1,
    opacity: 1,
    filter: 'blur(0px)',
    transition: {
      x: { type: 'spring', stiffness: 140, damping: 22 },
      scale: { duration: 0.5, ease: [0.16, 1, 0.3, 1] },
      opacity: { duration: 0.35 },
      filter: { duration: 0.35 },
    },
  },
  exit: (direction: number) => ({
    x: direction < 0 ? '14%' : '-14%',
    scale: 0.97,
    opacity: 0,
    filter: 'blur(6px)',
    transition: { duration: 0.3, ease: 'easeInOut' },
  }),
};

const textContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.07, delayChildren: 0.1 },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.2 },
  },
};

const textItemVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] },
  },
};

// Deterministic ambient pollen particles (SSR/Hydration safe)
const POLLEN_PARTICLES = [
  { top: '14%', left: '8%', size: 'w-2 h-2', duration: 10, delay: 0 },
  { top: '28%', left: '88%', size: 'w-1.5 h-1.5', duration: 13, delay: 1.5 },
  { top: '65%', left: '6%', size: 'w-2.5 h-2.5', duration: 12, delay: 0.8 },
  { top: '78%', left: '46%', size: 'w-1.5 h-1.5', duration: 11, delay: 2.2 },
  { top: '18%', left: '52%', size: 'w-2 h-2', duration: 14, delay: 1.1 },
  { top: '82%', left: '90%', size: 'w-2 h-2', duration: 9, delay: 0.4 },
];

export default function HoneyHero({ heroSlides }: { heroSlides: HeroSlide[] | null }) {
  const { buildUrl, isEditorMode, isPreviewMode } = useEditableContent();
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  const slides = useMemo(() => {
    const fallback =
      'https://images.unsplash.com/photo-1587049352846-4a222e784d38?q=80&w=1200&auto=format&fit=crop';
    if (!heroSlides || heroSlides.length === 0) {
      return [
        {
          headline: 'PURE GOLD\nFROM THE HIVE.',
          badgeText: 'Limited Harvest / Batch 724',
          subline:
            'Experience unfiltered, raw honey sourced from remote sun-drenched meadows. Each jar tells a story of the season.',
          ctaText: 'Explore the Harvest',
          ctaLink: '/shop',
          imageUrl: fallback,
          productImageUrl:
            'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=1200&auto=format&fit=crop',
          price: 'From $24.00',
        },
      ];
    }
    return heroSlides;
  }, [heroSlides]);

  const paginate = useCallback(
    (newDirection: number) => {
      if (slides.length <= 1) return;
      setDirection(newDirection);
      setCurrent((prev) => (prev + newDirection + slides.length) % slides.length);
    },
    [slides.length]
  );

  const nextSlide = useCallback(() => paginate(1), [paginate]);
  const prevSlide = useCallback(() => paginate(-1), [paginate]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (slides.length <= 1) return;
    if (info.offset.x < -SWIPE_CONFIDENCE_THRESHOLD) {
      nextSlide();
    } else if (info.offset.x > SWIPE_CONFIDENCE_THRESHOLD) {
      prevSlide();
    }
  };

  useEffect(() => {
    if (slides.length <= 1 || isHovered || (isEditorMode && !isPreviewMode)) return;
    const timer = setInterval(nextSlide, AUTO_ADVANCE_DELAY);
    return () => clearInterval(timer);
  }, [nextSlide, isHovered, isEditorMode, isPreviewMode, slides.length]);

  const activeSlide = slides[current] || slides[0];

  return (
    <section
      className="relative min-h-[100svh] lg:min-h-[820px] lg:h-screen flex flex-col justify-center bg-gradient-to-b from-[#FFFCF5] via-[#FFF9EC] to-[#FDF4E3] overflow-hidden pt-24 pb-24 sm:pt-28 sm:pb-28 lg:py-0 selection:bg-amber-200 selection:text-amber-950"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      aria-roledescription="carousel"
      aria-label="Featured Honey Harvests"
    >
      {/* Editor Slide Switcher Toolbar */}
      {isEditorMode && !isPreviewMode && slides.length > 1 && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 bg-stone-900/95 backdrop-blur-md text-white px-3.5 py-1.5 rounded-full text-xs font-mono shadow-2xl border border-stone-700/80">
          <span className="text-stone-400 mr-1">Slide:</span>
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDirection(idx > current ? 1 : -1);
                setCurrent(idx);
              }}
              className={`px-2.5 py-0.5 rounded-full transition-colors ${
                current === idx
                  ? 'bg-amber-400 text-stone-950 font-bold'
                  : 'bg-stone-800 hover:bg-stone-700 text-stone-300'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* 1. LAYERED ATMOSPHERIC BACKGROUND */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        {/* Radial Vignette Honeycomb Mesh */}
        <div
          className="absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg width='56' height='97' viewBox='0 0 56 97' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M28 0L56 16.16v32.32L28 64.64l-28-16.16V16.16L28 0zm0 32.32l28 16.16v32.32l-28 16.16-28-16.16V48.48l28-16.16z' fill='%2392400e' fill-opacity='1' fill-rule='evenodd'/%3E%3C/svg%3E")`,
            backgroundSize: '56px 97px',
            maskImage: 'radial-gradient(ellipse at center, black 35%, transparent 85%)',
            WebkitMaskImage: 'radial-gradient(ellipse at center, black 35%, transparent 85%)',
          }}
        />

        {/* Floating Golden Pollen Motes */}
        {POLLEN_PARTICLES.map((p, i) => (
          <motion.div
            key={i}
            animate={{
              y: [0, -45, 0],
              x: [0, i % 2 === 0 ? 18 : -18, 0],
              scale: [1, 1.25, 1],
              opacity: [0.2, 0.5, 0.2],
            }}
            transition={{
              duration: p.duration,
              delay: p.delay,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className={`absolute ${p.size} bg-amber-400 rounded-full shadow-[0_0_8px_rgba(251,191,36,0.6)]`}
            style={{ top: p.top, left: p.left }}
          />
        ))}

        {/* Warm Sunlit Ambient Orbs */}
        <div className="absolute -top-32 -left-32 w-[380px] sm:w-[560px] h-[380px] sm:h-[560px] bg-amber-300/25 blur-[120px] rounded-full" />
        <div className="absolute top-1/3 right-[-10%] w-[340px] sm:w-[500px] h-[340px] sm:h-[500px] bg-orange-200/30 blur-[130px] rounded-full" />
      </div>

      {/* 2. MAIN VIEWPORT CONTENT */}
      <div className="container mx-auto px-5 sm:px-8 lg:px-14 xl:px-20 relative z-10 w-full my-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 sm:gap-12 lg:gap-12 xl:gap-20 items-center">
          
          {/* EDITORIAL TYPOGRAPHY COLUMN */}
          <div className="lg:col-span-6 order-2 lg:order-1 flex flex-col justify-center">
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={current}
                variants={textContainerVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="space-y-5 sm:space-y-6 md:space-y-7 text-center lg:text-left"
              >
                {/* Harvest Batch Pill & Optional Price Tag */}
                <motion.div
                  variants={textItemVariants}
                  className="inline-flex flex-wrap items-center justify-center lg:justify-start gap-2"
                >
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-md border border-amber-300/50 shadow-[0_2px_12px_rgba(180,83,9,0.06)]">
                    <SparklesIcon className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.badgeText`}
                      componentKey="HeroSlider"
                      elementKey="badgeText"
                      label="Slide Badge"
                      type="text"
                      defaultValue={activeSlide.badgeText || ''}
                    >
                      <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.22em] text-amber-950">
                        {activeSlide.badgeText}
                      </span>
                    </EditableElement>
                  </div>

                  {activeSlide.price && (
                    <span className="px-3 py-1.5 rounded-full bg-amber-900/5 border border-amber-900/10 text-[11px] font-medium text-amber-900">
                      {activeSlide.price}
                    </span>
                  )}
                </motion.div>

                {/* Fluid Display Headline */}
                <motion.div variants={textItemVariants}>
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.headline`}
                    componentKey="HeroSlider"
                    elementKey="headline"
                    label="Slide Headline"
                    type="multiline"
                    defaultValue={activeSlide.headline || ''}
                  >
                    {(val) => (
                      <h1 className="text-[2.5rem] leading-[1.04] sm:text-6xl md:text-[4.25rem] xl:text-[5.25rem] font-serif text-stone-900 tracking-tight font-normal">
                        {(val || activeSlide.headline)?.split('\n').map((text: string, i: number) => (
                          <span
                            key={i}
                            className="block last:italic last:font-medium last:text-transparent last:bg-clip-text last:bg-gradient-to-r last:from-amber-700 last:via-amber-600 last:to-orange-600 pb-1"
                          >
                            {text}
                          </span>
                        ))}
                      </h1>
                    )}
                  </EditableElement>
                </motion.div>

                {/* Editorial Subheadline */}
                <motion.div variants={textItemVariants}>
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.subline`}
                    componentKey="HeroSlider"
                    elementKey="subline"
                    label="Slide Subtitle"
                    type="text"
                    defaultValue={activeSlide.subline || ''}
                  >
                    <p className="text-stone-600 text-sm sm:text-base md:text-lg xl:text-xl max-w-md sm:max-w-lg mx-auto lg:mx-0 leading-relaxed font-normal">
                      {activeSlide.subline}
                    </p>
                  </EditableElement>
                </motion.div>

                {/* Primary CTA & Quality Seal */}
                <motion.div
                  variants={textItemVariants}
                  className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 sm:gap-6 pt-2"
                >
                  <Link
                    href={buildUrl(activeSlide.ctaLink || '/shop')}
                    className="group relative overflow-hidden w-full sm:w-auto inline-flex items-center justify-center gap-3 px-8 sm:px-9 py-4 sm:py-5 bg-[#231712] text-amber-50 text-xs font-bold uppercase tracking-[0.2em] rounded-full hover:bg-amber-700 active:scale-[0.98] transition-all duration-300 shadow-[0_14px_30px_-8px_rgba(69,26,3,0.3)]"
                  >
                    {/* Subtle Light Sweep */}
                    <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/15 to-transparent" />
                    
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.ctaText`}
                      componentKey="HeroSlider"
                      elementKey="ctaText"
                      label="CTA Button Text"
                      type="text"
                      defaultValue={activeSlide.ctaText || 'Explore the Harvest'}
                    >
                      <span className="relative z-10">{activeSlide.ctaText}</span>
                    </EditableElement>
                    <ArrowUpRightIcon className="w-4 h-4 relative z-10 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </Link>

                  {/* Purity Guarantee Badge */}
                  <div className="flex items-center gap-3 text-stone-600 sm:border-l sm:border-amber-900/15 sm:pl-6 py-1">
                    <div className="w-10 h-10 rounded-full border border-amber-200/80 bg-white/90 flex items-center justify-center shrink-0 shadow-sm">
                      <BeakerIcon className="w-4 h-4 text-amber-700" />
                    </div>
                    <div className="text-left">
                      <div className="flex items-center gap-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-stone-900 leading-none">
                          Lab Verified Raw
                        </p>
                        <CheckBadgeIcon className="w-3.5 h-3.5 text-amber-600" />
                      </div>
                      <p className="text-xs font-serif text-stone-500 italic mt-0.5">
                        Unheated & Single-Origin
                      </p>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* INTERACTIVE ARCH GALLERY COLUMN */}
          <div className="lg:col-span-6 order-1 lg:order-2">
            <div className="relative w-full aspect-[4/4.6] sm:aspect-[4/4.8] max-w-[270px] xs:max-w-[310px] sm:max-w-[390px] lg:max-w-[440px] xl:max-w-[470px] mx-auto group">
              
              {/* Decorative Outer Golden Halo Ring */}
              <div className="absolute -inset-3 sm:-inset-4 rounded-t-[200px] sm:rounded-t-[260px] rounded-b-[2rem] border border-amber-400/30 pointer-events-none transition-transform duration-700 group-hover:scale-[1.015]" />

              {/* Swipeable Main Arch Frame */}
              <AnimatePresence mode="popLayout" custom={direction}>
                <motion.div
                  key={current}
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  drag={slides.length > 1 ? 'x' : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.2}
                  onDragEnd={handleDragEnd}
                  className="relative w-full h-full z-10 rounded-t-[180px] sm:rounded-t-[240px] rounded-b-3xl overflow-hidden border-[8px] sm:border-[14px] border-white bg-amber-100 shadow-[0_28px_60px_-15px_rgba(120,53,15,0.22)] cursor-grab active:cursor-grabbing touch-pan-y"
                >
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.imageUrl`}
                    componentKey="HeroSlider"
                    elementKey="imageUrl"
                    label="Slide Image"
                    type="image"
                    defaultValue={activeSlide.imageUrl || activeSlide.productImageUrl || ''}
                  >
                    {(resolvedSrc) => (
                      <Image
                        decoding="async"
                        src={resolvedSrc || activeSlide.imageUrl || activeSlide.productImageUrl || ''}
                        alt={activeSlide.headline?.replace('\n', ' ') || 'Artisanal Honey Harvest'}
                        fill
                        priority
                        sizes="(max-width: 640px) 320px, (max-width: 1024px) 420px, 480px"
                        className="object-cover pointer-events-none select-none transition-transform duration-[5s] ease-out group-hover:scale-105"
                      />
                    )}
                  </EditableElement>

                  {/* Warm Golden Rim Overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-amber-950/25 via-transparent to-amber-100/10 pointer-events-none" />
                </motion.div>
              </AnimatePresence>

              {/* Responsive Floating Bio-Active Trust Card (Visible on ALL screen sizes) */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={current}
                  initial={{ opacity: 0, y: 14, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.92 }}
                  transition={{ duration: 0.45, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute -bottom-4 left-1/2 -translate-x-1/2 sm:translate-x-0 sm:left-auto sm:-right-5 lg:-right-8 sm:bottom-12 z-20 w-[88%] sm:w-auto bg-white/95 backdrop-blur-md px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl shadow-[0_16px_35px_-10px_rgba(120,53,15,0.18)] border border-amber-100"
                >
                  <div className="flex items-center justify-center sm:justify-start gap-3">
                    <div className="p-2 bg-gradient-to-br from-amber-100 to-amber-50 rounded-xl shrink-0">
                      <SunIcon className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600" />
                    </div>
                    <div className="text-left">
                      <p className="text-[9px] font-bold uppercase text-amber-800/70 tracking-widest leading-none mb-1">
                        Bio-Active Enzymes
                      </p>
                      <p className="text-xs sm:text-sm font-serif text-stone-900 font-medium leading-none">
                        100% Raw Wildflower Nectar
                      </p>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Ambient Grounding Shadow */}
              <div className="absolute -z-10 -bottom-8 inset-x-6 h-24 bg-amber-500/20 rounded-full blur-2xl" />
            </div>
          </div>
        </div>
      </div>

      {/* 3. BOTTOM NAVIGATION & PROGRESS HUD */}
      {slides.length > 1 && (
        <div className="absolute bottom-4 sm:bottom-6 left-0 right-0 z-20 container mx-auto px-5 sm:px-8 lg:px-14 xl:px-20 flex items-center justify-between gap-4">
          
          {/* Interactive Progress Indicators with Fraction Counter */}
          <div className="flex items-center gap-4">
            <span className="text-xs font-mono font-semibold text-amber-950/70 tabular-nums">
              {String(current + 1).padStart(2, '0')}
              <span className="text-stone-400 mx-1">/</span>
              {String(slides.length).padStart(2, '0')}
            </span>

            <div className="flex items-center gap-2">
              {slides.map((_, i) => {
                const isActive = i === current;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setDirection(i > current ? 1 : -1);
                      setCurrent(i);
                    }}
                    className="group py-2 focus:outline-none"
                    aria-label={`Go to slide ${i + 1}`}
                    aria-current={isActive ? 'true' : undefined}
                  >
                    <div
                      className={`relative h-1 rounded-full overflow-hidden transition-all duration-500 ${
                        isActive ? 'w-12 sm:w-16 bg-amber-900/15' : 'w-3 bg-stone-400/40 group-hover:bg-amber-700/50'
                      }`}
                    >
                      {isActive && (
                        <motion.div
                          key={`progress-${current}-${isHovered}`}
                          initial={{ width: '0%' }}
                          animate={{ width: isHovered ? '100%' : '100%' }}
                          transition={{
                            duration: isHovered ? 0.2 : AUTO_ADVANCE_DELAY / 1000,
                            ease: 'linear',
                          }}
                          className="absolute inset-y-0 left-0 bg-amber-700 rounded-full"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tactile Pill Navigation Buttons */}
          <div className="flex items-center rounded-full border border-amber-900/10 bg-white/85 backdrop-blur-md shadow-lg shadow-amber-950/5 overflow-hidden">
            <button
              type="button"
              onClick={prevSlide}
              className="p-3 sm:p-3.5 hover:bg-amber-50 text-stone-700 hover:text-amber-900 active:scale-90 transition-all focus:outline-none"
              aria-label="Previous Harvest Slide"
            >
              <ChevronLeftIcon className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <div className="w-px h-5 bg-amber-900/10" />
            <button
              type="button"
              onClick={nextSlide}
              className="p-3 sm:p-3.5 hover:bg-amber-50 text-stone-700 hover:text-amber-900 active:scale-90 transition-all focus:outline-none"
              aria-label="Next Harvest Slide"
            >
              <ChevronRightIcon className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}