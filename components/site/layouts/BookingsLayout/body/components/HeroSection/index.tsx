'use client';

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { AnimatePresence, motion, PanInfo } from 'framer-motion';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CalendarDaysIcon,
  ClockIcon,
  SparklesIcon,
  ArrowUpRightIcon,
  CheckBadgeIcon,
} from '@heroicons/react/24/solid';
import Image from 'next/image';
import Link from 'next/link';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

export interface DesignServiceSlide {
  imageUrl: string;
  showcaseImgUrl?: string;
  productImageUrl?: string; // Preserved for backward schema compatibility
  productImgUrl?: string;   // Preserved for backward schema compatibility
  headline: string;
  badgeText: string;
  subline?: string;
  description: string;
  ctaText: string;
  ctaLink: string;
  price: string;
  duration?: string;
  availability?: string;
}

export interface DesignBookingHeroProps {
  heroSlides?: DesignServiceSlide[] | null;
}

export default function DesignBookingResponsiveHero({ heroSlides }: DesignBookingHeroProps) {
  const { buildUrl, isEditorMode } = useEditableContent();
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const defaultSlides: DesignServiceSlide[] = useMemo(
    () => [
      {
        imageUrl: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1400&q=85',
        showcaseImgUrl: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1400&q=85',
        headline: 'Bespoke Spatial & Interior Curation',
        badgeText: 'SIGNATURE STUDIO • 01',
        description:
          'One-on-one architectural styling, material sourcing, and tailored spatial blueprints crafted for modern living and flagship spaces.',
        ctaText: 'Book Consultation',
        ctaLink: '/designbooking/book?service=spatial-curation',
        price: 'KES 12,500',
        duration: '90 Min Session',
        availability: '3 Slots Open This Week',
      },
      {
        imageUrl: 'https://images.unsplash.com/photo-1600607686527-6fb886090705?auto=format&fit=crop&w=1400&q=85',
        showcaseImgUrl: 'https://images.unsplash.com/photo-1600607686527-6fb886090705?auto=format&fit=crop&w=1400&q=85',
        headline: 'Brand Identity & Tactile Art Direction',
        badgeText: 'CREATIVE DIRECTION • 02',
        description:
          'Comprehensive visual systems, packaging architecture, and editorial lookbooks built to command immediate presence.',
        ctaText: 'Reserve Discovery',
        ctaLink: '/designbooking/book?service=brand-direction',
        price: 'KES 18,000',
        duration: '2 Hr Deep-Dive',
        availability: 'Next Available: Tomorrow',
      },
      {
        imageUrl: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1400&q=85',
        showcaseImgUrl: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1400&q=85',
        headline: 'Custom Furniture & Object Commissioning',
        badgeText: 'ATELIER BESPOKE • 03',
        description:
          'Collaborate directly with master artisans to sketch, prototype, and commission heirloom-grade pieces for your space.',
        ctaText: 'Schedule Atelier Visit',
        ctaLink: '/designbooking/book?service=atelier-commission',
        price: 'KES 8,500',
        duration: '60 Min Studio Walkthrough',
        availability: 'In-Studio & Virtual',
      },
    ],
    []
  );

  const slides = useMemo(() => {
    return heroSlides && heroSlides.length > 0 ? heroSlides : defaultSlides;
  }, [heroSlides, defaultSlides]);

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

  // Subtle auto-advance when not interacting or editing
  useEffect(() => {
    if (isEditorMode || isPaused || slides.length <= 1) return;
    const timer = setInterval(() => paginate(1), 7000);
    return () => clearInterval(timer);
  }, [isEditorMode, isPaused, slides.length, paginate]);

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
    activeSlide.showcaseImgUrl ||
    activeSlide.productImageUrl ||
    activeSlide.productImgUrl ||
    activeSlide.imageUrl ||
    defaultSlides[0].imageUrl;

  return (
    <section
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative w-full min-h-[100svh] lg:min-h-[88vh] xl:min-h-[90vh] bg-[#FAF9F6] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden transition-colors duration-500"
    >
      {/* Ambient Architectural Grid & Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 opacity-[0.35] dark:opacity-[0.12]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(161, 161, 170, 0.28) 1px, transparent 0)',
          backgroundSize: '32px 32px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-32 w-[28rem] h-[28rem] rounded-full bg-amber-500/10 dark:bg-amber-400/10 blur-3xl z-0"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 right-0 w-[32rem] h-[32rem] rounded-full bg-teal-600/10 dark:bg-teal-500/10 blur-3xl z-0"
      />

      {/* Editor Slide Switcher */}
      {isEditorMode && slides.length > 1 && (
        <div className="absolute top-4 right-4 z-50 flex items-center gap-1.5 bg-zinc-900/90 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/15 text-xs font-medium text-white shadow-xl">
          <span className="text-zinc-400 text-[10px] uppercase tracking-widest mr-1">Session</span>
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => goToSlide(idx)}
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                current === idx
                  ? 'bg-amber-400 text-zinc-950 scale-110 shadow-sm'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* Oversized Editorial Watermark Index */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden z-0"
      >
        <AnimatePresence mode="wait">
          <motion.span
            key={current}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="text-[18rem] sm:text-[26rem] lg:text-[34rem] xl:text-[40rem] font-serif italic font-black tracking-tighter text-zinc-900/[0.025] dark:text-white/[0.025] leading-none"
          >
            0{current + 1}
          </motion.span>
        </AnimatePresence>
      </div>

      {/* LEFT / TOP: EDITORIAL PORTFOLIO & SESSION SHOWCASE (7 Columns on Desktop) */}
      <div className="relative lg:col-span-7 w-full h-[46vh] sm:h-[52vh] lg:h-auto flex items-center justify-center p-4 sm:p-8 lg:p-12 xl:p-16 z-10">
        <div className="relative w-full h-full max-w-3xl max-h-[680px] flex items-center justify-center">
          {/* Decorative Architectural Frame Accent */}
          <div
            aria-hidden="true"
            className="hidden sm:block absolute -inset-3 lg:-inset-4 rounded-[2rem] border border-zinc-900/10 dark:border-white/10 pointer-events-none"
          />

          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={current}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.35}
              onDragEnd={handleDragEnd}
              initial={{ opacity: 0, scale: 0.96, x: direction > 0 ? 40 : -40 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.96, x: direction > 0 ? -40 : 40 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full h-full rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_60px_-15px_rgba(0,0,0,0.22)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)] bg-zinc-200 dark:bg-zinc-900 cursor-grab active:cursor-grabbing group"
            >
              <EditableElement
                targetId={`home.hero-slider.slides.${current}.imageUrl`}
                componentKey="HeroSlider"
                elementKey="imageUrl"
                label="Service Showcase Image"
                type="image"
                defaultValue={resolvedImage}
                className="w-full h-full"
              >
                {(val) => (
                  <Image
                    decoding="async"
                    src={val || resolvedImage}
                    alt={activeSlide.headline || 'Design Studio Consultation Showcase'}
                    fill
                    sizes="(max-width: 1024px) 100vw, 58vw"
                    className="object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105 select-none pointer-events-none"
                    priority
                  />
                )}
              </EditableElement>

              {/* Subtle Editorial Scrim */}
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/65 via-zinc-950/10 to-transparent pointer-events-none" />

              {/* Top-Left Live Availability Pill */}
              <div className="absolute top-3.5 left-3.5 sm:top-5 sm:left-5 z-20 flex items-center gap-2 bg-white/90 dark:bg-zinc-950/85 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-zinc-200/80 dark:border-white/10 shadow-sm">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span className="text-[11px] font-semibold tracking-wide text-zinc-800 dark:text-zinc-200">
                  {activeSlide.availability || 'Accepting Studio Bookings'}
                </span>
              </div>

              {/* Bottom Floating Studio Card */}
              <div className="absolute bottom-3.5 inset-x-3.5 sm:bottom-5 sm:inset-x-5 z-20 flex items-center justify-between gap-3 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md px-4 py-3 rounded-xl sm:rounded-2xl border border-white/40 dark:border-white/10 shadow-lg">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-zinc-900 dark:bg-amber-400 text-white dark:text-zinc-950 flex items-center justify-center flex-shrink-0">
                    <SparklesIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.2em] font-bold text-zinc-500 dark:text-zinc-400">
                      Studio Session
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white truncate">
                      {activeSlide.duration || '60 Min Bespoke Consultation'}
                    </p>
                  </div>
                </div>

                {/* Mobile Swipe Hint */}
                <div className="flex items-center gap-1 lg:hidden text-zinc-500 dark:text-zinc-400 flex-shrink-0">
                  <ChevronLeftIcon className="w-3.5 h-3.5" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Swipe</span>
                  <ChevronRightIcon className="w-3.5 h-3.5" />
                </div>

                {/* Desktop Verified Badge */}
                <div className="hidden lg:flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 bg-teal-500/10 px-3 py-1.5 rounded-lg flex-shrink-0">
                  <CheckBadgeIcon className="w-4 h-4" />
                  <span>Direct Lead Designer</span>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* RIGHT / BOTTOM: BOOKING CONVERSION & SERVICE DETAILS (5 Columns on Desktop) */}
      <div className="lg:col-span-5 w-full flex-1 flex flex-col justify-between lg:justify-center px-5 sm:px-10 md:px-14 lg:pl-2 lg:pr-12 xl:pr-20 pt-3 pb-8 sm:py-10 lg:py-14 relative z-20">
        <div className="w-full max-w-xl mx-auto lg:mx-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={current}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-5 sm:space-y-6"
            >
              {/* Service Category Eyebrow */}
              <div className="flex items-center gap-3">
                <span className="h-[1.5px] w-7 bg-amber-600 dark:bg-amber-400" />
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.badgeText`}
                  componentKey="HeroSlider"
                  elementKey="badgeText"
                  label="Service Category Badge"
                  type="text"
                  defaultValue={activeSlide.badgeText || 'SIGNATURE STUDIO • 01'}
                >
                  <span className="text-amber-700 dark:text-amber-400 font-extrabold text-[11px] sm:text-xs tracking-[0.28em] uppercase">
                    {activeSlide.badgeText || 'SIGNATURE STUDIO • 01'}
                  </span>
                </EditableElement>
              </div>

              {/* Editorial Headline */}
              <EditableElement
                targetId={`home.hero-slider.slides.${current}.headline`}
                componentKey="HeroSlider"
                elementKey="headline"
                label="Service Headline"
                type="multiline"
                defaultValue={activeSlide.headline || ''}
                className="block"
              >
                {(val) => (
                  <h1 className="text-3xl sm:text-4xl xl:text-[3.25rem] font-extrabold text-zinc-900 dark:text-white leading-[1.08] tracking-tight text-balance">
                    {val || activeSlide.headline}
                  </h1>
                )}
              </EditableElement>

              {/* Service Description */}
              <EditableElement
                targetId={`home.hero-slider.slides.${current}.subline`}
                componentKey="HeroSlider"
                elementKey="subline"
                label="Service Description"
                type="text"
                defaultValue={activeSlide.description || activeSlide.subline || ''}
                className="block"
              >
                <p className="text-zinc-600 dark:text-zinc-400 text-sm sm:text-base xl:text-[1.05rem] leading-relaxed font-normal max-w-lg">
                  {activeSlide.description || activeSlide.subline}
                </p>
              </EditableElement>

              {/* Proportional Booking Specs Strip (Fee + Duration) */}
              <div className="grid grid-cols-2 gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-zinc-900/80 border border-zinc-200/80 dark:border-zinc-800 shadow-sm">
                <div className="space-y-0.5">
                  <span className="block text-[10px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                    Session Retainer
                  </span>
                  <span className="block text-lg sm:text-xl xl:text-2xl font-black text-zinc-900 dark:text-white tracking-tight">
                    {activeSlide.price}
                  </span>
                </div>

                <div className="space-y-0.5 border-l border-zinc-200 dark:border-zinc-800 pl-3.5 sm:pl-4">
                  <span className="block text-[10px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                    Time Allocation
                  </span>
                  <div className="flex items-center gap-1.5 text-sm sm:text-base font-bold text-zinc-800 dark:text-zinc-200 pt-0.5">
                    <ClockIcon className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                    <span className="truncate">{activeSlide.duration || '90 Min Session'}</span>
                  </div>
                </div>
              </div>

              {/* Primary & Secondary Booking CTAs */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <Link
                  href={buildUrl(activeSlide.ctaLink || '/designbooking/book')}
                  className="flex-1 sm:flex-initial"
                >
                  <motion.span
                    whileHover={{ scale: 1.015 }}
                    whileTap={{ scale: 0.985 }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 bg-zinc-900 hover:bg-zinc-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-zinc-950 px-7 py-4 rounded-xl font-bold cursor-pointer shadow-lg shadow-zinc-900/15 dark:shadow-amber-400/15 transition-all text-xs sm:text-sm uppercase tracking-wider"
                  >
                    <CalendarDaysIcon className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.ctaText`}
                      componentKey="HeroSlider"
                      elementKey="ctaText"
                      label="Booking CTA Text"
                      type="text"
                      defaultValue={activeSlide.ctaText || 'Book Consultation'}
                    >
                      <span>{activeSlide.ctaText || 'Book Consultation'}</span>
                    </EditableElement>
                  </motion.span>
                </Link>

                <Link
                  href={buildUrl('/designbooking/services')}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-4 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-white text-zinc-800 dark:text-zinc-200 font-semibold text-xs sm:text-sm uppercase tracking-wider transition-colors"
                >
                  <span>All Packages</span>
                  <ArrowUpRightIcon className="w-4 h-4" />
                </Link>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Integrated Pagination & Progress Bar (In-flow: never overlaps content on any viewport) */}
          <div className="mt-7 sm:mt-9 pt-5 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-4">
            {/* Step Progress Indicators */}
            <div className="flex items-center gap-2" role="tablist" aria-label="Design services">
              {slides.map((slide, idx) => {
                const isActive = idx === current;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`View ${slide.headline}`}
                    onClick={() => goToSlide(idx)}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      isActive
                        ? 'w-9 bg-zinc-900 dark:bg-amber-400'
                        : 'w-2 bg-zinc-300 dark:bg-zinc-700 hover:bg-zinc-400 dark:hover:bg-zinc-600'
                    }`}
                  />
                );
              })}
              <span className="ml-2 text-[11px] font-bold tracking-[0.2em] text-zinc-400 dark:text-zinc-500 uppercase select-none">
                0{current + 1} / 0{slides.length}
              </span>
            </div>

            {/* Prev / Next Navigation Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => paginate(-1)}
                className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-900 hover:text-white dark:hover:bg-amber-400 dark:hover:text-zinc-950 transition-all shadow-sm focus:outline-none"
                aria-label="Previous design service"
              >
                <ChevronLeftIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => paginate(1)}
                className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-900 hover:text-white dark:hover:bg-amber-400 dark:hover:text-zinc-950 transition-all shadow-sm focus:outline-none"
                aria-label="Next design service"
              >
                <ChevronRightIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}