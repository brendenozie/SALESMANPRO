'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AnimatePresence, motion, PanInfo } from 'framer-motion';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowRightIcon,
  ClockIcon,
  ShieldCheckIcon,
  SparklesIcon,
  PauseIcon,
  PlayIcon,
} from '@heroicons/react/24/outline';
import Image from 'next/image';
import Link from 'next/link';
import { HeroSlide } from '@/types/typings';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

const autoAdvanceDelay = 7000;
const swipeConfidenceThreshold = 5000;

export interface HeroSliderProps {
  heroSlides: HeroSlide[] | null;
  themeSettings: any;
}

const defaultSlides: HeroSlide[] = [
  {
    imageUrl: 'https://images.unsplash.com/photo-1614164185128-e4ec99c436d7?auto=format&fit=crop&w=1200&q=80',
    subline: 'The Midnight Limited Edition features subtle accents of white luminescent hands and raised steel indices.',
    headline: 'Precision & Heritage',
    ctaText: 'View Collection',
    ctaLink: '/watchecommerce/products',
    id: '1',
    companyId: '',
    productImageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80',
    badgeText: 'New Arrival',
    price: '$2,450',
    backgroundColor: '#0a0a0a',
    textColor: '#FFFFFF',
    order: 0,
    iconKey: null,
    videoLink: null,
    type: null,
    endsAt: null,
  },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1, delayChildren: 0.05 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] },
  },
};

