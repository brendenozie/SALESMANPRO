'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import Image from 'next/image';
import {
  ShoppingBagIcon,
  StarIcon,
  HandThumbUpIcon,
  SparklesIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowUpRightIcon,
} from '@heroicons/react/24/solid';
import { PlayIcon } from '@heroicons/react/24/outline';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

const AUTO_ADVANCE_MS = 8000;

interface PetHeroSlide {
  title: string;
  suffix: string;
  description: string;
  image: string;
  productImg: string;
  productName?: string;
  ctaText?: string;
  ctaLink?: string;
  color: string;
  tag: string;
  stat: string;
}

const DEFAULT_SLIDES: PetHeroSlide[] = [
  {
    title: 'Tail-Wagging',
    suffix: 'Comfort',
    description:
      'Because your best friend deserves a bed that feels like a gentle hug. Explore vet-approved orthopedic beds and cozy essentials.',
    image:
      'https://images.unsplash.com/photo-1583511655826-05700d52f4d9?auto=format&fit=crop&w=1000&q=85',
    productImg:
      'https://images.unsplash.com/photo-1583511655826-05700d52f4d9?auto=format&fit=crop&w=400&q=80',
    productName: 'Plush Orthopedic Lounger',
    ctaText: 'Shop Dog Essentials',
    ctaLink: '/shop',
    color: '#FFB344',
    tag: 'New for Puppies & Dogs',
    stat: '98% Cozy Rating',
  },
  {
    title: 'Pure Purr',
    suffix: 'Luxury',
    description:
      'Turn your home into a feline sanctuary. Durable sisal scratching posts, window perches, and interactive play sets.',
    image:
      'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=1000&q=85',
    productImg:
      'https://images.unsplash.com/photo-1513245543132-31f507417b26?auto=format&fit=crop&w=400&q=80',
    productName: 'Sisal Climbing Tower',
    ctaText: 'Shop Cat Favorites',
    ctaLink: '/shop',
    color: '#9575CD',
    tag: 'Cat Favorites',
    stat: 'Scratch-Tough Sisal',
  },
];

