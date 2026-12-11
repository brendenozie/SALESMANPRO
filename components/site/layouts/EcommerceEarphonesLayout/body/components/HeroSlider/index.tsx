'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLongRightIcon,
  SpeakerWaveIcon,
  BoltIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  SparklesIcon,
  CheckBadgeIcon
} from '@heroicons/react/24/outline';
import Image from 'next/image';
import Link from 'next/link';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

const AUTO_ADVANCE_DELAY = 7500;

interface SlideItem {
  subline: string;
  headline: string;
  badgeText: string;
  imageUrl: string;
  ctaText: string;
  ctaLink: string;
  priceTag?: string;
  specOneTitle?: string;
  specOneValue?: string;
  specTwoTitle?: string;
  specTwoValue?: string;
}

const DEFAULT_SLIDES: SlideItem[] = [
  {
    subline: 'Flagship Wireless Earbuds',
    headline: 'PURE SOUND. $UNFILTERED.',
    badgeText:
      'Custom 11mm bio-cellulose drivers paired with adaptive hybrid noise cancellation and 40-hour total battery life.',
    imageUrl:
      'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=1200&q=85',
    ctaText: 'Shop Apex Buds Pro',
    ctaLink: '/earphonesecommerce/products',
    priceTag: '$249',
    specOneTitle: 'Fast Charge',
    specOneValue: '5 min = 2 hrs',
    specTwoTitle: 'Hybrid ANC',
    specTwoValue: '-45dB Depth'
  },
  {
    subline: 'Studio Reference Series',
    headline: 'FEEL EVERY $FREQUENCY.',
    badgeText:
      'Lossless LDAC & aptX Adaptive audio engineered with dual balanced armatures for crystal-clear vocals and sub-bass.',
    imageUrl:
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1200&q=85',
    ctaText: 'Explore Studio Line',
    ctaLink: '/earphonesecommerce/products',
    priceTag: '$329',
    specOneTitle: 'Hi-Res Audio',
    specOneValue: '24-bit / 96kHz',
    specTwoTitle: 'Battery Life',
    specTwoValue: '48 Hrs Total'
  },
  {
    subline: 'Ultralight Sport Edition',
    headline: 'ZERO LIMITS. $ZERO SLIP.',
    badgeText:
      'IP68 sweatproof titanium acoustic housing with secure ergonomic ear-fins built for marathon runs and intense sessions.',
    imageUrl:
      'https://images.unsplash.com/photo-1606220588913-b3aacb4d2f46?auto=format&fit=crop&w=1200&q=85',
    ctaText: 'Shop Pulse Sport',
    ctaLink: '/earphonesecommerce/products',
    priceTag: '$179',
    specOneTitle: 'Weatherproof',
    specOneValue: 'IP68 Rated',
    specTwoTitle: 'Featherweight',
    specTwoValue: '4.6g Per Bud'
  }
];