export default function HeroSlider({ heroSlides, themeSettings }: HeroSliderProps) {
  const { buildUrl, isEditorMode } = useEditableContent();
  const slides = heroSlides && heroSlides.length > 0 ? heroSlides : defaultSlides;

  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isHovered, setIsHovered] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const primary = themeSettings?.primaryColor || '#C5A059';
  const activeSlide = slides[current] || slides[0];

  const nextSlide = useCallback(() => {
    setDirection(1);
    setCurrent((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    setDirection(-1);
    setCurrent((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  const goToSlide = (index: number) => {
    if (index === current) return;
    setDirection(index > current ? 1 : -1);
    setCurrent(index);
  };

  // Auto-advance timer
  useEffect(() => {
    if (isHovered || isPaused || isEditorMode || slides.length <= 1) return;
    const timer = setInterval(nextSlide, autoAdvanceDelay);
    return () => clearInterval(timer);
  }, [nextSlide, isHovered, isPaused, isEditorMode, slides.length]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditorMode) return;
      if (e.key === 'ArrowRight') nextSlide();
      if (e.key === 'ArrowLeft') prevSlide();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [nextSlide, prevSlide, isEditorMode]);

  // Mobile swipe handler
  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const swipePower = Math.abs(info.offset.x) * info.velocity.x;
    if (swipePower < -swipeConfidenceThreshold || info.offset.x < -60) {
      nextSlide();
    } else if (swipePower > swipeConfidenceThreshold || info.offset.x > 60) {
      prevSlide();
    }
  };

  const renderHeadline = (headlineStr: string = '') => {
    const parts = headlineStr.trim().split(' ');
    if (parts.length <= 1) {
      return <span className="font-serif italic font-light text-white">{headlineStr}</span>;
    }
    const firstWord = parts[0];
    const remainder = parts.slice(1).join(' ');
    return (
      <>
        <span className="font-serif italic font-light text-white/95 block sm:inline">
          {firstWord}{' '}
        </span>
        <span className="not-italic font-sans font-extrabold uppercase tracking-tight text-transparent bg-clip-text bg-gradient-to-br from-white via-neutral-100 to-neutral-500 block mt-0.5">
          {remainder}
        </span>
      </>
    );
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured Timepieces"
      className="relative w-full bg-[#050505] min-h-[100svh] flex flex-col justify-between overflow-hidden pt-20 sm:pt-24 lg:pt-28 pb-6 sm:pb-8 select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Editor Mode Slide Switcher */}
      {isEditorMode && slides.length > 1 && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 bg-neutral-950/90 backdrop-blur-xl px-3.5 py-1.5 rounded-full border border-amber-500/40 shadow-2xl">
          <span className="text-[10px] font-bold text-amber-400 uppercase tracking-widest mr-1">
            Slide
          </span>
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => goToSlide(idx)}
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold transition-all ${
                current === idx
                  ? 'bg-amber-500 text-black shadow-sm'
                  : 'text-neutral-400 hover:text-white hover:bg-white/10'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* AMBIENT LIGHTING & HOROLOGICAL BACKDROP */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        {/* Dynamic Primary Spotlight */}
        <motion.div
          key={`glow-${current}`}
          initial={{ opacity: 0.25, scale: 0.9 }}
          animate={{ opacity: 0.45, scale: 1.05 }}
          transition={{ duration: 1.8, ease: 'easeOut' }}
          className="absolute -top-1/4 right-0 w-[120%] lg:w-[65%] h-[85%] rounded-full blur-[130px] mix-blend-screen"
          style={{
            background: `radial-gradient(circle at 65% 35%, ${primary}33 0%, transparent 65%)`,
          }}
        />
        {/* Secondary Subtle Counter-Glow */}
        <div
          className="absolute -bottom-1/4 -left-1/4 w-[70%] h-[60%] rounded-full blur-[140px] opacity-20"
          style={{
            background: `radial-gradient(circle, ${primary}22 0%, transparent 70%)`,
          }}
        />
        {/* Subtle Architectural Grid & Vignette */}
        <div className="absolute inset-0 bg-[radial-gradient(#ffffff07_1px,transparent_1px)] [background-size:28px_28px]" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050505]/60 via-transparent to-[#050505]" />
      </div>

      {/* MAIN CONTENT STAGE */}
      <div className="container mx-auto px-5 sm:px-8 lg:px-12 relative z-10 flex-1 flex items-center my-auto py-4 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 xl:gap-16 items-center w-full">
          
          {/* LEFT COLUMN: EDITORIAL TYPOGRAPHY & CONVERSION HUB */}
          <div className="lg:col-span-6 order-2 lg:order-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={current}
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                exit="hidden"
                className="space-y-5 sm:space-y-6 md:space-y-7 text-center lg:text-left"
              >
                {/* Series Micro-Badge */}
                <motion.div
                  variants={itemVariants}
                  className="inline-flex items-center justify-center lg:justify-start gap-3 px-3.5 py-1.5 rounded-full bg-white/[0.03] border border-white/[0.08] backdrop-blur-md"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full animate-pulse"
                    style={{ backgroundColor: primary }}
                  />
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.badgeText`}
                    componentKey="HeroSlider"
                    elementKey="badgeText"
                    label="Slide Badge / Series"
                    defaultValue={activeSlide.badgeText || 'Masterpiece Series'}
                    inline
                  >
                    {(val) => (
                      <span
                        className="uppercase tracking-[0.28em] text-[10px] sm:text-[11px] font-semibold"
                        style={{ color: primary }}
                      >
                        {val}
                      </span>
                    )}
                  </EditableElement>
                </motion.div>

                {/* Dual-Weight Editorial Headline */}
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.headline`}
                  componentKey="HeroSlider"
                  elementKey="headline"
                  label="Headline"
                  defaultValue={activeSlide?.headline}
                >
                  {(val) => (
                    <motion.h1
                      variants={itemVariants}
                      className="text-4xl sm:text-5xl md:text-6xl lg:text-[4.25rem] xl:text-[5rem] leading-[1.06] tracking-tight"
                    >
                      {renderHeadline(val)}
                    </motion.h1>
                  )}
                </EditableElement>

                {/* Description / Subline */}
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.subline`}
                  componentKey="HeroSlider"
                  elementKey="subline"
                  label="Description / Subline"
                  type="textarea"
                  defaultValue={activeSlide?.subline || 'Luxury timepiece configuration.'}
                >
                  {(val) => (
                    <motion.p
                      variants={itemVariants}
                      className="text-neutral-400 text-sm sm:text-base md:text-lg max-w-md lg:max-w-lg mx-auto lg:mx-0 leading-relaxed font-light"
                    >
                      {val}
                    </motion.p>
                  )}
                </EditableElement>

                {/* CTA & Price Lockup */}
                <motion.div
                  variants={itemVariants}
                  className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 sm:gap-6 pt-1"
                >
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.ctaText`}
                    componentKey="HeroSlider"
                    elementKey="ctaText"
                    label="Call To Action Button"
                    defaultValue={activeSlide?.ctaText || 'Shop Now'}
                    inline
                  >
                    {(val) => (
                      <Link
                        href={buildUrl(activeSlide?.ctaLink || '/watchecommerce/products')}
                        className="group relative w-full sm:w-auto inline-flex items-center justify-center gap-3 text-black font-bold uppercase tracking-[0.2em] text-xs px-8 py-4 sm:px-9 sm:py-4.5 overflow-hidden transition-all duration-300 active:scale-[0.98] rounded-sm shadow-[0_10px_30px_-10px_rgba(197,160,89,0.4)] hover:shadow-[0_15px_35px_-8px_rgba(197,160,89,0.6)]"
                        style={{ backgroundColor: primary }}
                      >
                        <span className="absolute inset-0 w-full h-full bg-white scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-500 ease-[0.16,1,0.3,1] z-0" />
                        <span className="relative z-10 transition-colors duration-300 group-hover:text-black">
                          {val}
                        </span>
                        <ArrowRightIcon className="w-4 h-4 relative z-10 transform transition-transform duration-300 group-hover:translate-x-1.5 group-hover:text-black" />
                      </Link>
                    )}
                  </EditableElement>

                  {activeSlide.price && (
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.price`}
                      componentKey="HeroSlider"
                      elementKey="price"
                      label="Slide Price"
                      defaultValue={activeSlide.price}
                      inline
                    >
                      {(val) => (
                        <div className="flex sm:block items-center gap-3 sm:border-l sm:border-neutral-800 sm:pl-6 text-center sm:text-left">
                          <p className="text-[10px] uppercase tracking-[0.2em] text-neutral-500 sm:mb-0.5">
                            Starting At
                          </p>
                          <p className="text-xl sm:text-2xl font-light font-mono tracking-tight text-white">
                            {val}
                          </p>
                        </div>
                      )}
                    </EditableElement>
                  )}
                </motion.div>

                {/* Horological Trust Guarantees */}
                <motion.div
                  variants={itemVariants}
                  className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2.5 pt-4 sm:pt-5 border-t border-white/[0.07] max-w-md mx-auto lg:mx-0"
                >
                  <div className="flex items-center gap-2 text-neutral-400 text-[10px] sm:text-xs uppercase tracking-[0.16em] font-medium">
                    <ShieldCheckIcon className="w-4 h-4 shrink-0" style={{ color: primary }} />
                    <span>2-Year International Warranty</span>
                  </div>
                  <div className="flex items-center gap-2 text-neutral-400 text-[10px] sm:text-xs uppercase tracking-[0.16em] font-medium">
                    <SparklesIcon className="w-4 h-4 shrink-0" style={{ color: primary }} />
                    <span>Certified Authentic</span>
                  </div>
                </motion.div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* RIGHT COLUMN: INTERACTIVE VISUAL SHOWCASE */}
          <div className="lg:col-span-6 order-1 lg:order-2">
            <div className="relative w-full aspect-[4/4] sm:aspect-square max-w-[300px] sm:max-w-[420px] lg:max-w-[480px] xl:max-w-[530px] mx-auto group">
              
              {/* Outer Bezel Accent Ring */}
              <div
                className="absolute -inset-2.5 sm:-inset-3.5 rounded-3xl border border-white/[0.06] pointer-events-none transition-transform duration-700 group-hover:scale-[1.01]"
              />
              <div
                className="absolute -top-3 -right-3 w-20 h-20 sm:w-28 sm:h-28 border-t-2 border-r-2 rounded-tr-2xl opacity-40 pointer-events-none transition-all duration-500 group-hover:opacity-80"
                style={{ borderColor: primary }}
              />

              {/* Main Swipeable Showcase Card */}
              <motion.div
                drag={slides.length > 1 ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.18}
                onDragEnd={handleDragEnd}
                className="w-full h-full rounded-2xl overflow-hidden shadow-[0_30px_70px_-15px_rgba(0,0,0,0.95)] bg-neutral-900 border border-white/10 relative cursor-grab active:cursor-grabbing touch-pan-y"
              >
                <AnimatePresence initial={false} mode="popLayout" custom={direction}>
                  <motion.div
                    key={current}
                    custom={direction}
                    initial={{ opacity: 0, scale: 1.07 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 w-full h-full"
                  >
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.secondaryImageUrl`}
                      componentKey="HeroSlider"
                      elementKey="imageUrl"
                      label="Slide Main Image"
                      type="image"
                      defaultValue={activeSlide.secondaryImageUrl || activeSlide.imageUrl}
                    >
                      {(val) => (
                        <Image
                          decoding="async"
                          src={activeSlide.secondaryImageUrl || val || activeSlide.imageUrl || ''}
                          alt={activeSlide.headline || 'Timepiece showcase'}
                          fill
                          sizes="(max-width: 640px) 320px, (max-width: 1024px) 440px, 540px"
                          className="object-cover pointer-events-none transition-transform duration-[7000ms] ease-out group-hover:scale-105"
                          priority
                        />
                      )}
                    </EditableElement>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/15 pointer-events-none" />
                  </motion.div>
                </AnimatePresence>

                {/* Mobile Swipe Hint Pill (Only visible on touch/small viewports when multiple slides exist) */}
                {slides.length > 1 && (
                  <div className="sm:hidden absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[9px] uppercase tracking-widest text-neutral-300">
                    Swipe
                  </div>
                )}
              </motion.div>

              {/* Floating Picture-in-Picture Macro Detail Card (Responsive across Mobile & Desktop) */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={`pip-${current}`}
                  initial={{ opacity: 0, y: 24, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -16, scale: 0.94 }}
                  transition={{ duration: 0.55, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute -left-3 -bottom-4 sm:-left-7 sm:-bottom-7 lg:-left-10 lg:-bottom-10 z-20 w-[34%] sm:w-[38%] aspect-[4/5] bg-[#0a0a0a] border-[3px] sm:border-[6px] border-[#050505] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.95)] rounded-xl overflow-hidden group/pip ring-1 ring-white/10"
                >
                  <div className="relative w-full h-full">
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.productImageUrl`}
                      componentKey="HeroSlider"
                      elementKey="productImageUrl"
                      label="Slide Macro PIP Image"
                      type="image"
                      defaultValue={activeSlide.productImageUrl || activeSlide.imageUrl}
                    >
                      {(val) => (
                        <Image
                          decoding="async"
                          src={val}
                          alt="Macro detail view"
                          fill
                          sizes="(max-width: 640px) 120px, 200px"
                          className="object-cover transition-transform duration-700 group-hover/pip:scale-110"
                        />
                      )}
                    </EditableElement>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 to-transparent" />
                    <div className="absolute bottom-2 left-2.5 right-2.5 sm:bottom-3 sm:left-3.5 sm:right-3.5 flex items-center justify-between">
                      <div>
                        <ClockIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 mb-0.5" style={{ color: primary }} />
                        <p className="text-[8px] sm:text-[9px] text-white uppercase font-bold tracking-[0.16em] leading-tight">
                          Swiss Movement
                        </p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM TELEMETRY & NAVIGATION DOCK */}
      <div className="container mx-auto px-5 sm:px-8 lg:px-12 relative z-20 mt-4 sm:mt-6">
        <div className="flex items-center justify-between gap-4 border-t border-white/[0.08] pt-4 sm:pt-5">
          
          {/* Slide Progress Indicators */}
          <div className="flex items-center gap-4 sm:gap-7 overflow-x-auto no-scrollbar py-1">
            {slides.map((slide, i) => {
              const isActive = current === i;
              return (
                <button
                  key={slide.id || i}
                  type="button"
                  onClick={() => goToSlide(i)}
                  aria-label={`Go to slide ${i + 1}`}
                  aria-current={isActive ? 'true' : 'false'}
                  className={`group relative pb-2.5 text-left transition-colors duration-300 shrink-0 ${
                    isActive ? 'text-white' : 'text-neutral-500 hover:text-neutral-300'
                  }`}
                >
                  <div className="flex items-baseline gap-2">
                    <span className="text-[11px] font-mono tracking-tight font-semibold">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span
                      className={`text-[10px] uppercase font-bold tracking-[0.2em] transition-all duration-300 hidden md:inline-block ${
                        isActive
                          ? 'opacity-100 max-w-[140px] truncate'
                          : 'opacity-0 max-w-0 overflow-hidden'
                      }`}
                    >
                      {slide?.headline?.split(' ')[0] || 'Series'}
                    </span>
                  </div>

                  {/* Animated Linear Progress Track */}
                  <div className="absolute bottom-0 left-0 h-[2px] bg-white/10 w-full min-w-[28px] sm:min-w-[40px] overflow-hidden rounded-full">
                    {isActive && (
                      <motion.div
                        key={`progress-${current}-${isPaused}-${isHovered}`}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: isHovered || isPaused ? 0.35 : 1 }}
                        transition={{
                          duration: isHovered || isPaused ? 0.25 : autoAdvanceDelay / 1000,
                          ease: 'linear',
                        }}
                        className="h-full w-full origin-left"
                        style={{ backgroundColor: primary }}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Tactile Playback & Stepper Controls */}
          {slides.length > 1 && (
            <div className="flex items-center bg-white/[0.04] backdrop-blur-xl border border-white/10 rounded-full p-1 shadow-xl shrink-0">
              <button
                type="button"
                onClick={() => setIsPaused((prev) => !prev)}
                className="p-2 sm:p-2.5 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
                aria-label={isPaused ? 'Play slideshow' : 'Pause slideshow'}
              >
                {isPaused ? (
                  <PlayIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                ) : (
                  <PauseIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                )}
              </button>

              <div className="w-[1px] h-4 bg-white/10 mx-0.5" />

              <button
                type="button"
                onClick={prevSlide}
                className="p-2 sm:p-2.5 rounded-full text-neutral-300 hover:text-white hover:bg-white/10 transition-all active:scale-90"
                aria-label="Previous slide"
              >
                <ChevronLeftIcon className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={nextSlide}
                className="p-2 sm:p-2.5 rounded-full text-neutral-300 hover:text-white hover:bg-white/10 transition-all active:scale-90"
                aria-label="Next slide"
              >
                <ChevronRightIcon className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}