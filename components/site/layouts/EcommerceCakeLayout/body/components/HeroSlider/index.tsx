'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { HeroSlide } from '@/types/typings';
import {
  SparklesIcon,
  ShoppingBagIcon,
  ArrowRightIcon,
  CakeIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  StarIcon,
} from '@heroicons/react/24/outline';
import { StarIcon as StarSolidIcon } from '@heroicons/react/24/solid';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

const AUTO_ADVANCE_DELAY = 8000;

interface ExtendedHeroSlide extends HeroSlide {
  subtitle?: string;
  featuredLabel?: string;
  featuredTitle?: string;
  featuredPrice?: string;
}

export default function HeroSlider({
  heroSlides,
  themeSettings,
}: {
  heroSlides: ExtendedHeroSlide[] | null;
  themeSettings: any;
}) {
  const { buildUrl, isEditorMode } = useEditableContent();
  const primary = themeSettings?.primaryColor || '#D97706';
  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Subtle Parallax Mouse Effect (Desktop only)
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 45, damping: 25 });
  const springY = useSpring(mouseY, { stiffness: 45, damping: 25 });

  const heroSlidesToShow: ExtendedHeroSlide[] = (
    heroSlides?.length
      ? heroSlides
      : [
          {
            imageUrl:
              'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=1800&q=85',
            headline: 'Experience Sweet Perfection',
            subtitle:
              'Handcrafted artisan cakes, delicate French pastries, and bespoke celebration creations baked fresh every morning.',
            badgeText: 'Artisan Patisserie & Custom Cakes',
            ctaText: 'Shop All Bakes',
            ctaLink: '/cakeecommerce/products',
            featuredLabel: "Chef's Signature",
            featuredTitle: 'Velvet Ganache Torte',
            featuredPrice: 'Baked Fresh Daily',
          },
        ]
  ).map((slide) => ({
    ...slide,
    headline: slide.headline || 'Experience Sweet Perfection',
    subtitle:
      slide.subtitle ||
      'Handcrafted with Belgian chocolate, Madagascar vanilla, and locally sourced seasonal fruits.',
    badgeText: slide.badgeText || 'Artisan Patisserie & Daily Delights',
    featuredLabel: slide.featuredLabel || "Baker's Highlight",
    featuredTitle: slide.featuredTitle || 'Artisan Celebration Collection',
    featuredPrice: slide.featuredPrice || 'Same-Day Delivery',
  }));

  const handleMouseMove = (e: React.MouseEvent) => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) return;
    const { clientX, clientY } = e;
    const moveX = (clientX - window.innerWidth / 2) / 45;
    const moveY = (clientY - window.innerHeight / 2) / 45;
    mouseX.set(moveX);
    mouseY.set(moveY);
  };

  const nextSlide = useCallback(() => {
    setCurrent((prev) => (prev + 1) % heroSlidesToShow.length);
  }, [heroSlidesToShow.length]);

  const prevSlide = useCallback(() => {
    setCurrent((prev) => (prev - 1 + heroSlidesToShow.length) % heroSlidesToShow.length);
  }, [heroSlidesToShow.length]);

  useEffect(() => {
    if (isEditorMode || isPaused || heroSlidesToShow.length <= 1) return;
    const timer = setInterval(nextSlide, AUTO_ADVANCE_DELAY);
    return () => clearInterval(timer);
  }, [nextSlide, isEditorMode, isPaused, heroSlidesToShow.length, current]);

  return (
    <section
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative w-full h-[100svh] min-h-[640px] max-h-[1080px] overflow-hidden bg-[#120D0A] select-none"
    >
      {/* Editor Slide Switcher */}
      {isEditorMode && heroSlidesToShow.length > 1 && (
        <div className="absolute top-24 right-4 md:right-8 z-40 flex items-center gap-1.5 bg-black/80 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/20 text-xs font-medium text-white shadow-xl">
          <span className="text-white/60 text-[10px] uppercase tracking-wider mr-1">Slide</span>
          {heroSlidesToShow.map((_, idx) => (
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

      <AnimatePresence mode="wait">
        {heroSlidesToShow.map(
          (slide, idx) =>
            idx === current && (
              <motion.div
                key={idx}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.7, ease: 'easeInOut' }}
                className="absolute inset-0 w-full h-full"
              >
                {/* Cinematic Background with Parallax + Gentle Ken Burns Zoom */}
                <motion.div
                  style={{ x: springX, y: springY }}
                  initial={{ scale: 1.12 }}
                  animate={{ scale: 1.04 }}
                  transition={{ duration: 10, ease: 'easeOut' }}
                  className="absolute inset-0 w-full h-full"
                >
                  <EditableElement
                    targetId={`home.hero-slider.slides.${idx}.imageUrl`}
                    componentKey="HeroSlider"
                    elementKey="imageUrl"
                    label="Slide Background Image"
                    type="image"
                    defaultValue={slide.productImageUrl || slide.imageUrl || ''}
                    className="w-full h-full"
                  >
                    {(val) => (
                      <Image
                        decoding="async"
                        src={slide.productImageUrl || val || slide.imageUrl || ''}
                        alt={slide.headline || 'Artisan Bakery Showcase'}
                        fill
                        priority
                        sizes="100vw"
                        className="object-cover object-center brightness-[0.55] sm:brightness-[0.65] lg:brightness-[0.72]"
                      />
                    )}
                  </EditableElement>
                </motion.div>

                {/* Warm Espresso & Vignette Lighting Overlays */}
                <div className="absolute inset-0 bg-gradient-to-r from-[#120D0A]/95 via-[#120D0A]/65 to-[#120D0A]/20 pointer-events-none" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#120D0A] via-transparent to-[#120D0A]/40 pointer-events-none" />
                <div
                  className="absolute -left-24 top-1/3 w-[500px] h-[500px] rounded-full blur-[140px] opacity-20 pointer-events-none"
                  style={{ backgroundColor: primary }}
                />

                {/* Main Content Container */}
                <div className="relative h-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 flex flex-col justify-center pt-20 pb-24 lg:py-0">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                    {/* Left Column: Editorial Typography & CTAs */}
                    <div className="lg:col-span-8 max-w-3xl">
                      {/* Floating Artisan Badge */}
                      <motion.div
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5, delay: 0.1 }}
                        className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/[0.08] backdrop-blur-md border border-white/15 mb-5 sm:mb-7 shadow-lg"
                      >
                        <SparklesIcon
                          className="w-4 h-4 shrink-0"
                          style={{ color: primary }}
                        />
                        <EditableElement
                          targetId={`home.hero-slider.slides.${idx}.badgeText`}
                          componentKey="HeroSlider"
                          elementKey="badgeText"
                          label="Slide Badge"
                          type="text"
                          defaultValue={slide.badgeText || ''}
                        >
                          <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.22em] text-amber-50/95">
                            {slide.badgeText}
                          </span>
                        </EditableElement>
                      </motion.div>

                      {/* Fluid Editorial Headline */}
                      <div className="mb-5 sm:mb-6">
                        <EditableElement
                          targetId={`home.hero-slider.slides.${idx}.headline`}
                          componentKey="HeroSlider"
                          elementKey="headline"
                          label="Slide Headline"
                          type="multiline"
                          defaultValue={slide.headline || ''}
                          className="block"
                        >
                          {(val) => {
                            const hText = val || slide.headline || '';
                            const parts = hText.trim().split(' ');
                            const lastWord = parts.pop() || '';
                            const firstWords = parts.join(' ');
                            return (
                              <motion.h1
                                initial={{ opacity: 0, y: 24 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                className="text-[clamp(2.5rem,6.2vw,5.5rem)] font-extrabold text-white leading-[1.04] tracking-tight"
                              >
                                {firstWords}{' '}
                                <span
                                  className="block sm:inline italic font-serif font-normal bg-clip-text text-transparent bg-gradient-to-r from-amber-200 via-white to-amber-100/80"
                                >
                                  {lastWord}
                                </span>
                              </motion.h1>
                            );
                          }}
                        </EditableElement>
                      </div>

                      {/* Supporting Subheadline for Balance & Context */}
                      <motion.p
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, delay: 0.35 }}
                        className="text-sm sm:text-base md:text-lg text-stone-300/90 font-normal leading-relaxed max-w-xl mb-8 sm:mb-10"
                      >
                        {slide.subtitle}
                      </motion.p>

                      {/* Primary & Secondary Actions */}
                      <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, delay: 0.45 }}
                        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 sm:gap-5"
                      >
                        <Link
                          href={buildUrl(slide.ctaLink || '/cakeecommerce/products')}
                          className="w-full sm:w-auto"
                        >
                          <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            className="relative overflow-hidden group flex items-center justify-center gap-3 px-8 py-4 rounded-full text-white font-bold uppercase tracking-widest text-xs shadow-[0_10px_30px_-5px_rgba(217,119,6,0.45)] transition-all w-full sm:w-auto cursor-pointer"
                            style={{ backgroundColor: primary }}
                          >
                            {/* Subtle Shimmer Sweep */}
                            <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                            <ShoppingBagIcon className="w-4 h-4 relative z-10" />
                            <EditableElement
                              targetId={`home.hero-slider.slides.${idx}.ctaText`}
                              componentKey="HeroSlider"
                              elementKey="ctaText"
                              label="Slide Button Text"
                              type="text"
                              defaultValue={slide.ctaText || 'Shop All Bakes'}
                            >
                              <span className="relative z-10">{slide.ctaText}</span>
                            </EditableElement>
                            <ArrowRightIcon className="w-4 h-4 relative z-10 transition-transform duration-300 group-hover:translate-x-1" />
                          </motion.button>
                        </Link>

                        <Link
                          href={buildUrl('/cakeecommerce/categories')}
                          className="group flex items-center justify-center sm:justify-start gap-3 px-6 py-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] backdrop-blur-md border border-white/15 text-white transition-all"
                        >
                          <CakeIcon className="w-4 h-4 text-amber-300 transition-transform duration-300 group-hover:rotate-12" />
                          <span className="font-semibold text-xs uppercase tracking-widest">
                            Explore Menu
                          </span>
                        </Link>
                      </motion.div>
                    </div>

                    {/* Right Column: Floating Glassmorphic Highlight Card (Desktop/Large Tablet Balance) */}
                    <motion.div
                      initial={{ opacity: 0, x: 30 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.8, delay: 0.5, ease: 'easeOut' }}
                      className="hidden lg:flex lg:col-span-4 justify-end"
                    >
                      <div className="w-full max-w-[310px] p-6 rounded-3xl bg-white/[0.07] backdrop-blur-xl border border-white/15 shadow-2xl text-white space-y-4">
                        <div className="flex items-center justify-between">
                          <span
                            className="text-[10px] font-bold uppercase tracking-[0.2em] px-2.5 py-1 rounded-full bg-white/10"
                            style={{ color: primary }}
                          >
                            {slide.featuredLabel}
                          </span>
                          <div className="flex items-center gap-0.5 text-amber-400">
                            {[...Array(5)].map((_, sIdx) => (
                              <StarSolidIcon key={sIdx} className="w-3.5 h-3.5" />
                            ))}
                          </div>
                        </div>

                        <div>
                          <h3 className="font-serif italic text-2xl text-white leading-snug">
                            {slide.featuredTitle}
                          </h3>
                          <p className="text-xs text-stone-300/80 mt-1">
                            100% preservative-free ingredients, crafted to order by our master pastry chefs.
                          </p>
                        </div>

                        <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                          <span className="text-stone-300 font-medium">{slide.featuredPrice}</span>
                          <Link
                            href={buildUrl(slide.ctaLink || '/cakeecommerce/products')}
                            className="inline-flex items-center gap-1 font-bold uppercase tracking-wider hover:underline"
                            style={{ color: primary }}
                          >
                            Order <ArrowRightIcon className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </motion.div>
                  </div>
                </div>
              </motion.div>
            )
        )}
      </AnimatePresence>

      {/* Bottom Controls Bar: Animated Progress Indicators + Prev/Next Arrows */}
      <div className="absolute bottom-6 sm:bottom-10 left-0 right-0 z-30">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 flex items-center justify-between gap-4">
          {/* Slide Progress Tracks */}
          <div className="flex items-center gap-3 flex-1 max-w-xs sm:max-w-sm">
            {heroSlidesToShow.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setCurrent(i)}
                className="group relative h-1.5 flex-1 rounded-full bg-white/20 overflow-hidden cursor-pointer"
                aria-label={`Go to slide ${i + 1}`}
              >
                {current === i ? (
                  <motion.div
                    key={`progress-${current}-${isPaused}`}
                    initial={{ width: '0%' }}
                    animate={{ width: isPaused || isEditorMode ? '100%' : '100%' }}
                    transition={{
                      duration: isPaused || isEditorMode ? 0.3 : AUTO_ADVANCE_DELAY / 1000,
                      ease: 'linear',
                    }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: primary }}
                  />
                ) : (
                  <div className="h-full w-0 group-hover:w-full bg-white/40 transition-all duration-300" />
                )}
              </button>
            ))}
            <span className="text-[11px] font-mono font-semibold text-white/70 ml-2">
              0{current + 1} / 0{heroSlidesToShow.length}
            </span>
          </div>

          {/* Manual Navigation Arrows (Shown when > 1 slide) */}
          {heroSlidesToShow.length > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous slide"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/[0.08] hover:bg-white/20 backdrop-blur-md border border-white/15 flex items-center justify-center text-white transition-all active:scale-95 cursor-pointer"
              >
                <ChevronLeftIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next slide"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/[0.08] hover:bg-white/20 backdrop-blur-md border border-white/15 flex items-center justify-center text-white transition-all active:scale-95 cursor-pointer"
              >
                <ChevronRightIcon className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}