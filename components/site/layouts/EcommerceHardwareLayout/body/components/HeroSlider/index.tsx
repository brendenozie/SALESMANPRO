'use client';

import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { AnimatePresence, motion, PanInfo } from 'framer-motion';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  WrenchScrewdriverIcon,
  DocumentTextIcon,
  ShieldCheckIcon,
  ArrowUpRightIcon,
  PauseIcon,
  PlayIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import Image from 'next/image';
import Link from 'next/link';
import SidebarCard from '../SidebarCard';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

interface SlideItem {
  imageUrl: string;
  productImageUrl?: string | null;
  headline: string;
  badgeText: string;
  subline: string;
  ctaText: string;
  ctaLink: string;
  secondaryCtaText?: string;
  secondaryCtaLink?: string;
  color?: string;
  specs?: string[];
  modelCode?: string;
}

interface ThemeSettings {
  primaryColor?: string;
}

interface HardwareHeroSliderProps {
  heroSlides?: SlideItem[];
  themeSettings?: ThemeSettings;
}

const SLIDE_DURATION_MS = 6500;

export default function HardwareHeroSlider({
  heroSlides,
  themeSettings,
}: HardwareHeroSliderProps) {
  const { buildUrl, isEditorMode } = useEditableContent();
  const primary = themeSettings?.primaryColor || '#F59E0B';

  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [manualPause, setManualPause] = useState(false);
  const containerRef = useRef<HTMLElement>(null);

  const defaultSlides: SlideItem[] = useMemo(
    () => [
      {
        imageUrl: 'https://images.unsplash.com/photo-1504148455328-c376907d081c',
        headline: 'Built For\nPrecision.',
        badgeText:
          'High-torque brushless engineering designed for continuous jobsite endurance and zero-downtime reliability.',
        subline: 'INDUSTRIAL SERIES 2026',
        ctaText: 'Shop Power Tools',
        ctaLink: '/hardwareecommerce/powertools',
        secondaryCtaText: 'Spec Sheets',
        secondaryCtaLink: '/hardwareecommerce/specs',
        color: primary,
        specs: ['20V Max XR', 'Brushless Motor', '4.0Ah Li-Ion'],
        modelCode: 'XR-9200 PRO',
      },
      {
        imageUrl: 'https://images.unsplash.com/photo-1581092921461-eab62e97a780',
        headline: 'Reinforce\nYour Vision.',
        badgeText:
          'Certified structural steel, heavy-duty anchors, and site-ready materials staged for rapid bulk dispatch.',
        subline: 'CONSTRUCTION GRADE',
        ctaText: 'View Materials',
        ctaLink: '/hardwareecommerce/construction',
        secondaryCtaText: 'Bulk Quotes',
        secondaryCtaLink: '/hardwareecommerce/specs',
        color: '#0EA5E9',
        specs: ['ASTM Certified', 'Anti-Corrosion', 'Same-Day Dispatch'],
        modelCode: 'ST-440 HEAVY',
      },
    ],
    [primary]
  );

  const slides: SlideItem[] = useMemo(() => {
    return heroSlides && heroSlides.length > 0 ? heroSlides : defaultSlides;
  }, [heroSlides, defaultSlides]);

  // Keep index safe if slides array dynamically shrinks in editor mode
  useEffect(() => {
    if (current >= slides.length) {
      setCurrent(0);
    }
  }, [slides.length, current]);

  const paginate = useCallback(
    (newDirection: number) => {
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

  const effectivePaused = isPaused || manualPause || isEditorMode || slides.length <= 1;

  // Auto-advance timer
  useEffect(() => {
    if (effectivePaused) return;
    const timer = setInterval(() => paginate(1), SLIDE_DURATION_MS);
    return () => clearInterval(timer);
  }, [effectivePaused, paginate, current]);

  // Keyboard navigation when focused or hovered
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditorMode) return;
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') paginate(-1);
      if (e.key === 'ArrowRight') paginate(1);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paginate, isEditorMode]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const swipeThreshold = 45;
    const velocityThreshold = 300;
    if (info.offset.x < -swipeThreshold || info.velocity.x < -velocityThreshold) {
      paginate(1);
    } else if (info.offset.x > swipeThreshold || info.velocity.x > velocityThreshold) {
      paginate(-1);
    }
  };

  const activeSlide = slides[current] || defaultSlides[0];
  const accentColor = activeSlide.color || primary;

  return (
    <section
      ref={containerRef}
      aria-roledescription="carousel"
      aria-label="Featured Hardware Showcase"
      className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 md:px-6 lg:px-8 py-3 sm:py-5 lg:py-6 bg-white dark:bg-[#09090b] transition-colors duration-300"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 lg:gap-6 items-stretch">
        {/* =====================================================================
            MAIN HERO STAGE (9 Columns on Large Screens)
        ====================================================================== */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onFocus={() => setIsPaused(true)}
          onBlur={() => setIsPaused(false)}
          className="lg:col-span-9 relative rounded-2xl sm:rounded-3xl lg:rounded-[2.25rem] overflow-hidden bg-gradient-to-br from-zinc-50 via-white to-zinc-100/90 dark:from-zinc-900 dark:via-[#111114] dark:to-zinc-950 border border-zinc-200/90 dark:border-zinc-800/90 shadow-lg dark:shadow-2xl flex flex-col justify-between min-h-[480px] sm:min-h-[530px] lg:min-h-[580px] xl:min-h-[630px]"
        >
          {/* Dynamic Radial Spotlight */}
          <div
            className="absolute -right-20 -top-20 sm:-right-28 sm:-top-28 w-[280px] h-[280px] sm:w-[460px] sm:h-[460px] lg:w-[560px] lg:h-[560px] rounded-full blur-[90px] sm:blur-[120px] opacity-20 dark:opacity-25 pointer-events-none transition-colors duration-700"
            style={{ backgroundColor: accentColor }}
          />
          <div
            className="hidden sm:block absolute -left-24 -bottom-24 w-[320px] h-[320px] rounded-full blur-[110px] opacity-10 dark:opacity-15 pointer-events-none transition-colors duration-700"
            style={{ backgroundColor: accentColor }}
          />

          {/* Precision Blueprint Grid Overlay */}
          <div
            className="absolute inset-0 opacity-[0.035] dark:opacity-[0.065] pointer-events-none text-zinc-900 dark:text-white"
            style={{
              backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
              backgroundSize: '36px 36px',
            }}
          />

          {/* Top Technical Telemetry Bar (Compact on Mobile, Rich on Desktop) */}
          <div className="relative z-30 flex items-center justify-between px-4 pt-4 sm:px-8 sm:pt-6 md:px-12 lg:px-14 xl:px-16">
            <div className="flex items-center gap-2.5 text-[10px] sm:text-[11px] font-mono tracking-wider text-zinc-400 dark:text-zinc-500 select-none">
              <span
                className="inline-block w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: accentColor }}
              />
              <span>SPEC // 0{current + 1}</span>
              {activeSlide.modelCode && (
                <>
                  <span className="opacity-40">/</span>
                  <span className="font-semibold text-zinc-600 dark:text-zinc-400">
                    {activeSlide.modelCode}
                  </span>
                </>
              )}
            </div>

            {/* Editor Mode Slide Selector OR Autoplay Toggle */}
            {isEditorMode && slides.length > 1 ? (
              <div className="flex items-center gap-1.5 bg-zinc-950/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/15 text-xs font-medium text-white shadow-xl">
                <span className="text-white/50 text-[10px] uppercase tracking-wider mr-1">
                  Slide
                </span>
                {slides.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => goToSlide(idx)}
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
            ) : (
              slides.length > 1 && (
                <button
                  type="button"
                  onClick={() => setManualPause((p) => !p)}
                  aria-label={manualPause ? 'Resume slideshow' : 'Pause slideshow'}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono uppercase tracking-wider bg-zinc-200/60 dark:bg-zinc-800/70 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
                >
                  {manualPause ? (
                    <>
                      <PlayIcon className="w-3 h-3" />
                      <span className="hidden sm:inline">Paused</span>
                    </>
                  ) : (
                    <>
                      <PauseIcon className="w-3 h-3" />
                      <span className="hidden sm:inline">Auto</span>
                    </>
                  )}
                </button>
              )
            )}
          </div>

          {/* ===================================================================
              SLIDE CONTENT AREA (Swipeable & Fluidly Proportional)
          ==================================================================== */}
          <div className="relative flex-1 flex items-center px-4 py-4 sm:px-8 sm:py-6 md:px-12 lg:px-14 xl:px-16 z-10">
            <AnimatePresence initial={false} custom={direction} mode="wait">
              <motion.div
                key={current}
                custom={direction}
                drag={!isEditorMode && slides.length > 1 ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.14}
                onDragEnd={handleDragEnd}
                initial={{ opacity: 0, x: direction > 0 ? 28 : -28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction > 0 ? -28 : 28 }}
                transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-7 lg:gap-8 items-center cursor-grab active:cursor-grabbing"
              >
                {/* --- VISUAL PRODUCT STAGE (Top on Mobile/Tablet, Right on Desktop) --- */}
                <div className="lg:col-span-5 order-1 lg:order-2 relative flex items-center justify-center py-1 sm:py-2">
                  {/* Concentric Technical Pedestal Rings */}
                  <div
                    className="absolute w-44 h-44 sm:w-64 sm:h-64 lg:w-72 lg:h-72 xl:w-80 xl:h-80 rounded-full border border-dashed opacity-30 dark:opacity-25 pointer-events-none transition-colors duration-500"
                    style={{ borderColor: accentColor }}
                  />
                  <div
                    className="absolute w-32 h-32 sm:w-48 sm:h-48 lg:w-56 lg:h-56 rounded-full opacity-10 dark:opacity-15 blur-xl pointer-events-none transition-colors duration-500"
                    style={{ backgroundColor: accentColor }}
                  />

                  <motion.div
                    initial={{ scale: 0.93, opacity: 0, y: 10 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                    className="relative w-full h-[180px] xs:h-[210px] sm:h-[250px] md:h-[290px] lg:h-[350px] xl:h-[400px]"
                  >
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.imageUrl`}
                      componentKey="HeroSlider"
                      elementKey="imageUrl"
                      label="Slide Product Image"
                      type="image"
                      defaultValue={
                        activeSlide.productImageUrl ||
                        activeSlide.imageUrl ||
                        defaultSlides[0].imageUrl
                      }
                      className="w-full h-full"
                    >
                      {(val) => (
                        <Image
                          decoding="async"
                          src={
                            activeSlide.productImageUrl ||
                            val ||
                            activeSlide.imageUrl ||
                            defaultSlides[0].imageUrl
                          }
                          alt={activeSlide.headline || 'Industrial Hardware Equipment'}
                          fill
                          sizes="(max-width: 640px) 85vw, (max-width: 1024px) 60vw, 35vw"
                          className="object-contain z-10 drop-shadow-[0_16px_26px_rgba(0,0,0,0.14)] dark:drop-shadow-[0_24px_38px_rgba(0,0,0,0.6)] select-none pointer-events-none transition-transform duration-500"
                          priority
                        />
                      )}
                    </EditableElement>
                  </motion.div>

                  {/* Floating Technical Spec Card (XL Desktop Only) */}
                  {activeSlide.specs && activeSlide.specs.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 14, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: 0.18, duration: 0.35 }}
                      className="hidden xl:block absolute -right-2 bottom-3 z-20 bg-white/95 dark:bg-zinc-950/90 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800 p-4 rounded-2xl shadow-xl min-w-[195px]"
                    >
                      <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-zinc-100 dark:border-zinc-800/90">
                        <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                          Key Specifications
                        </span>
                        <span
                          className="w-2 h-2 rounded-full animate-pulse"
                          style={{ backgroundColor: accentColor }}
                        />
                      </div>
                      <div className="space-y-2">
                        {activeSlide.specs.map((spec, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <ShieldCheckIcon
                              className="w-4 h-4 flex-shrink-0"
                              style={{ color: accentColor }}
                            />
                            <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                              {spec}
                            </span>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </div>

                {/* --- COPY & ACTIONS (Bottom on Mobile/Tablet, Left on Desktop) --- */}
                <div className="lg:col-span-7 order-2 lg:order-1 flex flex-col justify-center text-left">
                  {/* Category Eyebrow Pill */}
                  <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-zinc-200/60 dark:bg-zinc-800/80 border border-zinc-300/50 dark:border-zinc-700/60 mb-3 sm:mb-4">
                    <SparklesIcon
                      className="w-3.5 h-3.5 flex-shrink-0"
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
                      <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.2em] sm:tracking-[0.25em] text-zinc-700 dark:text-zinc-300">
                        {activeSlide.subline}
                      </span>
                    </EditableElement>
                  </div>

                  {/* Proportional Fluid Headline */}
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.headline`}
                    componentKey="HeroSlider"
                    elementKey="headline"
                    label="Slide Headline"
                    type="multiline"
                    defaultValue={activeSlide.headline || ''}
                    className="block mb-2.5 sm:mb-4"
                  >
                    {(val) => (
                      <h1 className="text-[clamp(1.85rem,4.5vw,4.25rem)] font-black text-zinc-900 dark:text-white leading-[0.98] tracking-tight uppercase">
                        {(val || activeSlide.headline || '')
                          .split('\n')
                          .map((textLine: string, i: number) => (
                            <span key={i} className="block">
                              {textLine}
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
                    className="block mb-4 sm:mb-6"
                  >
                    <p className="text-xs sm:text-sm md:text-base text-zinc-600 dark:text-zinc-400 max-w-xl font-medium leading-relaxed">
                      {activeSlide.badgeText}
                    </p>
                  </EditableElement>

                  {/* Responsive Spec Badges (Mobile, Tablet, and Standard Laptop) */}
                  {activeSlide.specs && activeSlide.specs.length > 0 && (
                    <div className="flex xl:hidden flex-wrap items-center gap-1.5 sm:gap-2 mb-5 sm:mb-7">
                      {activeSlide.specs.map((spec, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold bg-white/80 dark:bg-zinc-800/90 text-zinc-800 dark:text-zinc-200 border border-zinc-200/90 dark:border-zinc-700/70 shadow-2xs"
                        >
                          <ShieldCheckIcon
                            className="w-3.5 h-3.5 flex-shrink-0"
                            style={{ color: accentColor }}
                          />
                          {spec}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* CTA Action Group (Full-width stack on tiny screens, inline row on sm+) */}
                  <div className="flex flex-col xs:flex-row sm:flex-wrap items-stretch xs:items-center gap-2.5 sm:gap-3.5">
                    <Link
                      href={buildUrl(activeSlide.ctaLink || '/hardwareecommerce/products')}
                      className="sm:flex-initial min-w-[170px]"
                    >
                      <motion.span
                        whileHover={{ scale: 1.015 }}
                        whileTap={{ scale: 0.985 }}
                        className="w-full flex items-center justify-center gap-2.5 bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 px-5 sm:px-7 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl font-bold cursor-pointer shadow-md hover:shadow-xl transition-all"
                      >
                        <EditableElement
                          targetId={`home.hero-slider.slides.${current}.ctaText`}
                          componentKey="HeroSlider"
                          elementKey="ctaText"
                          label="Slide Button Text"
                          type="text"
                          defaultValue={activeSlide.ctaText || ''}
                        >
                          <span className="uppercase tracking-[0.12em] text-xs font-extrabold whitespace-nowrap">
                            {activeSlide.ctaText}
                          </span>
                        </EditableElement>
                        <WrenchScrewdriverIcon className="w-4 h-4 flex-shrink-0" />
                      </motion.span>
                    </Link>

                    <Link
                      href={buildUrl(activeSlide.secondaryCtaLink || '/hardwareecommerce/specs')}
                      className="sm:flex-initial flex items-center justify-center gap-2 px-4 sm:px-6 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl border border-zinc-300 dark:border-zinc-700/90 bg-white/70 dark:bg-zinc-900/70 text-zinc-800 dark:text-zinc-200 font-bold uppercase tracking-wider text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all whitespace-nowrap"
                    >
                      <DocumentTextIcon className="w-4 h-4 flex-shrink-0 text-zinc-500 dark:text-zinc-400" />
                      <span>{activeSlide.secondaryCtaText || 'Spec Sheets'}</span>
                      <ArrowUpRightIcon className="w-3.5 h-3.5 opacity-60" />
                    </Link>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* ===================================================================
              BOTTOM HUD NAVIGATION BAR WITH PROGRESS FILL
          ==================================================================== */}
          <div className="relative z-30 px-4 py-3.5 sm:px-8 sm:py-4 md:px-12 lg:px-14 xl:px-16 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white/60 dark:bg-zinc-950/50 backdrop-blur-md flex items-center justify-between gap-4">
            {/* Arrow Controls + Slide Counter */}
            <div className="flex items-center gap-3 sm:gap-5">
              <div className="flex items-center gap-1.5 sm:gap-2">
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

              <div className="font-mono text-xs sm:text-sm font-bold tracking-wider text-zinc-400 dark:text-zinc-500 select-none">
                <span className="text-zinc-900 dark:text-white">
                  {String(current + 1).padStart(2, '0')}
                </span>
                <span className="mx-1.5">/</span>
                <span>{String(slides.length).padStart(2, '0')}</span>
              </div>
            </div>

            {/* Interactive Segmented Progress Bars */}
            <div className="flex items-center gap-2 sm:gap-2.5" role="tablist">
              {slides.map((slide, i) => {
                const isActive = current === i;
                return (
                  <button
                    key={i}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => goToSlide(i)}
                    aria-label={`Go to slide ${i + 1}: ${slide.subline || slide.headline}`}
                    className={`relative h-2.5 rounded-full overflow-hidden transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      isActive
                        ? 'w-10 sm:w-16 bg-zinc-300/80 dark:bg-zinc-700/80'
                        : 'w-2.5 sm:w-3 bg-zinc-300 dark:bg-zinc-700 hover:bg-zinc-400 dark:hover:bg-zinc-600'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        key={`${current}-${effectivePaused}`}
                        initial={{ width: effectivePaused ? '100%' : '0%' }}
                        animate={{ width: '100%' }}
                        transition={{
                          duration: effectivePaused ? 0 : SLIDE_DURATION_MS / 1000,
                          ease: 'linear',
                        }}
                        className="absolute inset-y-0 left-0 rounded-full"
                        style={{ backgroundColor: accentColor }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* =====================================================================
            SIDEBAR PROMO CARDS
            - Mobile (<640px): 1-column stack
            - Tablet (640px–1023px): 2-column side-by-side grid
            - Desktop (1024px+): Vertical 2-card column matching hero height
        ====================================================================== */}
        <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-col gap-4 sm:gap-5 lg:gap-6">
          <div className="flex-1 min-h-[175px] sm:min-h-[205px] lg:min-h-0">
            <SidebarCard
              title="Machinery"
              subtitle="HEAVY DUTY"
              img="https://images.unsplash.com/photo-1504148455328-c376907d081c"
              color="#18181b"
              isDark
            />
          </div>
          <div className="flex-1 min-h-[175px] sm:min-h-[205px] lg:min-h-0">
            <SidebarCard
              title="Plumbing"
              subtitle="ELITE TOOLS"
              img="https://images.unsplash.com/photo-1585713181935-d5f622cc2415"
              color="#f59e0b"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function NavBtn({
  icon,
  onClick,
  ariaLabel,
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
      className="min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xs text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900 dark:hover:bg-white hover:text-white dark:hover:text-zinc-950 hover:border-transparent transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
    >
      {icon}
    </button>
  );
}