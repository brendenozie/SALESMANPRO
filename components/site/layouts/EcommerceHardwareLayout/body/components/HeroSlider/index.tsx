'use client';

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { AnimatePresence, motion, PanInfo } from 'framer-motion';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  WrenchScrewdriverIcon,
  DocumentTextIcon,
  ShieldCheckIcon,
  ArrowUpRightIcon,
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
  color?: string;
  specs?: string[];
}

export default function HardwareHeroSlider({ heroSlides, themeSettings }: any) {
  const { buildUrl, isEditorMode } = useEditableContent();
  const primary = themeSettings?.primaryColor || '#F59E0B';

  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const defaultSlides: SlideItem[] = useMemo(
    () => [
      {
        imageUrl: 'https://images.unsplash.com/photo-1504148455328-c376907d081c',
        headline: 'Built For\nPrecision.',
        badgeText: 'High-torque brushless engineering designed for continuous jobsite endurance.',
        subline: 'INDUSTRIAL SERIES 2026',
        ctaText: 'Shop Power Tools',
        ctaLink: '/hardwareecommerce/powertools',
        color: primary,
        specs: ['20V Max XR', 'Brushless Motor', '4.0Ah Li-Ion'],
      },
      {
        imageUrl: 'https://images.unsplash.com/photo-1581092921461-eab62e97a780',
        headline: 'Reinforce\nYour Vision.',
        badgeText: 'Certified structural steel, fasteners, and heavy-duty site materials ready for bulk dispatch.',
        subline: 'CONSTRUCTION GRADE',
        ctaText: 'View Materials',
        ctaLink: '/hardwareecommerce/construction',
        color: '#0EA5E9',
        specs: ['ASTM Certified', 'Anti-Corrosion', 'Bulk Dispatch'],
      },
    ],
    [primary]
  );

  const slides: SlideItem[] = useMemo(() => {
    return heroSlides && heroSlides.length > 0 ? heroSlides : defaultSlides;
  }, [heroSlides, defaultSlides]);

  const paginate = useCallback(
    (newDirection: number) => {
      setDirection(newDirection);
      setCurrent((prev) => (prev + newDirection + slides.length) % slides.length);
    },
    [slides.length]
  );

  // Auto-advance slides when not hovered and not in editor mode
  useEffect(() => {
    if (isPaused || isEditorMode || slides.length <= 1) return;
    const timer = setInterval(() => paginate(1), 6500);
    return () => clearInterval(timer);
  }, [isPaused, isEditorMode, slides.length, paginate]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const swipeThreshold = 50;
    if (info.offset.x < -swipeThreshold) {
      paginate(1);
    } else if (info.offset.x > swipeThreshold) {
      paginate(-1);
    }
  };

  const activeSlide = slides[current] || defaultSlides[0];
  const accentColor = activeSlide.color || primary;

  return (
    <section className="w-full max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-5 lg:py-6 bg-white dark:bg-[#09090b] transition-colors duration-300">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 lg:gap-6 items-stretch">
        
        {/* --- MAIN HERO STAGE (9 Cols on Desktop) --- */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="lg:col-span-9 relative rounded-2xl sm:rounded-3xl lg:rounded-[2.25rem] overflow-hidden bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200/90 dark:border-zinc-800/90 shadow-lg dark:shadow-2xl flex flex-col justify-between min-h-[460px] sm:min-h-[520px] lg:min-h-[580px] xl:min-h-[640px]"
        >
          {/* Ambient Dynamic Glow */}
          <div
            className="absolute -right-24 -top-24 w-[320px] sm:w-[480px] h-[320px] sm:h-[480px] rounded-full blur-[100px] opacity-20 dark:opacity-25 pointer-events-none transition-colors duration-700"
            style={{ backgroundColor: accentColor }}
          />

          {/* Precision Blueprint Grid Pattern */}
          <div
            className="absolute inset-0 opacity-[0.04] dark:opacity-[0.07] pointer-events-none"
            style={{
              backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
              backgroundSize: '36px 36px',
            }}
          />

          {/* Industrial Corner Crosshairs (Desktop Polish) */}
          <span className="hidden sm:block absolute top-4 left-4 text-[10px] font-mono text-zinc-400/60 dark:text-zinc-600 select-none pointer-events-none">
            + SPEC // 0{current + 1}
          </span>
          <span className="hidden sm:block absolute bottom-4 right-5 text-[10px] font-mono text-zinc-400/60 dark:text-zinc-600 select-none pointer-events-none">
            ISO-9001 // HEAVY-IND
          </span>

          {/* Editor Slide Switcher */}
          {isEditorMode && slides.length > 1 && (
            <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-40 flex items-center gap-1.5 bg-zinc-950/85 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/15 text-xs font-medium text-white shadow-xl">
              <span className="text-white/50 text-[10px] uppercase tracking-wider mr-1">Slide</span>
              {slides.map((_, idx) => (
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

          {/* SLIDE CONTENT AREA (Natural Flow - Prevents Overlap on Small Screens) */}
          <div className="relative flex-1 flex items-center px-5 pt-6 pb-4 sm:px-8 sm:pt-10 sm:pb-6 md:px-12 lg:px-14 xl:px-16 z-10">
            <AnimatePresence initial={false} custom={direction} mode="wait">
              <motion.div
                key={current}
                custom={direction}
                drag={!isEditorMode ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.15}
                onDragEnd={handleDragEnd}
                initial={{ opacity: 0, x: direction > 0 ? 32 : -32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction > 0 ? -32 : 32 }}
                transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center"
              >
                {/* VISUAL STAGE (Top on Mobile, Right on Desktop) */}
                <div className="lg:col-span-5 order-1 lg:order-2 relative flex items-center justify-center">
                  {/* Subtle Pedestal Ring */}
                  <div
                    className="absolute w-44 h-44 sm:w-64 sm:h-64 lg:w-72 lg:h-72 rounded-full border border-dashed opacity-25 dark:opacity-20 pointer-events-none transition-colors duration-500"
                    style={{ borderColor: accentColor }}
                  />

                  <motion.div
                    initial={{ scale: 0.92, opacity: 0, y: 8 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, delay: 0.08 }}
                    className="relative w-full h-[190px] sm:h-[250px] md:h-[290px] lg:h-[360px] xl:h-[410px]"
                  >
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.imageUrl`}
                      componentKey="HeroSlider"
                      elementKey="imageUrl"
                      label="Slide Product Image"
                      type="image"
                      defaultValue={activeSlide.productImageUrl || activeSlide.imageUrl || defaultSlides[0].imageUrl}
                      className="w-full h-full"
                    >
                      {(val) => (
                        <Image
                          decoding="async"
                          src={activeSlide.productImageUrl || val || activeSlide.imageUrl || defaultSlides[0].imageUrl}
                          alt={activeSlide.headline || 'Industrial Hardware Equipment'}
                          fill
                          sizes="(max-width: 768px) 90vw, (max-width: 1200px) 45vw, 35vw"
                          className="object-contain z-10 drop-shadow-[0_18px_28px_rgba(0,0,0,0.14)] dark:drop-shadow-[0_24px_38px_rgba(0,0,0,0.55)] select-none pointer-events-none"
                          priority
                        />
                      )}
                    </EditableElement>
                  </motion.div>

                  {/* Floating Technical Spec Card (Desktop Only) */}
                  {activeSlide.specs && activeSlide.specs.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.2 }}
                      className="hidden xl:block absolute -right-2 bottom-4 z-20 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800 p-4 rounded-2xl shadow-xl min-w-[185px]"
                    >
                      <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-zinc-100 dark:border-zinc-800">
                        <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                          Tech Specs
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

                {/* TEXT & CTA CONTENT (Bottom on Mobile, Left on Desktop) */}
                <div className="lg:col-span-7 order-2 lg:order-1 flex flex-col justify-center text-left">
                  {/* Eyebrow Tag */}
                  <div className="inline-flex items-center gap-2.5 mb-2.5 sm:mb-3.5">
                    <span
                      className="h-2 w-2 rounded-full flex-shrink-0"
                      style={{ backgroundColor: accentColor }}
                    />
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.subline`}
                      componentKey="HeroSlider"
                      elementKey="subline"
                      label="Slide Subtitle"
                      type="text"
                      defaultValue={activeSlide.subline || ''}
                    >
                      <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.22em] sm:tracking-[0.28em] text-zinc-500 dark:text-zinc-400">
                        {activeSlide.subline}
                      </span>
                    </EditableElement>
                  </div>

                  {/* Fluid Responsive Headline */}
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
                      <h1 className="text-[clamp(2rem,4.6vw,4.35rem)] font-black text-zinc-900 dark:text-white leading-[0.96] tracking-tight uppercase">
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

                  {/* Supporting Description */}
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.badgeText`}
                    componentKey="HeroSlider"
                    elementKey="badgeText"
                    label="Slide Description"
                    type="text"
                    defaultValue={activeSlide.badgeText || ''}
                    className="block mb-4 sm:mb-6"
                  >
                    <p className="text-xs sm:text-sm md:text-base text-zinc-600 dark:text-zinc-400 max-w-lg font-medium leading-relaxed">
                      {activeSlide.badgeText}
                    </p>
                  </EditableElement>

                  {/* Inline Spec Pills (Visible on Mobile/Tablet/Laptop where floating card is hidden) */}
                  {activeSlide.specs && activeSlide.specs.length > 0 && (
                    <div className="flex xl:hidden flex-wrap items-center gap-1.5 sm:gap-2 mb-5 sm:mb-7">
                      {activeSlide.specs.map((spec, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-bold bg-zinc-200/70 dark:bg-zinc-800/90 text-zinc-800 dark:text-zinc-200 border border-zinc-300/60 dark:border-zinc-700/60"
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

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5">
                    <Link
                      href={buildUrl(activeSlide.ctaLink || '/hardwareecommerce/products')}
                      className="flex-1 sm:flex-initial min-w-[160px]"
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
                          <span className="uppercase tracking-[0.12em] text-[11px] sm:text-xs font-extrabold whitespace-nowrap">
                            {activeSlide.ctaText}
                          </span>
                        </EditableElement>
                        <WrenchScrewdriverIcon className="w-4 h-4 flex-shrink-0" />
                      </motion.span>
                    </Link>

                    <Link
                      href={buildUrl('/hardwareecommerce/specs')}
                      className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 sm:px-6 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl border border-zinc-300 dark:border-zinc-700/90 bg-white/60 dark:bg-zinc-900/60 text-zinc-800 dark:text-zinc-200 font-bold uppercase tracking-wider text-[11px] sm:text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all whitespace-nowrap"
                    >
                      <DocumentTextIcon className="w-4 h-4 flex-shrink-0 text-zinc-500 dark:text-zinc-400" />
                      <span>Spec Sheets</span>
                      <ArrowUpRightIcon className="w-3.5 h-3.5 opacity-60" />
                    </Link>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* BOTTOM NAVIGATION HUD BAR */}
          <div className="relative z-30 px-5 py-3.5 sm:px-8 sm:py-5 md:px-12 lg:px-14 xl:px-16 border-t border-zinc-200/70 dark:border-zinc-800/70 bg-white/50 dark:bg-zinc-950/40 backdrop-blur-sm flex items-center justify-between gap-4">
            {/* Prev / Next Controls + Numeric Counter */}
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

            {/* Segmented Progress Indicators */}
            <div className="flex items-center gap-2">
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setDirection(i > current ? 1 : -1);
                    setCurrent(i);
                  }}
                  className={`h-2 rounded-full transition-all duration-300 focus:outline-none ${
                    current === i
                      ? 'w-8 sm:w-12'
                      : 'w-2 sm:w-2.5 bg-zinc-300 dark:bg-zinc-700 hover:bg-zinc-400 dark:hover:bg-zinc-600'
                  }`}
                  style={{
                    backgroundColor: current === i ? accentColor : undefined,
                  }}
                  aria-label={`Go to slide ${i + 1}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* --- SIDEBAR PROMO CARDS (3 Cols on Desktop, 2-Col Grid on Tablet, Stacked on Mobile) --- */}
        <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-col gap-4 sm:gap-5 lg:gap-6">
          <div className="flex-1 min-h-[180px] sm:min-h-[210px] lg:min-h-0">
            <SidebarCard
              title="Machinery"
              subtitle="HEAVY DUTY"
              img="https://images.unsplash.com/photo-1504148455328-c376907d081c"
              color="#18181b"
              isDark
            />
          </div>
          <div className="flex-1 min-h-[180px] sm:min-h-[210px] lg:min-h-0">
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
      className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900 dark:hover:bg-white hover:text-white dark:hover:text-zinc-950 hover:border-transparent transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
    >
      {icon}
    </button>
  );
}