export default function PremiumHeroSlider({ heroSlides, themeSettings }: any) {
  const { buildUrl, isEditorMode } = useEditableContent();
  const primary = themeSettings?.primaryColor || '#2563eb';
  const secondary = themeSettings?.secondaryColor || '#f59e0b';

  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const slides: SlideItem[] = heroSlides?.length ? heroSlides : DEFAULT_SLIDES;
  const activeSlide = slides[current] || slides[0];

  const nextSlide = useCallback(() => {
    setCurrent((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    setCurrent((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  // Auto-advance timer (pauses on hover or in editor mode)
  useEffect(() => {
    if (isEditorMode || isPaused || slides.length <= 1) return;
    const timer = setInterval(nextSlide, AUTO_ADVANCE_DELAY);
    return () => clearInterval(timer);
  }, [current, slides.length, isEditorMode, isPaused, nextSlide]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') nextSlide();
      if (e.key === 'ArrowLeft') prevSlide();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [nextSlide, prevSlide]);

  return (
    <section
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative min-h-[100svh] flex items-center overflow-hidden bg-slate-50 text-gray-900 dark:bg-[#050608] dark:text-white pt-20 pb-24 lg:py-16 transition-colors duration-300"
    >
      {/* Subtle Acoustic Grid & Radial Stage Glow */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)`,
          backgroundSize: '32px 32px'
        }}
      />
      <motion.div
        key={`glow-${current}`}
        initial={{ opacity: 0.15, scale: 0.9 }}
        animate={{ opacity: 0.25, scale: 1.05 }}
        transition={{ duration: 1.5 }}
        className="absolute top-1/2 left-1/2 lg:left-[68%] -translate-x-1/2 -translate-y-1/2 w-[340px] sm:w-[540px] lg:w-[680px] h-[340px] sm:h-[540px] lg:h-[680px] blur-[110px] rounded-full pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${primary} 0%, ${secondary}40 55%, transparent 75%)`
        }}
      />

      {/* Editor Slide Switcher */}
      {isEditorMode && slides.length > 1 && (
        <div className="absolute top-4 right-4 z-40 flex items-center gap-1.5 bg-black/85 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/20 text-xs font-medium text-white shadow-xl">
          <span className="text-white/60 text-[10px] uppercase tracking-wider mr-1">Slide</span>
          {slides.map((_, idx: number) => (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrent(idx)}
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                current === idx
                  ? 'bg-white text-black scale-110 shadow-sm'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              #{idx + 1}
            </button>
          ))}
        </div>
      )}

      <div className="container mx-auto px-5 sm:px-8 lg:px-12 relative z-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={current}
            initial="initial"
            animate="animate"
            exit="exit"
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.15}
            onDragEnd={(_, info) => {
              if (info.offset.x < -60) nextSlide();
              if (info.offset.x > 60) prevSlide();
            }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center touch-pan-y"
          >
            {/* LEFT COLUMN: COPY & CTAs */}
            <div className="lg:col-span-6 order-2 lg:order-1 text-center lg:text-left">
              <motion.div
                variants={{
                  initial: { opacity: 0, y: 24 },
                  animate: { opacity: 1, y: 0 },
                  exit: { opacity: 0, y: -16 }
                }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              >
                {/* Eyebrow Badge */}
                <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.07] border border-black/10 dark:border-white/10 mb-5 sm:mb-6">
                  <span
                    className="w-2 h-2 rounded-full animate-pulse"
                    style={{ backgroundColor: secondary }}
                  />
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.subline`}
                    componentKey="HeroSlider"
                    elementKey="subline"
                    label="Slide Subtitle"
                    type="text"
                    defaultValue={activeSlide.subline || ''}
                  >
                    <span className="text-[11px] sm:text-xs font-bold tracking-[0.22em] uppercase text-gray-700 dark:text-white/80">
                      {activeSlide.subline}
                    </span>
                  </EditableElement>
                </div>

                {/* Headline */}
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.headline`}
                  componentKey="HeroSlider"
                  elementKey="headline"
                  label="Slide Headline"
                  type="multiline"
                  defaultValue={activeSlide.headline || ''}
                  className="block mb-5 sm:mb-6"
                >
                  {(val) => (
                    <h1 className="text-4xl sm:text-6xl xl:text-[5.25rem] font-black leading-[0.94] tracking-tight">
                      {(val || activeSlide.headline || '')
                        .split('$')
                        .map((part: string, i: number) => (
                          <span
                            key={i}
                            className={`block ${
                              i === 1
                                ? `text-transparent bg-clip-text bg-gradient-to-r from-gray-900 via-gray-600 to-gray-900 dark:from-white dark:via-white/70 dark:to-white/40`
                                : 'text-gray-900 dark:text-white'
                            }`}
                          >
                            {part}
                          </span>
                        ))}
                    </h1>
                  )}
                </EditableElement>

                {/* Description */}
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.badgeText`}
                  componentKey="HeroSlider"
                  elementKey="badgeText"
                  label="Slide Description"
                  type="text"
                  defaultValue={activeSlide.badgeText || ''}
                  className="block mb-7 sm:mb-9"
                >
                  <p className="text-base sm:text-lg max-w-lg mx-auto lg:mx-0 leading-relaxed text-gray-600 dark:text-white/60">
                    {activeSlide.badgeText}
                  </p>
                </EditableElement>

                {/* Mobile Compact Spec Strip (Visible on < md screens) */}
                <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto lg:mx-0 mb-8 md:hidden">
                  <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-white/80 dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-left">
                    <BoltIcon className="w-5 h-5 text-amber-500 shrink-0" />
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        {activeSlide.specOneTitle || 'Fast Charge'}
                      </p>
                      <p className="text-xs font-extrabold">
                        {activeSlide.specOneValue || '5 min = 2 hrs'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-white/80 dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-left">
                    <SpeakerWaveIcon className="w-5 h-5 text-blue-500 shrink-0" />
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        {activeSlide.specTwoTitle || 'Active ANC'}
                      </p>
                      <p className="text-xs font-extrabold">
                        {activeSlide.specTwoValue || '-45dB Depth'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Primary CTA & Trust Signals */}
                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 sm:gap-6">
                  <Link
                    href={buildUrl(activeSlide.ctaLink || '/earphonesecommerce/products')}
                    style={{ backgroundColor: primary }}
                    className="group w-full sm:w-auto inline-flex items-center justify-center gap-3 px-8 py-4 rounded-full font-bold text-white shadow-lg shadow-blue-600/25 hover:brightness-110 active:scale-[0.98] transition-all"
                  >
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.ctaText`}
                      componentKey="HeroSlider"
                      elementKey="ctaText"
                      label="Slide Button Text"
                      type="text"
                      defaultValue={activeSlide.ctaText || 'Explore the Series'}
                    >
                      <span className="flex items-center gap-2.5">
                        {activeSlide.ctaText}
                        {activeSlide.priceTag && (
                          <span className="px-2 py-0.5 text-xs rounded-full bg-black/20 font-semibold">
                            {activeSlide.priceTag}
                          </span>
                        )}
                        <ArrowLongRightIcon className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-1.5" />
                      </span>
                    </EditableElement>
                  </Link>

                  <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-gray-600 dark:text-white/60">
                    <CheckBadgeIcon className="w-5 h-5 text-emerald-500 shrink-0" />
                    <span>2-Year Warranty • Free Express Shipping</span>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* RIGHT COLUMN: PRODUCT SHOWCASE STAGE */}
            <div className="lg:col-span-6 order-1 lg:order-2 relative flex items-center justify-center">
              {/* Decorative Acoustic Ring */}
              <div className="absolute w-[260px] h-[260px] sm:w-[400px] sm:h-[400px] lg:w-[480px] lg:h-[480px] rounded-full border border-black/[0.06] dark:border-white/[0.08] pointer-events-none" />
              <div className="absolute w-[200px] h-[200px] sm:w-[310px] sm:h-[310px] lg:w-[370px] lg:h-[370px] rounded-full border border-dashed border-black/[0.08] dark:border-white/[0.1] animate-[spin_40s_linear_infinite] pointer-events-none" />

              {/* Watermark Backdrop Typography */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden">
                <span className="text-[6.5rem] sm:text-[11rem] xl:text-[13.5rem] font-black tracking-tighter text-black/[0.035] dark:text-white/[0.03]">
                  SOUND
                </span>
              </div>

              {/* Product Image Container */}
              <motion.div
                variants={{
                  initial: { opacity: 0, scale: 0.88, y: 20 },
                  animate: { opacity: 1, scale: 1, y: 0 },
                  exit: { opacity: 0, scale: 0.94, y: -20 }
                }}
                transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                className="relative w-full max-w-[300px] sm:max-w-[430px] lg:max-w-[520px] aspect-square"
              >
                <motion.div
                  animate={{ y: [0, -10, 0] }}
                  transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative w-full h-full"
                >
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.imageUrl`}
                    componentKey="HeroSlider"
                    elementKey="imageUrl"
                    label="Slide Product Image"
                    type="image"
                    defaultValue={activeSlide.productImageUrl || activeSlide.imageUrl || ''}
                    className="w-full h-full"
                  >
                    {(val) => (
                      <Image
                        decoding="async"
                        src={activeSlide.productImageUrl || val || activeSlide.imageUrl || ''}
                        alt={activeSlide.subline || 'Premium Earphones'}
                        fill
                        priority
                        sizes="(max-width: 640px) 300px, (max-width: 1024px) 430px, 520px"
                        className="object-contain rounded-3xl drop-shadow-[0_28px_38px_rgba(0,0,0,0.28)] dark:drop-shadow-[0_32px_45px_rgba(0,0,0,0.75)]"
                      />
                    )}
                  </EditableElement>
                </motion.div>

                {/* Desktop Floating Spec Card 1 */}
                <motion.div
                  animate={{ y: [0, -12, 0] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="hidden md:flex items-center gap-3.5 absolute top-6 -right-4 lg:-right-6 rounded-2xl p-4 backdrop-blur-xl border shadow-xl bg-white/80 border-black/10 dark:bg-zinc-900/80 dark:border-white/15"
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-500">
                    <BoltIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-white/50">
                      {activeSlide.specOneTitle || 'Fast Charge'}
                    </p>
                    <p className="text-base font-black">
                      {activeSlide.specOneValue || '5 min = 2 hrs'}
                    </p>
                  </div>
                </motion.div>

                {/* Desktop Floating Spec Card 2 */}
                <motion.div
                  animate={{ y: [0, 12, 0] }}
                  transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
                  className="hidden md:flex items-center gap-3.5 absolute bottom-8 -left-4 lg:-left-6 rounded-2xl p-4 backdrop-blur-xl border shadow-xl bg-white/80 border-black/10 dark:bg-zinc-900/80 dark:border-white/15"
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-500/15 flex items-center justify-center text-blue-500">
                    <SpeakerWaveIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-white/50">
                      {activeSlide.specTwoTitle || 'Active ANC'}
                    </p>
                    <p className="text-base font-black">
                      {activeSlide.specTwoValue || '-45dB Depth'}
                    </p>
                  </div>
                </motion.div>

                {/* Live Soundwave Pill Badge */}
                <div className="hidden sm:flex items-center gap-2 absolute top-6 left-4 px-3.5 py-2 rounded-full backdrop-blur-md bg-black/75 text-white text-xs font-semibold border border-white/15 shadow-lg">
                  <SparklesIcon className="w-3.5 h-3.5 text-amber-400" />
                  <span>Spatial Audio Ready</span>
                  <span className="flex items-end gap-0.5 h-3 ml-1">
                    <span className="w-0.5 h-2 bg-emerald-400 animate-bounce" />
                    <span className="w-0.5 h-3 bg-emerald-400 animate-pulse" />
                    <span className="w-0.5 h-1.5 bg-emerald-400 animate-bounce" />
                  </span>
                </div>
              </motion.div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* BOTTOM SLIDER CONTROLS & PROGRESS BAR */}
      {slides.length > 1 && (
        <div className="absolute bottom-6 sm:bottom-8 inset-x-0 z-20">
          <div className="container mx-auto px-5 sm:px-8 lg:px-12 flex items-center justify-between">
            {/* Horizontal Segmented Progress Bars */}
            <div className="flex items-center gap-2.5 sm:gap-3">
              {slides.map((_, i: number) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Go to slide ${i + 1}`}
                  onClick={() => setCurrent(i)}
                  className="group py-2 focus:outline-none"
                >
                  <div className="relative h-1.5 w-10 sm:w-14 rounded-full overflow-hidden bg-black/15 dark:bg-white/15 transition-all group-hover:h-2">
                    {i === current && (
                      <motion.div
                        key={`progress-${current}-${isPaused}`}
                        initial={{ width: '0%' }}
                        animate={{ width: isPaused ? '100%' : '100%' }}
                        transition={{
                          duration: isEditorMode || isPaused ? 0.3 : AUTO_ADVANCE_DELAY / 1000,
                          ease: 'linear'
                        }}
                        style={{ backgroundColor: primary }}
                        className="absolute inset-y-0 left-0 rounded-full"
                      />
                    )}
                    {i < current && (
                      <div className="absolute inset-0 bg-black/40 dark:bg-white/40" />
                    )}
                  </div>
                </button>
              ))}
              <span className="ml-2 text-xs font-mono font-semibold text-gray-500 dark:text-white/40">
                0{current + 1} <span className="opacity-40">/</span> 0{slides.length}
              </span>
            </div>

            {/* Prev / Next Navigation Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous slide"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border border-black/10 dark:border-white/15 bg-white/80 dark:bg-white/5 backdrop-blur-md hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-all active:scale-95"
              >
                <ChevronLeftIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next slide"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border border-black/10 dark:border-white/15 bg-white/80 dark:bg-white/5 backdrop-blur-md hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-all active:scale-95"
              >
                <ChevronRightIcon className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}