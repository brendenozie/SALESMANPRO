'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence, PanInfo } from 'framer-motion';
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ShieldCheckIcon,
  TruckIcon,
  CheckCircleIcon,
} from '@heroicons/react/24/outline';
import { CheckBadgeIcon } from '@heroicons/react/24/solid';
import Image from 'next/image';
import Link from 'next/link';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

/* ---------------------------------- */
/* Types based on Prisma Model        */
/* ---------------------------------- */

interface BannerSlide {
  id: string;
  type?: string | null;
  imageUrl?: string | null;
  productImageUrl?: string | null;
  headline?: string | null;
  subline?: string | null;
  ctaText?: string | null;
  ctaLink?: string | null;
  badgeText?: string | null;
  price?: string | null;
  stats?: Record<string, any> | null;
  backgroundColor?: string | null;
  textColor?: string | null;
}

interface HeroProps {
  heroSlides: BannerSlide[];
  themeSettings?: {
    primaryColor?: string;
    secondaryColor?: string;
  };
}

/* ---------------------------------- */
/* Fallback Data                      */
/* ---------------------------------- */

const sampleSlides: BannerSlide[] = [
  {
    id: 'fallback-1',
    type: 'Certified Seeds',
    headline: 'High-Yield $ Drought Hybrids',
    subline:
      'KEPHIS-certified maize and horticultural seed genetics engineered for vigorous germination, disease resistance, and dependable harvests across Kenyan agro-zones.',
    imageUrl:
      'https://images.unsplash.com/photo-1523348837708-15d4a09cfac2?auto=format&fit=crop&w=1600&q=85',
    productImageUrl:
      'https://images.unsplash.com/photo-1574943320219-553eb213f72d?auto=format&fit=crop&w=800&q=85',
    ctaText: 'Explore Seed Catalog',
    ctaLink: '/store/seeds',
    price: 'KES 2,400',
    badgeText: 'KEPHIS Certified • Season 2026',
    stats: { yieldGain: '+32%', maturity: '95 Days', germination: '98%' },
    backgroundColor: '#15803d',
    textColor: '#ffffff',
  },
  {
    id: 'fallback-2',
    type: 'Crop Protection',
    headline: 'Targeted $ Crop Defense',
    subline:
      'PCPB-registered systemic fungicides and foliar nutrition formulated to eliminate seasonal pests while preserving vital soil microbiology.',
    imageUrl:
      'https://images.unsplash.com/photo-1586771107445-d3ca888129ff?auto=format&fit=crop&w=1600&q=85',
    productImageUrl:
      'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?auto=format&fit=crop&w=800&q=85',
    ctaText: 'View Crop Solutions',
    ctaLink: '/store/chemicals',
    price: 'KES 1,850',
    badgeText: 'PCPB Registered • Class III',
    stats: { protection: '21 Days', efficacy: '99.4%', residue: 'Low-PHI' },
    backgroundColor: '#0f766e',
    textColor: '#ffffff',
  },
  {
    id: 'fallback-3',
    type: 'Animal Health',
    headline: 'Clinical Dairy $ & Herd Nutrition',
    subline:
      'Veterinary-formulated high-phosphorus mineral supplements, vaccines, and dairy concentrates designed to optimize herd immunity and daily milk yield.',
    imageUrl:
      'https://images.unsplash.com/photo-1500595046743-cd271d694d30?auto=format&fit=crop&w=1600&q=85',
    productImageUrl:
      'https://images.unsplash.com/photo-1516467508483-a7212febe31a?auto=format&fit=crop&w=800&q=85',
    ctaText: 'Shop Veterinary Range',
    ctaLink: '/store/livestock',
    price: 'KES 3,100',
    badgeText: 'VMD Approved Formulation',
    stats: { milkGain: '+4.5 L/day', minerals: '18 Trace', absorption: '96%' },
    backgroundColor: '#166534',
    textColor: '#ffffff',
  },
];

const SLIDE_DURATION = 8000;

/* ---------------------------------- */
/* Component                          */
/* ---------------------------------- */

