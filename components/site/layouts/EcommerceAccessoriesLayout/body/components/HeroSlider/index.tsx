'use client';

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { AnimatePresence, motion, PanInfo } from 'framer-motion';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  WrenchScrewdriverIcon,
  TagIcon,
  ArchiveBoxIcon,
  XMarkIcon,
  CheckBadgeIcon,
  ShieldCheckIcon,
  BoltIcon,
  PlayIcon,
  PauseIcon,
  SparklesIcon,
  ArrowUpRightIcon
} from '@heroicons/react/24/solid';
import Image from 'next/image';
import Link from 'next/link';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

// Custom Hook for Auto-Play functionality
const useAutoplay = (callback: () => void, delay: number | null) => {
  const savedCallback = React.useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (delay !== null) {
      const id = setInterval(() => savedCallback.current(), delay);
      return () => clearInterval(id);
    }
  }, [delay]);
};

// Directional slide animation variants
const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 48 : -48,
    opacity: 0,
    scale: 0.985
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -48 : 48,
    opacity: 0,
    scale: 0.985
  })
};

export default function AutomotiveHero({ heroSlides, themeSettings }: any) {
  const { buildUrl, isEditorMode } = useEditableContent();
  const primary = themeSettings?.primaryColor || '#F59E0B';

  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isHovered, setIsHovered] = useState(false);
  const [isManualPaused, setIsManualPaused] = useState(false);
  const [showSpecs, setShowSpecs] = useState(false);

  const defaultSlides = useMemo(
    () => [
      {
        imageUrl: 'https://images.unsplash.com/photo-1599908617830-466d62886a87',
        headline: 'ENGINEERED\nTO PERFORM.',
        badgeText:
          'Full-synthetic ester-fortified lubricants engineered for extreme thermal shear stability under sustained high-RPM load.',
        subline: 'PERFORMANCE CORE',
        ctaText: 'Explore Fluids',
        ctaLink: '/automotiveecommerce/fluids',
        color: primary,
        category: 'Maintenance',
        highlightMetric: '315°C Flash Point',
        specs: [
          { label: 'Viscosity Grade', value: 'SAE 5W-40 Full Synthetic' },
          { label: 'Thermal Threshold', value: 'Up to 315°C Flash Point' },
          { label: 'OEM Certifications', value: 'API SP / ACEA A3/B4' },
          { label: 'Protection Interval', value: '15,000 km / Track Rated' }
        ]
      },
      {
        imageUrl: 'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e',
        headline: 'ULTIMATE\nSTOPPING POWER.',
        badgeText:
          'Cross-drilled carbon-ceramic rotor assemblies delivering zero thermal fade and repeatable pedal modulation.',
        subline: 'CONTROL SYSTEMS',
        ctaText: 'Upgrade Brakes',
        ctaLink: '/automotiveecommerce/brakes',
        color: '#EF4444',
        category: 'Performance',
        highlightMetric: '-48% Unsprung Mass',
        specs: [
          { label: 'Rotor Composition', value: 'Carbon-Silicon Carbide Matrix' },
          { label: 'Weight Reduction', value: '-48% Unsprung Mass vs Iron' },
          { label: 'Operating Temp', value: 'Up to 950°C Continuous' },
          { label: 'Fitment', value: 'Direct Bolt-On / 6-Piston' }
        ]
      }
    ],
    [primary]
  );

  const slides = useMemo(() => {
    return heroSlides && heroSlides.length > 0 ? heroSlides : defaultSlides;
  }, [heroSlides, defaultSlides]);

  const paginate = useCallback(
    (newDirection: number) => {
      setShowSpecs(false);
      setDirection(newDirection);
      setCurrent((prev) => (prev + newDirection + slides.length) % slides.length);
    },
    [slides.length]
  );

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditorMode) return;
      if (e.key === 'ArrowRight') paginate(1);
      if (e.key === 'ArrowLeft') paginate(-1);
      if (e.key === 'Escape') setShowSpecs(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paginate, isEditorMode]);

  const isAutoplayBlocked = isHovered || isManualPaused || isEditorMode || showSpecs;

  // Auto-play logic
  useAutoplay(() => paginate(1), isAutoplayBlocked ? null : 7000);

  const activeSlide = slides[current] || defaultSlides[0];
  const accentColor = activeSlide.color || primary;

  const activeSpecs = activeSlide.specs || [
    { label: 'Grade', value: 'OEM+ Motorsport Spec' },
    { label: 'Warranty', value: '24-Month / Unlimited km' },
    { label: 'Compatibility', value: 'Direct Precision Fitment' },
    { label: 'Dispatch', value: 'Same-Day Express Shipping' }
  ];

  // Mobile swipe gesture handler
  const handleDragEnd = (_: any, info: PanInfo) => {
    if (isEditorMode) return;
    const swipeThreshold = 50;
    if (info.offset.x < -swipeThreshold) {
      paginate(1);
    } else if (info.offset.x > swipeThreshold) {
      paginate(-1);
    }
  };

  return (
    <section
      style={{ '--primary-color': accentColor } as React.CSSProperties}
      className="max-w-[1760px] mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-5 lg:py-6 bg-white dark:bg-[#09090b] transition-colors duration-300 select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="relative rounded-2xl sm:rounded-3xl lg:rounded-[2.25rem] overflow-hidden bg-gradient-to-br from-zinc-50 via-white to-zinc-100/90 dark:from-[#0c0c0e] dark:via-zinc-900/95 dark:to-[#09090b] shadow-2xl shadow-zinc-200/70 dark:shadow-black/60 min-h-[600px] sm:min-h-[620px] lg:min-h-[640px] xl:min-h-[680px] border border-zinc-200/90 dark:border-zinc-800/90 transition-all flex flex-col justify-between">
        {/* --- SUBTLE ARCHITECTURAL TELEMETRY GRID & GLOWS --- */}
        <div
          className="absolute inset-0 opacity-[0.045] dark:opacity-[0.075] pointer-events-none z-0"
          style={{
            backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
            backgroundSize: '48px 48px'
          }}
        />

        {/* Diagonal Motorsport Accent Beam */}
        <div
          className="hidden lg:block absolute -top-24 right-[18%] w-[260px] h-[140%] rotate-12 opacity-[0.06] dark:opacity-[0.11] pointer-events-none transition-colors duration-700 z-0"
          style={{
            background: `linear-gradient(180deg, transparent, ${accentColor}, transparent)`
          }}
        />

        {/* Primary Dynamic Radial Glow */}
        <div
          className="absolute -top-32 -right-32 w-[340px] sm:w-[540px] lg:w-[700px] h-[340px] sm:h-[540px] lg:h-[700px] rounded-full opacity-15 dark:opacity-25 blur-[110px] sm:blur-[150px] pointer-events-none transition-colors duration-1000 z-0"
          style={{ backgroundColor: accentColor }}
        />

        {/* Secondary Bottom-Left Depth Glow */}
        <div
          className="absolute -bottom-36 -left-24 w-[280px] sm:w-[440px] h-[280px] sm:h-[440px] rounded-full opacity-10 dark:opacity-15 blur-[120px] pointer-events-none transition-colors duration-1000 z-0"
          style={{ backgroundColor: accentColor }}
        />

        {/* --- TOP BAR: MOBILE CATEGORY PILL + EDITOR SLIDE SWITCHER --- */}
        <div className="relative z-30 flex items-center justify-between px-4 pt-4 sm:px-8 sm:pt-6 lg:hidden">
          <div className="inline-flex items-center gap-2 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-zinc-200/80 dark:border-zinc-800 shadow-sm">
            <span
              className="w-2 h-2 rounded-full animate-pulse"
              style={{ backgroundColor: accentColor }}
            />
            <span className="text-[10px] font-black text-zinc-900 dark:text-white uppercase tracking-[0.2em]">
              {activeSlide.category}
            </span>
          </div>

          <span className="font-mono text-xs font-bold text-zinc-500 dark:text-zinc-400 bg-white/70 dark:bg-zinc-900/70 px-2.5 py-1 rounded-full border border-zinc-200/60 dark:border-zinc-800">
            {String(current + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
          </span>
        </div>

        {/* Editor Slide Switcher */}
        {isEditorMode && slides.length > 1 && (
          <div className="absolute top-4 right-4 z-40 flex items-center gap-1.5 bg-zinc-950/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/15 text-xs font-medium text-white shadow-xl">
            <span className="text-white/60 text-[10px] uppercase tracking-wider mr-1">Slide</span>
            {slides.map((_: any, idx: number) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setDirection(idx > current ? 1 : -1);
                  setCurrent(idx);
                }}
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

        {/* --- MAIN SLIDE CONTENT AREA --- */}
        <AnimatePresence initial={false} custom={direction} mode="wait">
          <motion.div
            key={current}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            drag={isEditorMode ? false : 'x'}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.12}
            onDragEnd={handleDragEnd}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="w-full h-full flex flex-col lg:grid lg:grid-cols-12 flex-1 relative z-20 items-center"
          >
            {/* RIGHT COLUMN (MOBILE TOP): SHOWCASE STAGE */}
            <div className="relative w-full h-[240px] sm:h-[310px] md:h-[350px] lg:h-full flex items-center justify-center order-1 lg:order-2 col-span-12 lg:col-span-6 px-4 pt-2 pb-2 sm:p-8 lg:p-10 xl:p-12">
              <div className="relative w-full h-full max-w-[360px] sm:max-w-[460px] lg:max-w-[540px] xl:max-w-[600px] flex items-center justify-center">
                {/* Rotating Precision Engineering Outer Ring */}
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
                  className="absolute w-[220px] h-[220px] sm:w-[300px] sm:h-[300px] lg:w-[390px] lg:h-[390px] xl:w-[440px] xl:h-[440px] rounded-full border border-dashed border-zinc-300/80 dark:border-zinc-700/70 pointer-events-none"
                />

                {/* Inner Solid Telemetry Halo */}
                <div
                  className="absolute w-[180px] h-[180px] sm:w-[250px] sm:h-[250px] lg:w-[320px] lg:h-[320px] rounded-full border border-zinc-200/70 dark:border-zinc-800/80 pointer-events-none"
                />

                {/* Accent Backlight Bloom */}
                <div
                  className="absolute w-[170px] h-[170px] sm:w-[240px] sm:h-[240px] lg:w-[310px] lg:h-[310px] rounded-full opacity-20 dark:opacity-30 blur-2xl pointer-events-none transition-colors duration-700"
                  style={{ backgroundColor: accentColor }}
                />

                {/* Technical Corner Reticles */}
                <div className="hidden sm:block absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-zinc-300 dark:border-zinc-700 pointer-events-none" />
                <div className="hidden sm:block absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-zinc-300 dark:border-zinc-700 pointer-events-none" />
                <div className="hidden sm:block absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-zinc-300 dark:border-zinc-700 pointer-events-none" />
                <div className="hidden sm:block absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-zinc-300 dark:border-zinc-700 pointer-events-none" />

                {/* Floating Live Telemetry Callout Pill */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ delay: 0.35, duration: 0.45 }}
                  onClick={() => setShowSpecs((prev) => !prev)}
                  className="hidden sm:flex items-center gap-2 absolute top-6 right-6 z-20 px-3.5 py-2 rounded-xl bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-700/80 shadow-lg cursor-pointer hover:scale-105 transition-transform"
                >
                  <SparklesIcon className="w-4 h-4" style={{ color: accentColor }} />
                  <div className="text-left">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 leading-none">
                      Peak Rating
                    </p>
                    <p className="text-xs font-black text-zinc-900 dark:text-white mt-0.5">
                      {activeSlide.highlightMetric || activeSpecs[0]?.value}
                    </p>
                  </div>
                </motion.div>

                {/* Product Showcase Image */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  whileHover={{ scale: 1.035, y: -5 }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  className="relative w-full h-full flex items-center justify-center p-2 sm:p-4"
                >
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.imageUrl`}
                    componentKey="HeroSlider"
                    elementKey="imageUrl"
                    label="Slide Showcase Image"
                    type="image"
                    defaultValue={
                      activeSlide.productImageUrl || activeSlide.imageUrl || defaultSlides[0].imageUrl
                    }
                    className="w-full h-full relative"
                  >
                    {(val) => (
                      <Image
                        src={
                          activeSlide.productImageUrl ||
                          val ||
                          activeSlide.imageUrl ||
                          defaultSlides[0].imageUrl
                        }
                        alt={activeSlide.headline?.replace('\n', ' ') || 'Automotive Performance Part'}
                        fill
                        sizes="(max-width: 768px) 90vw, (max-width: 1200px) 50vw, 45vw"
                        className="object-contain rounded-2xl z-10 drop-shadow-[0_20px_34px_rgba(0,0,0,0.18)] dark:drop-shadow-[0_28px_52px_rgba(0,0,0,0.8)]"
                        priority
                        decoding="async"
                      />
                    )}
                  </EditableElement>
                </motion.div>
              </div>
            </div>

            {/* LEFT COLUMN (MOBILE BOTTOM): EDITORIAL & CONVERSION ENGINE */}
            <div className="relative z-20 flex flex-col justify-center order-2 lg:order-1 col-span-12 lg:col-span-6 px-5 pt-2 pb-24 sm:px-10 sm:pt-4 sm:pb-24 md:px-14 lg:py-12 lg:pl-14 lg:pr-4 xl:pl-20">
              {/* Eyebrow Metadata Row */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08 }}
                className="flex flex-wrap items-center gap-2.5 mb-3 sm:mb-4"
              >
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] sm:text-xs font-black uppercase tracking-[0.22em] bg-zinc-900/5 dark:bg-white/10 text-zinc-900 dark:text-white border border-zinc-200/80 dark:border-white/10">
                  <TagIcon
                    className="w-3.5 h-3.5 transition-colors duration-500"
                    style={{ color: accentColor }}
                  />
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.subline`}
                    componentKey="HeroSlider"
                    elementKey="subline"
                    label="Slide Subtitle"
                    type="text"
                    defaultValue={activeSlide.subline || ''}
                  >
                    <span>{activeSlide.subline}</span>
                  </EditableElement>
                </span>

                <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                  <span className="text-zinc-300 dark:text-zinc-700">/</span>
                  {activeSlide.category}
                </span>
              </motion.div>

              {/* Display Headline */}
              <EditableElement
                targetId={`home.hero-slider.slides.${current}.headline`}
                componentKey="HeroSlider"
                elementKey="headline"
                label="Slide Headline"
                type="multiline"
                defaultValue={activeSlide.headline || ''}
                className="block mb-3 sm:mb-4"
              >
                {(val) => (
                  <motion.h1
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.14, duration: 0.45 }}
                    className="text-3xl sm:text-5xl md:text-6xl xl:text-[68px] font-black text-zinc-950 dark:text-white leading-[0.96] tracking-tight uppercase"
                  >
                    {(val || activeSlide.headline || '').split('\n').map((textLine: string, i: number) => (
                      <span key={i} className="block">
                        {textLine}
                      </span>
                    ))}
                  </motion.h1>
                )}
              </EditableElement>

              {/* Value Proposition Copy */}
              <EditableElement
                targetId={`home.hero-slider.slides.${current}.badgeText`}
                componentKey="HeroSlider"
                elementKey="badgeText"
                label="Slide Description"
                type="text"
                defaultValue={activeSlide.badgeText || ''}
                className="block mb-5 sm:mb-6"
              >
                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 max-w-lg font-medium leading-relaxed"
                >
                  {activeSlide.badgeText}
                </motion.p>
              </EditableElement>

              {/* Inline Key Telemetry Strip (Top 2 Specs Preview) */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.26 }}
                className="grid grid-cols-2 gap-2.5 sm:gap-3 max-w-lg mb-5 sm:mb-6"
              >
                {activeSpecs.slice(0, 2).map((spec: { label: string; value: string }, idx: number) => (
                  <div
                    key={idx}
                    onClick={() => setShowSpecs(true)}
                    className="px-3.5 py-2.5 rounded-xl bg-white/75 dark:bg-zinc-900/70 backdrop-blur-sm border border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      {spec.label}
                    </p>
                    <p className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                      {spec.value}
                    </p>
                  </div>
                ))}
              </motion.div>

              {/* Micro Trust Badges */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.3 }}
                className="flex flex-wrap items-center gap-4 sm:gap-6 mb-6 sm:mb-7 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
              >
                <span className="flex items-center gap-1.5">
                  <CheckBadgeIcon className="w-4 h-4" style={{ color: accentColor }} />
                  OEM Fitment Guaranteed
                </span>
                <span className="flex items-center gap-1.5">
                  <BoltIcon className="w-4 h-4" style={{ color: accentColor }} />
                  Track Tested
                </span>
              </motion.div>

              {/* Action Buttons */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35 }}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 w-full max-w-lg"
              >
                <Link
                  href={buildUrl(activeSlide.ctaLink || '/automotiveecommerce/products')}
                  className="flex-1 sm:flex-initial"
                >
                  <motion.span
                    whileHover={{ scale: 1.02, y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    className="w-full sm:w-auto flex items-center justify-center gap-3 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-7 sm:px-8 py-3.5 sm:py-4 rounded-xl font-bold cursor-pointer shadow-lg shadow-zinc-950/15 dark:shadow-white/10 hover:opacity-95 transition-all group"
                  >
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.ctaText`}
                      componentKey="HeroSlider"
                      elementKey="ctaText"
                      label="Slide Button Text"
                      type="text"
                      defaultValue={activeSlide.ctaText || ''}
                    >
                      <span className="uppercase tracking-[0.15em] text-xs font-extrabold">
                        {activeSlide.ctaText}
                      </span>
                    </EditableElement>
                    <WrenchScrewdriverIcon
                      className="w-4 h-4 flex-shrink-0 transition-transform duration-300 group-hover:rotate-12"
                      style={{ color: accentColor }}
                    />
                  </motion.span>
                </Link>

                <button
                  type="button"
                  onClick={() => setShowSpecs((prev) => !prev)}
                  aria-expanded={showSpecs}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3.5 sm:py-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white/70 dark:bg-zinc-900/70 backdrop-blur-sm text-zinc-900 dark:text-zinc-100 font-bold uppercase tracking-[0.15em] text-xs hover:border-zinc-900 dark:hover:border-white transition-all group cursor-pointer"
                >
                  <ArchiveBoxIcon
                    className="w-4 h-4 flex-shrink-0 text-zinc-500 transition-colors"
                    style={{ color: showSpecs ? accentColor : undefined }}
                  />
                  <span>{showSpecs ? 'Hide Datasheet' : 'Full Specs'}</span>
                </button>
              </motion.div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* --- INTERACTIVE TECHNICAL SPECIFICATIONS OVERLAY --- */}
        <AnimatePresence>
          {showSpecs && (
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15, scale: 0.98 }}
              transition={{ duration: 0.25 }}
              className="absolute inset-x-4 bottom-20 sm:inset-x-8 sm:bottom-24 lg:inset-x-auto lg:right-12 lg:bottom-24 lg:w-[460px] z-40 rounded-2xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-zinc-200/80 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <ShieldCheckIcon className="w-5 h-5" style={{ color: accentColor }} />
                  <div>
                    <span className="block text-xs font-black uppercase tracking-[0.2em] text-zinc-900 dark:text-white">
                      Technical Datasheet
                    </span>
                    <span className="block text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                      {activeSlide.subline} • {activeSlide.category}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSpecs(false)}
                  aria-label="Close specifications"
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <XMarkIcon className="w-4 h-4" />
                </button>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeSpecs.map((spec: { label: string; value: string }, idx: number) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/80 border border-zinc-200/70 dark:border-zinc-800/80"
                  >
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-0.5">
                      {spec.label}
                    </dt>
                    <dd className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-zinc-100">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="mt-4 pt-3 border-t border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  Verified OEM+ tolerances
                </span>
                <Link
                  href={buildUrl(activeSlide.ctaLink || '/automotiveecommerce/products')}
                  className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider hover:underline"
                  style={{ color: accentColor }}
                >
                  <span>Shop Compatible Parts</span>
                  <ArrowUpRightIcon className="w-3.5 h-3.5" />
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* --- BOTTOM TELEMETRY & NAVIGATION HUD --- */}
        <div className="absolute bottom-4 inset-x-4 sm:bottom-5 sm:inset-x-8 lg:inset-x-14 xl:inset-x-20 flex items-center justify-between z-30 pointer-events-none">
          {/* Desktop Slide Telemetry Index + Play/Pause Control */}
          <div className="hidden lg:flex items-center gap-3 pointer-events-auto bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md px-3.5 py-2 rounded-full border border-zinc-200/80 dark:border-zinc-800/80 shadow-sm">
            <button
              type="button"
              onClick={() => setIsManualPaused((prev) => !prev)}
              aria-label={isManualPaused ? 'Resume slideshow' : 'Pause slideshow'}
              className="w-6 h-6 rounded-full flex items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:scale-105 transition-transform cursor-pointer"
            >
              {isManualPaused ? (
                <PlayIcon className="w-3 h-3" style={{ color: accentColor }} />
              ) : (
                <PauseIcon className="w-3 h-3" style={{ color: accentColor }} />
              )}
            </button>

            <div className="flex items-center gap-1.5 font-mono text-xs">
              <span className="font-extrabold text-zinc-900 dark:text-white">
                {String(current + 1).padStart(2, '0')}
              </span>
              <span className="text-zinc-300 dark:text-zinc-700">/</span>
              <span className="font-semibold text-zinc-400 dark:text-zinc-500">
                {String(slides.length).padStart(2, '0')}
              </span>
            </div>

            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 pl-2.5 border-l border-zinc-200 dark:border-zinc-800 max-w-[180px] truncate">
              {activeSlide.subline}
            </span>
          </div>

          {/* Unified Progress Bars + Prev/Next Controls */}
          <div className="w-full lg:w-auto flex items-center justify-between lg:justify-end gap-4 sm:gap-5 pointer-events-auto bg-white/85 dark:bg-zinc-950/85 backdrop-blur-xl px-3.5 py-2 sm:px-4 sm:py-2 rounded-full border border-zinc-200/80 dark:border-zinc-800/80 shadow-lg">
            {/* Interactive Slide Progress Indicators */}
            <div className="flex items-center gap-2 pl-1">
              {slides.map((_: any, i: number) => {
                const isActive = current === i;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setShowSpecs(false);
                      setDirection(i > current ? 1 : -1);
                      setCurrent(i);
                    }}
                    className="relative h-2 rounded-full focus:outline-none group overflow-hidden transition-all duration-300 cursor-pointer"
                    style={{ width: isActive ? '40px' : '10px' }}
                    aria-label={`Jump to slide ${i + 1}`}
                  >
                    <span className="absolute inset-0 bg-zinc-200 dark:bg-zinc-800 rounded-full" />
                    {isActive ? (
                      <motion.span
                        key={`${current}-${isAutoplayBlocked}`}
                        initial={{ width: 0 }}
                        animate={{ width: '100%' }}
                        transition={{
                          duration: isAutoplayBlocked ? 0.3 : 7,
                          ease: isAutoplayBlocked ? 'easeOut' : 'linear'
                        }}
                        className="absolute inset-y-0 left-0 rounded-full z-10"
                        style={{ backgroundColor: accentColor }}
                      />
                    ) : (
                      <span className="absolute inset-0 bg-zinc-400 dark:bg-zinc-600 opacity-0 group-hover:opacity-100 transition-opacity rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Prev / Next Buttons */}
            <div className="flex items-center gap-1.5">
              <NavBtn
                icon={<ChevronLeftIcon className="w-4 h-4 sm:w-5 sm:h-5" />}
                onClick={() => paginate(-1)}
                ariaLabel="Previous slide"
              />
              <NavBtn
                icon={<ChevronRightIcon className="w-4 h-4 sm:w-5 sm:h-5" />}
                onClick={() => paginate(1)}
                ariaLabel="Next slide"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function NavBtn({
  icon,
  onClick,
  ariaLabel
}: {
  icon: React.ReactNode;
  onClick: () => void;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="p-2 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-950 dark:hover:bg-white hover:text-white dark:hover:text-zinc-950 transition-all active:scale-95 focus:outline-none cursor-pointer"
    >
      {icon}
    </button>
  );
}