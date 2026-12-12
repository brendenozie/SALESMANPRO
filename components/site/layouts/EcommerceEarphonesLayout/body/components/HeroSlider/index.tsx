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
  CheckBadgeIcon,
  MusicalNoteIcon,
  ShieldCheckIcon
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
  productImageUrl?: string;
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

type AcousticMode = 'ANC Max' | 'Spatial 360°' | 'Transparency';

export default function PremiumHeroSlider({ heroSlides, themeSettings }: any) {
  const { buildUrl, isEditorMode } = useEditableContent();
  const primary = themeSettings?.primaryColor || '#2563eb';
  const secondary = themeSettings?.secondaryColor || '#f59e0b';

  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [acousticMode, setAcousticMode] = useState<AcousticMode>('ANC Max');

  const slides: SlideItem[] = heroSlides?.length ? heroSlides : DEFAULT_SLIDES;
  const activeSlide = slides[current] || slides[0];

  const nextSlide = useCallback(() => {
    setCurrent((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    setCurrent((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  // Auto-advance timer (pauses on hover, interaction, or editor mode)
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

  const modeConfig: Record<AcousticMode, { ringScale: number; glowOpacity: number; badge: string }> = {
    'ANC Max': { ringScale: 0.96, glowOpacity: 0.28, badge: '-45dB Isolation Active' },
    'Spatial 360°': { ringScale: 1.06, glowOpacity: 0.36, badge: 'Head-Tracked Soundstage' },
    Transparency: { ringScale: 1.01, glowOpacity: 0.2, badge: 'Natural Ambient Pass-Through' }
  };

  return (
    <section
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative min-h-[100svh] flex flex-col justify-between overflow-hidden bg-[#f8fafc] text-slate-950 dark:bg-[#050609] dark:text-white pt-16 sm:pt-20 pb-6 sm:pb-8 transition-colors duration-500 selection:bg-blue-500/20"
    >
      {/* Ambient Noise Texture & Micro-Acoustic Dot Matrix */}
      <div
        className="absolute inset-0 opacity-[0.04] dark:opacity-[0.07] pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)`,
          backgroundSize: '28px 28px'
        }}
      />

      {/* Dynamic Stage Aura */}
      <motion.div
        key={`glow-${current}-${acousticMode}`}
        initial={{ opacity: 0.15, scale: 0.88 }}
        animate={{
          opacity: modeConfig[acousticMode].glowOpacity,
          scale: modeConfig[acousticMode].ringScale
        }}
        transition={{ duration: 1.2, ease: 'easeOut' }}
        className="absolute top-[28%] lg:top-1/2 left-1/2 lg:left-[68%] -translate-x-1/2 -translate-y-1/2 w-[320px] sm:w-[540px] lg:w-[720px] h-[320px] sm:h-[540px] lg:h-[720px] blur-[115px] rounded-full pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${primary} 0%, ${secondary}55 50%, transparent 74%)`
        }}
      />

      {/* Editor Slide Switcher */}
      {isEditorMode && slides.length > 1 && (
        <div className="fixed sm:absolute top-4 right-4 z-50 flex items-center gap-1.5 bg-zinc-950/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/20 text-xs font-medium text-white shadow-2xl">
          <span className="text-white/50 text-[10px] uppercase tracking-widest mr-1">Slide</span>
          {slides.map((_, idx: number) => (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrent(idx)}
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                current === idx
                  ? 'bg-white text-black scale-105 shadow-sm'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* MAIN HERO CONTENT */}
      <div className="container mx-auto px-4 sm:px-8 lg:px-12 my-auto relative z-10 py-4 lg:py-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={current}
            initial="initial"
            animate="animate"
            exit="exit"
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.12}
            onDragEnd={(_, info) => {
              if (info.offset.x < -55) nextSlide();
              if (info.offset.x > 55) prevSlide();
            }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10 lg:gap-12 items-center touch-pan-y"
          >
            {/* LEFT COLUMN: EDITORIAL COPY, SPECS & CTAs */}
            <div className="lg:col-span-6 order-2 lg:order-1 text-center lg:text-left flex flex-col items-center lg:items-start">
              <motion.div
                variants={{
                  initial: { opacity: 0, y: 20 },
                  animate: { opacity: 1, y: 0 },
                  exit: { opacity: 0, y: -14 }
                }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="w-full"
              >
                {/* Eyebrow Pill */}
                <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/80 dark:bg-white/[0.06] backdrop-blur-md border border-slate-200/80 dark:border-white/10 shadow-sm mb-4 sm:mb-6">
                  <span className="relative flex h-2 w-2">
                    <span
                      className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                      style={{ backgroundColor: secondary }}
                    />
                    <span
                      className="relative inline-flex rounded-full h-2 w-2"
                      style={{ backgroundColor: secondary }}
                    />
                  </span>
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.subline`}
                    componentKey="HeroSlider"
                    elementKey="subline"
                    label="Slide Subtitle"
                    type="text"
                    defaultValue={activeSlide.subline || ''}
                  >
                    <span className="text-[11px] sm:text-xs font-bold tracking-[0.2em] uppercase text-slate-700 dark:text-white/85">
                      {activeSlide.subline}
                    </span>
                  </EditableElement>
                </div>

                {/* Proportional Fluid Display Headline */}
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.headline`}
                  componentKey="HeroSlider"
                  elementKey="headline"
                  label="Slide Headline"
                  type="multiline"
                  defaultValue={activeSlide.headline || ''}
                  className="block mb-4 sm:mb-6"
                >
                  {(val) => (
                    <h1 className="text-[clamp(2.35rem,6.5vw,5.15rem)] font-black leading-[0.94] tracking-[-0.03em]">
                      {(val || activeSlide.headline || '')
                        .split('$')
                        .map((part: string, i: number) => (
                          <span
                            key={i}
                            className={`block ${
                              i === 1
                                ? 'text-transparent bg-clip-text bg-gradient-to-r from-slate-900 via-slate-500 to-slate-900 dark:from-white dark:via-white/75 dark:to-white/35'
                                : 'text-slate-950 dark:text-white'
                            }`}
                          >
                            {part}
                          </span>
                        ))}
                    </h1>
                  )}
                </EditableElement>

                {/* Concise Value Proposition */}
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.badgeText`}
                  componentKey="HeroSlider"
                  elementKey="badgeText"
                  label="Slide Description"
                  type="text"
                  defaultValue={activeSlide.badgeText || ''}
                  className="block mb-6 sm:mb-8"
                >
                  <p className="text-sm sm:text-base lg:text-lg max-w-xl mx-auto lg:mx-0 leading-relaxed text-slate-600 dark:text-white/65 font-normal">
                    {activeSlide.badgeText}
                  </p>
                </EditableElement>

                {/* Mobile & Tablet Bento Spec Bar (Hidden on lg+ where floating stage cards appear) */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 max-w-md mx-auto lg:hidden mb-6 sm:mb-8">
                  <div className="flex items-center gap-3 p-3 sm:p-3.5 rounded-2xl bg-white/90 dark:bg-white/[0.05] backdrop-blur-md border border-slate-200/80 dark:border-white/10 shadow-sm text-left">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${secondary}20`, color: secondary }}
                    >
                      <BoltIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/45 truncate">
                        {activeSlide.specOneTitle || 'Fast Charge'}
                      </p>
                      <p className="text-xs sm:text-sm font-extrabold truncate">
                        {activeSlide.specOneValue || '5 min = 2 hrs'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-3 sm:p-3.5 rounded-2xl bg-white/90 dark:bg-white/[0.05] backdrop-blur-md border border-slate-200/80 dark:border-white/10 shadow-sm text-left">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${primary}20`, color: primary }}
                    >
                      <SpeakerWaveIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/45 truncate">
                        {activeSlide.specTwoTitle || 'Active ANC'}
                      </p>
                      <p className="text-xs sm:text-sm font-extrabold truncate">
                        {activeSlide.specTwoValue || '-45dB Depth'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Primary CTA Row */}
                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 sm:gap-5 w-full sm:w-auto">
                  <Link
                    href={buildUrl(activeSlide.ctaLink || '/earphonesecommerce/products')}
                    style={{
                      backgroundColor: primary,
                      boxShadow: `0 14px 30px -8px ${primary}66`
                    }}
                    className="group relative w-full sm:w-auto inline-flex items-center justify-center gap-3 px-7 sm:px-8 py-4 rounded-full font-bold text-sm sm:text-base text-white hover:brightness-110 active:scale-[0.98] transition-all duration-200"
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
                        <span>{activeSlide.ctaText}</span>
                        {activeSlide.priceTag && (
                          <span className="px-2.5 py-0.5 text-xs rounded-full bg-black/25 backdrop-blur-sm font-bold tracking-wide">
                            {activeSlide.priceTag}
                          </span>
                        )}
                        <ArrowLongRightIcon className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-1.5" />
                      </span>
                    </EditableElement>
                  </Link>

                  {/* Micro Trust Guarantee */}
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-white/55">
                    <ShieldCheckIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>2-Year Warranty • Free Express Delivery</span>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* RIGHT COLUMN: INTERACTIVE ACOUSTIC STAGE */}
            <div className="lg:col-span-6 order-1 lg:order-2 relative flex flex-col items-center justify-center">
              <div className="relative flex items-center justify-center w-full">
                {/* Concentric Acoustic Wave Rings (React to selected AcousticMode) */}
                <motion.div
                  animate={{ scale: modeConfig[acousticMode].ringScale }}
                  transition={{ duration: 0.7, ease: 'easeOut' }}
                  className="absolute w-[250px] h-[250px] sm:w-[390px] sm:h-[390px] lg:w-[470px] lg:h-[470px] rounded-full border border-slate-900/[0.07] dark:border-white/[0.08] pointer-events-none"
                />
                <div className="absolute w-[195px] h-[195px] sm:w-[305px] sm:h-[305px] lg:w-[365px] lg:h-[365px] rounded-full border border-dashed border-slate-900/[0.1] dark:border-white/[0.12] animate-[spin_48s_linear_infinite] pointer-events-none" />

                {/* Architectural Watermark */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden">
                  <span className="text-[5.5rem] sm:text-[9.5rem] xl:text-[12.5rem] font-black tracking-tighter text-slate-950/[0.03] dark:text-white/[0.03]">
                    ACOUSTIC
                  </span>
                </div>

                {/* Main Product Visual */}
                <motion.div
                  variants={{
                    initial: { opacity: 0, scale: 0.9, y: 18 },
                    animate: { opacity: 1, scale: 1, y: 0 },
                    exit: { opacity: 0, scale: 0.94, y: -16 }
                  }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  className="relative w-[min(72vw,285px)] sm:w-[390px] lg:w-[480px] aspect-square"
                >
                  <motion.div
                    animate={{ y: [0, -9, 0] }}
                    transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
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
                          alt={activeSlide.subline || 'Premium Wireless Earphones'}
                          fill
                          priority
                          sizes="(max-width: 640px) 285px, (max-width: 1024px) 390px, 480px"
                          className="object-contain rounded-3xl drop-shadow-[0_26px_36px_rgba(15,23,42,0.22)] dark:drop-shadow-[0_32px_48px_rgba(0,0,0,0.82)]"
                        />
                      )}
                    </EditableElement>
                  </motion.div>

                  {/* Live Audio Telemetry Pill (Top Left of Product) */}
                  <div className="flex items-center gap-2 absolute top-2 left-0 sm:top-4 sm:left-2 px-3 py-1.5 rounded-full backdrop-blur-xl bg-slate-950/80 dark:bg-white/10 text-white text-[11px] font-semibold border border-white/15 shadow-lg">
                    <SparklesIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="whitespace-nowrap">{modeConfig[acousticMode].badge}</span>
                    <span className="flex items-end gap-0.5 h-2.5 ml-0.5" aria-hidden="true">
                      <span className="w-0.5 h-1.5 bg-emerald-400 animate-bounce" />
                      <span className="w-0.5 h-2.5 bg-emerald-400 animate-pulse" />
                      <span className="w-0.5 h-1 bg-emerald-400 animate-bounce" />
                    </span>
                  </div>

                  {/* Desktop Floating Spec Card 1 (Top Right) */}
                  <motion.div
                    animate={{ y: [0, -10, 0] }}
                    transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
                    className="hidden lg:flex items-center gap-3.5 absolute top-8 -right-8 rounded-2xl p-3.5 pr-5 backdrop-blur-xl border shadow-2xl bg-white/85 border-slate-200/80 dark:bg-zinc-900/85 dark:border-white/15"
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${secondary}20`, color: secondary }}
                    >
                      <BoltIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-white/50">
                        {activeSlide.specOneTitle || 'Fast Charge'}
                      </p>
                      <p className="text-sm font-black">
                        {activeSlide.specOneValue || '5 min = 2 hrs'}
                      </p>
                    </div>
                  </motion.div>

                  {/* Desktop Floating Spec Card 2 (Bottom Left) */}
                  <motion.div
                    animate={{ y: [0, 10, 0] }}
                    transition={{ duration: 5.4, repeat: Infinity, ease: 'easeInOut', delay: 0.7 }}
                    className="hidden lg:flex items-center gap-3.5 absolute bottom-8 -left-8 rounded-2xl p-3.5 pr-5 backdrop-blur-xl border shadow-2xl bg-white/85 border-slate-200/80 dark:bg-zinc-900/85 dark:border-white/15"
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${primary}20`, color: primary }}
                    >
                      <SpeakerWaveIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-white/50">
                        {activeSlide.specTwoTitle || 'Active ANC'}
                      </p>
                      <p className="text-sm font-black">
                        {activeSlide.specTwoValue || '-45dB Depth'}
                      </p>
                    </div>
                  </motion.div>
                </motion.div>
              </div>

              {/* Interactive Sound Profile Switcher */}
              <div
                role="group"
                aria-label="Preview acoustic mode"
                className="mt-3 sm:mt-4 inline-flex items-center gap-1 p-1 rounded-full bg-white/80 dark:bg-white/[0.06] backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-sm"
              >
                {(['ANC Max', 'Spatial 360°', 'Transparency'] as AcousticMode[]).map((mode) => {
                  const active = acousticMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setAcousticMode(mode)}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm'
                          : 'text-slate-600 dark:text-white/60 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      {active && <MusicalNoteIcon className="w-3 h-3 text-amber-400 dark:text-blue-600" />}
                      <span>{mode}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* BOTTOM NAVIGATION DOCK & SERIES SELECTOR */}
      {slides.length > 1 && (
        <div className="relative z-20 pt-2">
          <div className="container mx-auto px-4 sm:px-8 lg:px-12 flex items-center justify-between gap-4">
            {/* Progress Segments & Quick Series Labels */}
            <div className="flex items-center gap-3 sm:gap-5 overflow-x-auto no-scrollbar">
              {slides.map((slide, i: number) => {
                const isActive = i === current;
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Go to slide ${i + 1}: ${slide.subline}`}
                    onClick={() => setCurrent(i)}
                    className="group flex flex-col items-start gap-1.5 py-1 text-left focus:outline-none shrink-0"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] font-mono font-bold transition-colors ${
                          isActive
                            ? 'text-slate-950 dark:text-white'
                            : 'text-slate-400 dark:text-white/35 group-hover:text-slate-700 dark:group-hover:text-white/70'
                        }`}
                      >
                        0{i + 1}
                      </span>
                      <span
                        className={`hidden md:inline text-xs font-semibold truncate max-w-[130px] transition-colors ${
                          isActive
                            ? 'text-slate-900 dark:text-white'
                            : 'text-slate-400 dark:text-white/40 group-hover:text-slate-700 dark:group-hover:text-white/70'
                        }`}
                      >
                        {slide.subline}
                      </span>
                    </div>

                    <div className="relative h-1 w-12 sm:w-20 md:w-28 rounded-full overflow-hidden bg-slate-900/10 dark:bg-white/15">
                      {isActive && (
                        <motion.div
                          key={`progress-${current}-${isPaused}`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{
                            duration: isEditorMode || isPaused ? 0.25 : AUTO_ADVANCE_DELAY / 1000,
                            ease: 'linear'
                          }}
                          style={{ backgroundColor: primary, transformOrigin: 'left' }}
                          className="absolute inset-0 rounded-full"
                        />
                      )}
                      {i < current && (
                        <div className="absolute inset-0 bg-slate-900/35 dark:bg-white/35" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Prev / Next Controls */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous slide"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border border-slate-200 dark:border-white/15 bg-white/85 dark:bg-white/[0.06] backdrop-blur-md hover:bg-slate-950 hover:text-white dark:hover:bg-white dark:hover:text-slate-950 transition-all active:scale-95 shadow-sm"
              >
                <ChevronLeftIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next slide"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border border-slate-200 dark:border-white/15 bg-white/85 dark:bg-white/[0.06] backdrop-blur-md hover:bg-slate-950 hover:text-white dark:hover:bg-white dark:hover:text-slate-950 transition-all active:scale-95 shadow-sm"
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