'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion, PanInfo } from 'framer-motion';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  PauseIcon,
  PlayIcon,
} from '@heroicons/react/24/outline';
import Image from 'next/image';
import Link from 'next/link';
import { HeroSlide } from '@/types/typings';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

const AUTO_ADVANCE_MS = 6500;
const SWIPE_THRESHOLD = 45;

export interface HeroSliderProps {
  heroSlides: HeroSlide[] | null;
  themeSettings: any;
}

export default function HeroSlider({ heroSlides, themeSettings }: HeroSliderProps) {
  const { buildUrl, isEditorMode } = useEditableContent();
  const primary = themeSettings?.primaryColor || '#18181b';

  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isHovering, setIsHovering] = useState(false);
  const [isPausedManual, setIsPausedManual] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const data: HeroSlide[] =
    heroSlides && heroSlides.length > 0
      ? heroSlides
      : [
          {
            imageUrl:
              'https://images.unsplash.com/photo-1483985988355-763728e1935b?q=80&w=2000',
            subline: 'Autumn / Winter 2026',
            headline: 'The Art of\n$Minimalist$ Luxury',
            ctaText: 'Discover Collection',
            ctaLink: '/fashionecommerce/products',
          },
          {
            imageUrl:
              'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?q=80&w=2000',
            subline: 'Limited Capsule',
            headline: 'Elevated $Silhouettes$\nFor Modern Life',
            ctaText: 'Shop the Drop',
            ctaLink: '/fashionecommerce/products',
          },
        ];

  const slideCount = data.length;
  const activeSlide = data[current] || data[0];
  const nextIndex = (current + 1) % slideCount;
  const nextSlidePreview = data[nextIndex];
  const isAutoPlaying = !isHovering && !isPausedManual && !isEditorMode && slideCount > 1;

  const goToSlide = useCallback(
    (targetIdx: number) => {
      if (targetIdx === current) return;
      setDirection(targetIdx > current ? 1 : -1);
      setCurrent(targetIdx);
    },
    [current]
  );

  const nextSlide = useCallback(() => {
    setDirection(1);
    setCurrent((prev) => (prev + 1) % slideCount);
  }, [slideCount]);

  const prevSlide = useCallback(() => {
    setDirection(-1);
    setCurrent((prev) => (prev - 1 + slideCount) % slideCount);
  }, [slideCount]);

  useEffect(() => {
    if (!isAutoPlaying) return;
    timeoutRef.current = setTimeout(nextSlide, AUTO_ADVANCE_MS);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [current, nextSlide, isAutoPlaying]);

  // Keyboard arrow navigation
  useEffect(() => {
    if (isEditorMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') nextSlide();
      if (e.key === 'ArrowLeft') prevSlide();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextSlide, prevSlide, isEditorMode]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (isEditorMode || slideCount <= 1) return;
    if (info.offset.x < -SWIPE_THRESHOLD) {
      nextSlide();
    } else if (info.offset.x > SWIPE_THRESHOLD) {
      prevSlide();
    }
  };

  return (
    <section
      aria-label="Featured Fashion Collections"
      className="relative w-full h-[92svh] sm:h-[100svh] min-h-[580px] max-h-[1080px] bg-zinc-950 overflow-hidden select-none"
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      {/* --- EDITOR SLIDE SWITCHER TOOLBAR --- */}
      {isEditorMode && slideCount > 1 && (
        <div className="absolute top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 bg-zinc-950/90 backdrop-blur-xl px-3.5 py-1.5 rounded-full border border-amber-400/40 shadow-2xl">
          <span className="text-[10px] font-bold text-amber-400 uppercase tracking-widest mr-1">
            Slide:
          </span>
          {data.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => goToSlide(idx)}
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold transition-all ${
                current === idx
                  ? 'bg-amber-400 text-zinc-950 shadow'
                  : 'text-zinc-300 hover:text-white bg-white/10'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* --- FULL-BLEED RUNWAY STAGE WITH SWIPE SUPPORT --- */}
      <motion.div
        drag={!isEditorMode && slideCount > 1 ? 'x' : false}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.12}
        onDragEnd={handleDragEnd}
        className="absolute inset-0 w-full h-full"
      >
        <AnimatePresence initial={false} custom={direction} mode="popLayout">
          <motion.div
            key={current}
            custom={direction}
            initial={{ opacity: 0, scale: 1.07 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.25, ease: [0.19, 1, 0.22, 1] }}
            className="absolute inset-0 w-full h-full"
          >
            <EditableElement
              targetId={`home.hero-slider.slides.${current}.imageUrl`}
              label="Slide Image"
              type="image"
              className="w-full h-full relative block"
            >
              <Image
                decoding="async"
                src={activeSlide.productImageUrl || activeSlide.imageUrl || ''}
                alt={activeSlide.headline?.replace(/\$/g, '') || 'Hero Fashion Editorial'}
                fill
                sizes="100vw"
                className="object-cover object-center"
                priority
              />
            </EditableElement>

            {/* Editorial Directional Scrims: preserves bright garment highlights while guaranteeing text contrast */}
            <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/25 to-zinc-950/35 pointer-events-none" />
            <div className="hidden lg:block absolute inset-0 bg-gradient-to-r from-zinc-950/75 via-zinc-950/20 to-transparent pointer-events-none" />
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {/* --- TOP EDITORIAL MASTHEAD BAR --- */}
      <div className="relative z-20 max-w-[1440px] mx-auto px-5 sm:px-10 lg:px-16 pt-24 sm:pt-28 flex items-center justify-between pointer-events-none">
        <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15">
          <span
            className="w-2 h-2 rounded-full animate-pulse"
            style={{ backgroundColor: primary === '#18181b' ? '#fbbf24' : primary }}
          />
          <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-white/90">
            Editorial Lookbook
          </span>
        </div>

        <span className="hidden sm:inline-block font-mono text-xs tracking-[0.3em] text-white/70">
          {String(current + 1).padStart(2, '0')} — {String(slideCount).padStart(2, '0')}
        </span>
      </div>

      {/* --- MAIN EDITORIAL FOREGROUND & NEXT-SLIDE PREVIEW --- */}
      <div className="relative z-20 h-[calc(100%-7.5rem)] max-w-[1440px] mx-auto px-5 sm:px-10 lg:px-16 pb-8 sm:pb-12 flex flex-col justify-end">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-end">
          {/* LEFT / MAIN EDITORIAL TYPOGRAPHY & CTA */}
          <div className="lg:col-span-8 xl:col-span-9 text-left">
            <motion.div
              key={`content-${current}`}
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.85, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* Season / Drop Subline */}
              <div className="mb-3 sm:mb-4 flex items-center gap-3">
                <span className="h-px w-8 bg-white/50 hidden sm:inline-block" />
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.subline`}
                  label="Slide Subtitle"
                  inline
                  className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.35em] text-white/85"
                >
                  <span>{activeSlide.subline}</span>
                </EditableElement>
              </div>

              {/* Editorial Display Headline with Serif Italic Accent ($word$) */}
              <h1 className="text-4xl sm:text-6xl md:text-7xl xl:text-[5.25rem] font-light text-white leading-[0.96] tracking-tight mb-6 sm:mb-8 whitespace-pre-line">
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.headline`}
                  label="Headline"
                  inline
                >
                  <span>
                    {activeSlide.headline?.split('$').map((part, i) =>
                      i % 2 === 1 ? (
                        <span
                          key={i}
                          className="font-serif italic font-normal text-white/95"
                        >
                          {part}
                        </span>
                      ) : (
                        part
                      )
                    )}
                  </span>
                </EditableElement>
              </h1>

              {/* Primary + Secondary Action Row */}
              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <Link
                  href={buildUrl(activeSlide.ctaLink || '/fashionecommerce/products')}
                  className="group inline-flex items-center gap-3 px-7 sm:px-9 py-4 sm:py-4.5 rounded-full bg-white text-zinc-950 text-[11px] font-extrabold uppercase tracking-[0.22em] hover:bg-zinc-100 active:scale-[0.98] transition-all shadow-[0_14px_34px_-10px_rgba(0,0,0,0.5)]"
                >
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.ctaText`}
                    label="CTA Button Text"
                    inline
                  >
                    <span>{activeSlide.ctaText}</span>
                  </EditableElement>
                  <ArrowUpRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>

                <Link
                  href={buildUrl('/fashionecommerce/products')}
                  className="inline-flex items-center justify-center px-6 sm:px-7 py-4 sm:py-4.5 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white text-[11px] font-bold uppercase tracking-[0.2em] transition-all"
                >
                  New Arrivals
                </Link>
              </div>
            </motion.div>
          </div>

          {/* RIGHT: DESKTOP FLOATING "UP NEXT" LOOKBOOK CARD */}
          {slideCount > 1 && nextSlidePreview && (
            <div className="hidden lg:flex lg:col-span-4 xl:col-span-3 justify-end">
              <button
                type="button"
                onClick={nextSlide}
                className="group flex items-center gap-3.5 p-2.5 pr-4 rounded-2xl bg-white/10 hover:bg-white/20 backdrop-blur-xl border border-white/15 text-left transition-all duration-300 shadow-2xl max-w-[270px]"
              >
                <div className="relative w-16 h-20 rounded-xl overflow-hidden shrink-0 bg-zinc-900">
                  <Image
                    src={nextSlidePreview.productImageUrl || nextSlidePreview.imageUrl || ''}
                    alt={nextSlidePreview.subline || 'Next Look'}
                    fill
                    sizes="80px"
                    className="object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block text-[9px] font-bold uppercase tracking-[0.25em] text-white/60 mb-1">
                    Up Next · {String(nextIndex + 1).padStart(2, '0')}
                  </span>
                  <p className="text-xs font-semibold text-white truncate">
                    {nextSlidePreview.headline?.replace(/\$/g, '').replace(/\n/g, ' ')}
                  </p>
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/80 group-hover:text-white">
                    Preview
                    <ArrowRightIcon className="w-3 h-3 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* --- BOTTOM CONTROL DOCK: ANIMATED PROGRESS BARS & ARROWS --- */}
        {slideCount > 1 && (
          <div className="mt-7 sm:mt-9 pt-5 border-t border-white/15 flex items-center justify-between gap-4">
            {/* Animated Slide Progress Segments */}
            <div className="flex items-center gap-2 sm:gap-3 flex-1 max-w-md">
              {data.map((slide, idx) => {
                const isActive = idx === current;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => goToSlide(idx)}
                    aria-label={`Go to slide ${idx + 1}: ${slide.subline || ''}`}
                    className="group py-2 flex-1 flex flex-col gap-1.5 text-left"
                  >
                    <div className="w-full h-[2px] bg-white/25 rounded-full overflow-hidden">
                      {isActive ? (
                        <motion.div
                          key={`progress-${current}-${isAutoPlaying}`}
                          initial={{ width: '0%' }}
                          animate={{ width: isAutoPlaying ? '100%' : '35%' }}
                          transition={{
                            duration: isAutoPlaying ? AUTO_ADVANCE_MS / 1000 : 0.3,
                            ease: 'linear',
                          }}
                          className="h-full bg-white rounded-full"
                        />
                      ) : (
                        <div
                          className={`h-full rounded-full transition-all ${
                            idx < current ? 'w-full bg-white/60' : 'w-0'
                          }`}
                        />
                      )}
                    </div>
                    <span
                      className={`hidden sm:block text-[9px] font-bold uppercase tracking-[0.2em] truncate transition-colors ${
                        isActive ? 'text-white' : 'text-white/45 group-hover:text-white/75'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')} · {slide.subline || 'Look'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Play/Pause + Prev/Next Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPausedManual((prev) => !prev)}
                aria-label={isPausedManual ? 'Resume slideshow' : 'Pause slideshow'}
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 flex items-center justify-center text-white transition"
              >
                {isPausedManual ? (
                  <PlayIcon className="w-4 h-4" />
                ) : (
                  <PauseIcon className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous slide"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/10 hover:bg-white hover:text-zinc-950 backdrop-blur-md border border-white/15 flex items-center justify-center text-white transition active:scale-95"
              >
                <ArrowLeftIcon className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next slide"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/10 hover:bg-white hover:text-zinc-950 backdrop-blur-md border border-white/15 flex items-center justify-center text-white transition active:scale-95"
              >
                <ArrowRightIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}