export default function RethoughtAgrovetHero({
  heroSlides = [],
  themeSettings,
}: HeroProps) {
  const { buildUrl, isEditorMode } = useEditableContent();
  const [index, setIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const slides = heroSlides.length ? heroSlides : sampleSlides;
  const currentSlide = slides[index] || slides[0];

  const accentColor =
    themeSettings?.primaryColor || currentSlide.backgroundColor || '#15803d';
  const buttonTextColor =
    themeSettings?.secondaryColor || currentSlide.textColor || '#ffffff';

  const goToSlide = useCallback(
    (newIndex: number) => {
      if (newIndex !== index) setIndex(newIndex);
    },
    [index]
  );

  const nextSlide = useCallback(() => {
    setIndex((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    setIndex((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  useEffect(() => {
    if (slides.length <= 1 || isPaused || isEditorMode) return;
    const timer = setInterval(nextSlide, SLIDE_DURATION);
    return () => clearInterval(timer);
  }, [slides.length, isPaused, isEditorMode, nextSlide]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditorMode) return;
      if (e.key === 'ArrowRight') nextSlide();
      if (e.key === 'ArrowLeft') prevSlide();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditorMode, nextSlide, prevSlide]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -50) nextSlide();
    if (info.offset.x > 50) prevSlide();
  };

  return (
    <section
      aria-label="Agrovet Featured Solutions"
      className="relative min-h-[100svh] w-full bg-[#F8F8F6] text-[#111814] overflow-hidden flex flex-col justify-between border-b border-neutral-200/80"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Subtle Architectural Grid Accent */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.35]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(17,24,20,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,24,20,0.03) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />

      {/* CMS Editor Slide Switcher */}
      {isEditorMode && slides.length > 1 && (
        <div className="fixed sm:absolute top-4 right-4 z-50 flex items-center gap-1.5 bg-[#111814] text-white px-3 py-1.5 rounded-lg shadow-lg text-xs font-medium">
          <span className="text-white/60 text-[10px] uppercase tracking-wider mr-1">
            Slide
          </span>
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => goToSlide(idx)}
              className={`w-6 h-6 rounded flex items-center justify-center text-xs font-semibold transition-colors ${
                index === idx
                  ? 'bg-white text-[#111814]'
                  : 'text-white/70 hover:text-white hover:bg-white/15'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* ---------------------------------- */}
      {/* Main Content Stage                 */}
      {/* ---------------------------------- */}
      <motion.div
        drag={slides.length > 1 && !isEditorMode ? 'x' : false}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.1}
        onDragEnd={handleDragEnd}
        className="relative z-10 container mx-auto px-4 sm:px-6 lg:px-10 flex-grow flex items-center pt-20 pb-8 lg:py-16"
      >
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* LEFT COLUMN: Structured Value Proposition (6 cols) */}
          <div className="lg:col-span-6 flex flex-col justify-center order-2 lg:order-1 min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={`content-${index}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              >
                {/* Regulatory & Category Eyebrow */}
                <div className="flex items-center gap-3 mb-5">
                  <span
                    className="h-4 w-1 rounded-xs shrink-0"
                    style={{ backgroundColor: accentColor }}
                  />
                  <EditableElement
                    targetId={`home.hero-slider.slides.${index}.badgeText`}
                    componentKey="HeroSlider"
                    elementKey="badgeText"
                    label="Slide Badge / Category"
                    type="text"
                    defaultValue={currentSlide.badgeText || 'Certified Agricultural Inputs'}
                  >
                    <span className="text-xs font-semibold tracking-[0.12em] uppercase text-neutral-600 truncate">
                      {currentSlide.badgeText || 'Certified Agricultural Inputs'}
                    </span>
                  </EditableElement>
                </div>

                {/* Executive Display Headline */}
                <EditableElement
                  targetId={`home.hero-slider.slides.${index}.headline`}
                  componentKey="HeroSlider"
                  elementKey="headline"
                  label="Slide Headline"
                  type="multiline"
                  defaultValue={currentSlide.headline || ''}
                  className="block mb-5"
                >
                  {(val) => {
                    const text = val || currentSlide.headline || '';
                    return (
                      <h1 className="font-bold tracking-[-0.03em] leading-[1.06] text-[clamp(2.2rem,4.8vw,4.25rem)] text-[#111814] break-words">
                        {text.split('$').map((part: string, i: number) =>
                          i === 1 ? (
                            <span
                              key={i}
                              className="transition-colors duration-500"
                              style={{ color: accentColor }}
                            >
                              {part}
                            </span>
                          ) : (
                            <span key={i}>{part}</span>
                          )
                        )}
                      </h1>
                    );
                  }}
                </EditableElement>

                {/* Supporting Copy */}
                <EditableElement
                  targetId={`home.hero-slider.slides.${index}.subline`}
                  componentKey="HeroSlider"
                  elementKey="subline"
                  label="Slide Subtitle"
                  type="text"
                  defaultValue={currentSlide.subline || ''}
                  className="block mb-8"
                >
                  <p className="text-base sm:text-[17px] text-neutral-600 leading-relaxed max-w-xl">
                    {currentSlide.subline}
                  </p>
                </EditableElement>

                {/* Primary CTA & Pricing Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 sm:gap-4">
                  <Link
                    href={buildUrl(currentSlide.ctaLink || '#')}
                    className="w-full sm:w-auto"
                  >
                    <button
                      type="button"
                      className="group w-full sm:w-auto px-7 py-4 rounded-xl font-semibold text-sm sm:text-[15px] tracking-wide flex items-center justify-center gap-3 shadow-sm hover:brightness-105 active:scale-[0.99] transition-all duration-200"
                      style={{
                        backgroundColor: accentColor,
                        color: buttonTextColor,
                      }}
                    >
                      <EditableElement
                        targetId={`home.hero-slider.slides.${index}.ctaText`}
                        componentKey="HeroSlider"
                        elementKey="ctaText"
                        label="Slide Button Text"
                        type="text"
                        defaultValue={currentSlide.ctaText || 'Explore Catalog'}
                      >
                        <span>{currentSlide.ctaText || 'Explore Catalog'}</span>
                      </EditableElement>
                      <ArrowRightIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                    </button>
                  </Link>

                  {currentSlide.price && (
                    <div className="flex items-center justify-between sm:justify-start gap-3.5 px-4 py-3 rounded-xl bg-white border border-neutral-200/90 shadow-2xs">
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                          Starting From
                        </span>
                        <span className="text-base sm:text-lg font-bold text-[#111814] tabular-nums">
                          {currentSlide.price}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200/60">
                        <CheckCircleIcon className="w-3.5 h-3.5" />
                        In Stock
                      </span>
                    </div>
                  )}
                </div>

                {/* Structured Agronomic Metrics */}
                {currentSlide.stats && Object.keys(currentSlide.stats).length > 0 && (
                  <div className="mt-10 pt-7 border-t border-neutral-200 grid grid-cols-3 gap-4 sm:gap-8 max-w-lg">
                    {Object.entries(currentSlide.stats)
                      .slice(0, 3)
                      .map(([key, value]) => (
                        <div key={key} className="min-w-0">
                          <p className="text-xl sm:text-2xl md:text-[28px] font-bold tracking-tight text-[#111814] tabular-nums truncate">
                            {String(value)}
                          </p>
                          <p className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-neutral-500 mt-1 truncate">
                            {key.replace(/([A-Z])/g, ' $1').trim()}
                          </p>
                        </div>
                      ))}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* RIGHT COLUMN: Architectural Media & Integrated Product Dossier (6 cols) */}
          <div className="lg:col-span-6 order-1 lg:order-2 flex justify-center lg:justify-end min-w-0">
            <div className="w-full max-w-xl lg:max-w-[560px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`showcase-${index}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded-2xl bg-white border border-neutral-200/90 shadow-[0_20px_50px_-15px_rgba(17,24,20,0.08)] overflow-hidden"
                >
                  {/* Top Editorial Image Frame */}
                  <div className="relative aspect-[16/10] sm:aspect-[16/10] w-full bg-neutral-100 overflow-hidden">
                    <EditableElement
                      targetId={`home.hero-slider.slides.${index}.secondaryImageUrl`}
                      componentKey="HeroSlider"
                      elementKey="imageUrl"
                      label="Slide Hero Image"
                      type="image"
                      defaultValue={currentSlide.secondaryImageUrl || currentSlide.imageUrl || ''}
                      className="w-full h-full"
                    >
                      {(val) =>
                        currentSlide.secondaryImageUrl || val || currentSlide.imageUrl ? (
                          <Image
                            decoding="async"
                            src={currentSlide.secondaryImageUrl || val || currentSlide.imageUrl || ''}
                            alt={
                              currentSlide.headline?.replace('$', '') ||
                              'Agrovet Solution'
                            }
                            fill
                            priority
                            className="object-cover object-center transition-transform duration-700 hover:scale-105"
                            sizes="(max-width: 1024px) 100vw, 560px"
                          />
                        ) : null
                      }
                    </EditableElement>

                    {/* Clean Top-Left Quality Badge */}
                    <div className="absolute top-3.5 left-3.5 bg-white/95 backdrop-blur-md text-[#111814] px-3 py-1.5 rounded-lg text-xs font-semibold shadow-xs border border-neutral-200/80 flex items-center gap-1.5">
                      <ShieldCheckIcon
                        className="w-4 h-4 shrink-0"
                        style={{ color: accentColor }}
                      />
                      <span>Verified Quality Standard</span>
                    </div>
                  </div>

                  {/* Integrated Bottom Product & Advisory Strip */}
                  <div className="p-4 sm:p-5 bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-neutral-100">
                    <div className="flex items-center gap-3.5 min-w-0">
                      {(currentSlide.productImageUrl || isEditorMode) && (
                        <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-neutral-100 border border-neutral-200/80 shrink-0">
                          <EditableElement
                            targetId={`home.hero-slider.slides.${index}.productImageUrl`}
                            componentKey="HeroSlider"
                            elementKey="productImageUrl"
                            label="Product Thumbnail"
                            type="image"
                            defaultValue={currentSlide.productImageUrl || ''}
                            className="w-full h-full"
                          >
                            {(val) =>
                              val || currentSlide.productImageUrl ? (
                                <Image
                                  src={val || currentSlide.productImageUrl || ''}
                                  alt="Featured Input"
                                  fill
                                  className="object-cover"
                                  sizes="56px"
                                />
                              ) : null
                            }
                          </EditableElement>
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="text-[11px] font-bold uppercase tracking-wider truncate"
                            style={{ color: accentColor }}
                          >
                            {currentSlide.type || 'Featured Input'}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[#111814] truncate mt-0.5">
                          Same-Day Countrywide Dispatch
                        </p>
                        <p className="text-xs text-neutral-500 flex items-center gap-1.5 mt-0.5 truncate">
                          <TruckIcon className="w-3.5 h-3.5 shrink-0 text-neutral-400" />
                          <span>Free Agronomist & Veterinary Support</span>
                        </p>
                      </div>
                    </div>

                    <Link
                      href={buildUrl(currentSlide.ctaLink || '#')}
                      className="w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold text-[#111814] bg-neutral-100 hover:bg-neutral-200/80 transition-colors"
                    >
                      <span>Specifications</span>
                      <ArrowRightIcon className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </motion.div>

      {/* ---------------------------------- */}
      {/* Executive Category Navigation Bar  */}
      {/* ---------------------------------- */}
      <div className="relative z-20 border-t border-neutral-200 bg-white">
        <div className="container mx-auto px-4 sm:px-6 lg:px-10">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 py-3 md:py-0">
            {/* Interactive Slide Category Tabs */}
            {slides.length > 1 ? (
              <div className="flex items-center justify-between md:justify-start gap-2 overflow-x-auto no-scrollbar">
                {/* Directional Controls */}
                <div className="flex items-center gap-1 pr-2 border-r border-neutral-200 shrink-0">
                  <button
                    type="button"
                    onClick={prevSlide}
                    aria-label="Previous slide"
                    className="w-8 h-8 rounded-lg text-neutral-600 hover:text-[#111814] hover:bg-neutral-100 flex items-center justify-center transition-colors"
                  >
                    <ChevronLeftIcon className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={nextSlide}
                    aria-label="Next slide"
                    className="w-8 h-8 rounded-lg text-neutral-600 hover:text-[#111814] hover:bg-neutral-100 flex items-center justify-center transition-colors"
                  >
                    <ChevronRightIcon className="w-4 h-4" />
                  </button>
                </div>

                {/* Category Tabs with Top Progress Rule */}
                <div className="flex items-center gap-1 sm:gap-2">
                  {slides.map((slide, i) => {
                    const isActive = i === index;
                    return (
                      <button
                        key={slide.id || i}
                        type="button"
                        onClick={() => goToSlide(i)}
                        aria-label={`View ${slide.type || `slide ${i + 1}`}`}
                        className={`relative px-3.5 py-3.5 text-xs sm:text-[13px] font-semibold transition-colors whitespace-nowrap flex items-center gap-2 ${
                          isActive
                            ? 'text-[#111814]'
                            : 'text-neutral-500 hover:text-[#111814]'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            key={`progress-${index}-${isPaused}`}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{
                              duration: isPaused || isEditorMode ? 0 : SLIDE_DURATION / 1000,
                              ease: 'linear',
                            }}
                            className="absolute top-0 left-0 right-0 h-[2.5px] origin-left"
                            style={{ backgroundColor: accentColor }}
                          />
                        )}
                        <span className="font-mono text-[11px] text-neutral-400">
                          0{i + 1}
                        </span>
                        <span>{slide.type || `Category 0${i + 1}`}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div />
            )}

            {/* Institutional Farmer Trust Strip */}
            <div className="flex items-center justify-center md:justify-end gap-2 py-1.5 md:py-3.5 text-xs text-neutral-600 border-t md:border-t-0 border-neutral-100">
              <CheckBadgeIcon
                className="w-4 h-4 shrink-0"
                style={{ color: accentColor }}
              />
              <span>
                Trusted by <strong className="font-semibold text-[#111814]">12,000+</strong> Commercial & Smallholder Farms Across Kenya
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}