export default function WelcomingPetHero({
  heroSlides,
  themeSettings,
}: {
  heroSlides?: any[];
  themeSettings?: any;
}) {
  const { buildUrl, isEditorMode, isPreviewMode } = useEditableContent();
  const [index, setIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const fallbackAccent = themeSettings?.primaryColor || '#FFB344';

  const slidesToUse: PetHeroSlide[] =
    heroSlides && heroSlides.length > 0
      ? heroSlides.map((slide, idx) => {
          const base = DEFAULT_SLIDES[idx % DEFAULT_SLIDES.length];
          return {
            title: slide.title || slide.headline || base.title,
            suffix: slide.suffix || slide.badgeText || base.suffix,
            description: slide.description || slide.subline || base.description,
            image: slide.productImageUrl || slide.image || slide.imageUrl || base.image,
            productImg:
              slide.secondaryImageUrl ||
              (slide.productImageUrl
                ? base.productImg
                : slide.productImg || base.productImg),
            productName: slide.productName || base.productName,
            ctaText: slide.ctaText || base.ctaText,
            ctaLink: slide.ctaLink || base.ctaLink,
            color: slide.color || fallbackAccent,
            tag: slide.tag || base.tag,
            stat: slide.stat || base.stat,
          };
        })
      : DEFAULT_SLIDES;

  useEffect(() => {
    if (index >= slidesToUse.length) {
      setIndex(0);
    }
  }, [index, slidesToUse.length]);

  const goToSlide = useCallback(
    (nextIdx: number) => {
      const wrapped = (nextIdx + slidesToUse.length) % slidesToUse.length;
      setIndex(wrapped);
    },
    [slidesToUse.length]
  );

  useEffect(() => {
    if (
      slidesToUse.length <= 1 ||
      isPaused ||
      (isEditorMode && !isPreviewMode)
    ) {
      return;
    }
    const timer = setInterval(() => {
      goToSlide(index + 1);
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(timer);
  }, [slidesToUse.length, isPaused, isEditorMode, isPreviewMode, index, goToSlide]);

  const activeSlide = slidesToUse[index] || DEFAULT_SLIDES[0];

  return (
    <section
      aria-label="Featured Pet Collections"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative min-h-[100svh] lg:min-h-[720px] xl:min-h-[780px] bg-[#FFFDF9] dark:bg-stone-950 flex items-center overflow-hidden pt-24 pb-14 sm:pt-28 sm:pb-16 lg:py-12 transition-colors duration-500"
    >
      {/* Editor Slide Navigation Toolbar */}
      {isEditorMode && !isPreviewMode && slidesToUse.length > 1 && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-stone-900/95 text-white px-3.5 py-1.5 rounded-full text-xs font-mono shadow-xl border border-stone-700">
          <span className="text-stone-400">Slide:</span>
          {slidesToUse.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goToSlide(idx);
              }}
              className={`px-2.5 py-0.5 rounded-full transition-colors cursor-pointer ${
                index === idx
                  ? 'bg-amber-400 text-stone-950 font-bold'
                  : 'bg-stone-800 hover:bg-stone-700 text-stone-300'
              }`}
            >
              #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* Soft Ambient Background Shapes */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-24 -right-24 w-[340px] h-[340px] sm:w-[520px] sm:h-[520px] rounded-full blur-[120px] opacity-20 transition-colors duration-700"
          style={{ backgroundColor: activeSlide.color }}
        />
        <div
          className="absolute -bottom-28 -left-24 w-[300px] h-[300px] sm:w-[440px] sm:h-[440px] rounded-full blur-[120px] opacity-15 transition-colors duration-700"
          style={{ backgroundColor: activeSlide.color }}
        />
      </div>

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-10 items-center">
          {/* LEFT CONTENT COLUMN */}
          <div className="lg:col-span-6 order-2 lg:order-1 min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
                className="space-y-4 sm:space-y-5 text-center lg:text-left"
              >
                {/* Badge */}
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-stone-900 shadow-2xs border border-stone-200/80 dark:border-stone-800">
                  <SparklesIcon
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: activeSlide.color }}
                  />
                  <EditableElement
                    targetId={`home.hero-slider.slides.${index}.badgeText`}
                    componentKey="HeroSlider"
                    elementKey="badgeText"
                    label="Slide Badge"
                    type="text"
                    defaultValue={activeSlide.tag}
                  >
                    <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.18em] text-stone-600 dark:text-stone-300">
                      {activeSlide.tag}
                    </span>
                  </EditableElement>
                </div>

                {/* Balanced Fluid Headline */}
                <h1 className="text-[clamp(2.25rem,4.8vw,4.75rem)] font-black text-stone-900 dark:text-white leading-[1.06] tracking-tight">
                  <EditableElement
                    targetId={`home.hero-slider.slides.${index}.headline`}
                    componentKey="HeroSlider"
                    elementKey="headline"
                    label="Slide Title"
                    type="text"
                    defaultValue={activeSlide.title}
                  >
                    <span className="block">{activeSlide.title}</span>
                  </EditableElement>

                  <span className="relative inline-block mt-1">
                    <EditableElement
                      targetId={`home.hero-slider.slides.${index}.suffix`}
                      componentKey="HeroSlider"
                      elementKey="suffix"
                      label="Slide Highlight"
                      type="text"
                      defaultValue={activeSlide.suffix}
                    >
                      <span
                        className="relative z-10 font-serif italic font-bold pr-1"
                        style={{ color: activeSlide.color }}
                      >
                        {activeSlide.suffix}
                      </span>
                    </EditableElement>
                    <span
                      aria-hidden="true"
                      className="absolute bottom-1 left-0 w-full h-2.5 sm:h-3.5 rounded-full -z-10 opacity-25"
                      style={{ backgroundColor: activeSlide.color }}
                    />
                  </span>
                </h1>

                {/* Description */}
                <EditableElement
                  targetId={`home.hero-slider.slides.${index}.subline`}
                  componentKey="HeroSlider"
                  elementKey="subline"
                  label="Slide Description"
                  type="multiline"
                  defaultValue={activeSlide.description}
                >
                  <p className="text-sm sm:text-base lg:text-lg text-stone-600 dark:text-stone-300 max-w-md lg:max-w-lg mx-auto lg:mx-0 leading-relaxed font-medium">
                    {activeSlide.description}
                  </p>
                </EditableElement>

                {/* Primary & Secondary Actions */}
                <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center lg:justify-start">
                  <Link
                    href={buildUrl(activeSlide.ctaLink || '/shop')}
                    style={{
                      backgroundColor: activeSlide.color,
                      boxShadow: `0 14px 28px -8px ${activeSlide.color}88`,
                    }}
                    className="group px-7 py-3.5 sm:py-4 rounded-2xl text-stone-950 font-extrabold text-sm sm:text-base hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <ShoppingBagIcon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 transition-transform group-hover:-rotate-6" />
                    <EditableElement
                      targetId={`home.hero-slider.slides.${index}.ctaText`}
                      componentKey="HeroSlider"
                      elementKey="ctaText"
                      label="CTA Button Text"
                      type="text"
                      defaultValue={activeSlide.ctaText || 'Shop Now'}
                    >
                      <span>{activeSlide.ctaText || 'Shop Now'}</span>
                    </EditableElement>
                  </Link>

                  <Link
                    href={buildUrl('/about')}
                    className="px-6 py-3.5 sm:py-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-100 font-bold text-sm sm:text-base hover:bg-stone-50 dark:hover:bg-stone-800/80 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                  >
                    <span>Our Story</span>
                    <PlayIcon className="w-4 h-4 text-stone-400" />
                  </Link>
                </div>

                {/* Pagination Dots + Arrow Controls */}
                {slidesToUse.length > 1 && (
                  <div className="flex items-center gap-4 pt-4 justify-center lg:justify-start">
                    <div className="flex items-center gap-2">
                      {slidesToUse.map((_, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => goToSlide(i)}
                          className={`h-2 rounded-full transition-all duration-400 cursor-pointer ${
                            index === i
                              ? 'w-9'
                              : 'w-2.5 bg-stone-300 dark:bg-stone-700 hover:bg-stone-400'
                          }`}
                          style={{
                            backgroundColor:
                              index === i ? activeSlide.color : undefined,
                          }}
                          aria-label={`Go to slide ${i + 1}`}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => goToSlide(index - 1)}
                        aria-label="Previous slide"
                        className="w-9 h-9 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex items-center justify-center text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
                      >
                        <ChevronLeftIcon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => goToSlide(index + 1)}
                        aria-label="Next slide"
                        className="w-9 h-9 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex items-center justify-center text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
                      >
                        <ChevronRightIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* RIGHT VISUAL ARTWORK COLUMN */}
          <div className="lg:col-span-6 order-1 lg:order-2 relative px-3 sm:px-6">
            <div className="relative w-full aspect-square max-w-[280px] sm:max-w-[390px] lg:max-w-[460px] mx-auto">
              {/* Gentle Organic Morphing Backdrop */}
              <motion.div
                animate={{
                  borderRadius: [
                    '42% 58% 68% 32% / 42% 48% 52% 58%',
                    '58% 42% 36% 64% / 56% 36% 64% 44%',
                    '42% 58% 68% 32% / 42% 48% 52% 58%',
                  ],
                }}
                transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute inset-0 opacity-20 scale-105 pointer-events-none transition-colors duration-700"
                style={{ backgroundColor: activeSlide.color }}
              />

              {/* Main Pet Portrait Container */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={index}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.03 }}
                  transition={{ duration: 0.45 }}
                  className="relative z-10 w-full h-full p-2 sm:p-3"
                >
                  <div className="relative w-full h-full rounded-[2rem] sm:rounded-[3.5rem] lg:rounded-[4.5rem] overflow-hidden shadow-2xl border-[6px] sm:border-[10px] border-white dark:border-stone-900 bg-stone-100 dark:bg-stone-800">
                    <EditableElement
                      targetId={`home.hero-slider.slides.${index}.imageUrl`}
                      componentKey="HeroSlider"
                      elementKey="imageUrl"
                      label="Slide Image"
                      type="image"
                      defaultValue={activeSlide.image}
                    >
                      {(resolvedSrc) => (
                        <Image
                          src={resolvedSrc || activeSlide.image}
                          alt={`${activeSlide.title} ${activeSlide.suffix}`}
                          fill
                          priority={index === 0}
                          sizes="(max-width: 639px) 280px, (max-width: 1023px) 390px, 460px"
                          className="w-full h-full object-cover object-center transition-transform duration-700 hover:scale-105"
                        />
                      )}
                    </EditableElement>
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Floating Trust Metric Pill (Tablet & Desktop) */}
              <motion.div
                key={`stat-${index}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.15 }}
                className="hidden sm:flex items-center gap-3 absolute -right-2 sm:-right-4 top-6 sm:top-10 z-20 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md px-4 py-3 rounded-2xl shadow-xl border border-stone-100 dark:border-stone-800"
              >
                <div
                  className="p-2 rounded-xl shrink-0"
                  style={{ backgroundColor: `${activeSlide.color}28` }}
                >
                  <HandThumbUpIcon
                    className="w-5 h-5"
                    style={{ color: activeSlide.color }}
                  />
                </div>
                <div>
                  <p className="text-[9px] font-extrabold text-stone-400 uppercase tracking-widest leading-none mb-1">
                    Pet Parent Pick
                  </p>
                  <p className="text-xs sm:text-sm font-black text-stone-900 dark:text-white">
                    {activeSlide.stat}
                  </p>
                </div>
              </motion.div>

              {/* Bottom Interactive Featured Product Card */}
              <motion.div
                animate={{ y: [0, -6, 0] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute left-0 -bottom-3 sm:-left-4 sm:-bottom-4 z-20"
              >
                <Link
                  href={buildUrl(activeSlide.ctaLink || '/shop')}
                  className="group bg-stone-900 dark:bg-stone-800 text-white p-2.5 sm:p-3.5 pr-4 rounded-2xl sm:rounded-3xl shadow-2xl flex items-center gap-3 border-2 border-white dark:border-stone-700 hover:border-amber-300/60 transition-colors"
                >
                  <div className="relative w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white/10 overflow-hidden shrink-0">
                    <Image
                      src={activeSlide.productImg}
                      alt={activeSlide.productName || 'Featured pet item'}
                      fill
                      sizes="48px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] font-bold text-stone-400 uppercase tracking-wider leading-none mb-1">
                      {activeSlide.productName || activeSlide.tag}
                    </p>
                    <div className="flex items-center gap-2">
                      <div className="flex gap-0.5">
                        {[...Array(5)].map((_, i) => (
                          <StarIcon
                            key={i}
                            className="w-3 h-3 text-amber-400"
                          />
                        ))}
                      </div>
                      <ArrowUpRightIcon className="w-3.5 h-3.5 text-stone-400 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                    </div>
                  </div>
                </Link>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}