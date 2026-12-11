'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SparklesIcon,
  ShoppingBagIcon,
  HeartIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon } from '@heroicons/react/24/solid';
import Image from 'next/image';
import Link from 'next/link';
import SidebarCard from '../SidebarCard';
import {
  useEditableContent,
  EditableElement,
} from '@/contexts/EditableContentContext';

const AUTO_PLAY_INTERVAL = 7000;

export default function IntegratedHeroSlider({
  heroSlides,
  themeSettings,
}: any) {
  const { buildUrl, isEditorMode } = useEditableContent();

  const primary = themeSettings?.primaryColor || '#FF8FA3';
  const secondary = themeSettings?.secondaryColor || '#70D6FF';

  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [wishlistedSlides, setWishlistedSlides] = useState<Record<number, boolean>>({});

  const slides =
    heroSlides?.length > 0
      ? heroSlides
      : [
          {
            imageUrl:
              'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=85',
            headline: 'Small Steps,\nBig Wonders',
            badgeText:
              'Thoughtfully crafted organic cotton essentials designed for gentle skin and peaceful moments.',
            subline: 'NEW ARRIVALS 2026',
            trustTag: '100% GOTS Organic',
            ctaText: 'Explore Collection',
            ctaLink: '/babyecommerce/products',
            color: primary,
          },
          {
            imageUrl:
              'https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?auto=format&fit=crop&w=1200&q=85',
            headline: 'Pure Play,\nPure Joy',
            badgeText:
              'Heirloom wooden toys and sensory sets inspired by Montessori learning at every milestone.',
            subline: 'MONTESSORI SERIES',
            trustTag: 'Non-Toxic & Child Safe',
            ctaText: 'Shop Toys',
            ctaLink: '/babyecommerce/products',
            color: secondary,
          },
        ];

  useEffect(() => {
    if (current >= slides.length) {
      setCurrent(0);
    }
  }, [current, slides.length]);

  const paginate = useCallback(
    (newDirection: number) => {
      setDirection(newDirection);
      setCurrent(
        (prev) => (prev + newDirection + slides.length) % slides.length
      );
    },
    [slides.length]
  );

  // Auto-advance slides
  useEffect(() => {
    if (isEditorMode || isPaused || slides.length <= 1) return;
    const timer = setInterval(() => paginate(1), AUTO_PLAY_INTERVAL);
    return () => clearInterval(timer);
  }, [paginate, isEditorMode, isPaused, slides.length, current]);

  const toggleWishlist = (idx: number) => {
    setWishlistedSlides((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const activeSlide = slides[current] || slides[0];
  const slideAccent = activeSlide.color || primary;
  const isWishlisted = !!wishlistedSlides[current];

  return (
    <section
      aria-label="Featured Baby Collections"
      className="w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-8 py-4 sm:py-6 lg:py-8 bg-white dark:bg-zinc-950 overflow-hidden"
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 lg:gap-6 items-stretch">
        {/* MAIN HERO STAGE (9 Cols on XL) */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="xl:col-span-9 relative isolate rounded-[2rem] sm:rounded-[2.5rem] xl:rounded-[3rem] overflow-hidden bg-gradient-to-br from-[#FFF9FA] via-[#FDFDFD] to-[#F5FAFF] dark:from-zinc-900 dark:via-zinc-900 dark:to-zinc-950 border border-zinc-200/70 dark:border-zinc-800/80 shadow-[0_20px_50px_rgba(0,0,0,0.04)] min-h-[600px] sm:min-h-[600px] lg:min-h-[620px] xl:min-h-[660px] flex flex-col justify-between"
        >
          {/* EDITOR SLIDE SWITCHER */}
          {isEditorMode && slides.length > 1 && (
            <div className="absolute top-4 right-4 z-40 flex items-center gap-1.5 bg-zinc-950/85 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/15 text-xs font-medium text-white shadow-lg">
              <span className="text-white/60 text-[10px] uppercase tracking-wider mr-1">
                Slide
              </span>
              {slides.map((_: any, idx: number) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Go to slide ${idx + 1}`}
                  aria-current={current === idx}
                  onClick={() => {
                    setDirection(idx > current ? 1 : -1);
                    setCurrent(idx);
                  }}
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all cursor-pointer ${
                    current === idx
                      ? 'bg-white text-black scale-110 shadow-sm'
                      : 'text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          )}

          {/* AMBIENT NURSERY HALO */}
          <motion.div
            key={`halo-${current}`}
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 0.18, scale: 1 }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
            className="absolute -right-16 -top-16 sm:right-8 sm:top-8 w-[320px] h-[320px] sm:w-[460px] sm:h-[460px] rounded-full blur-[90px] sm:blur-[120px] pointer-events-none"
            style={{ backgroundColor: slideAccent }}
          />

          {/* SLIDE CONTENT WITH SWIPE SUPPORT */}
          <AnimatePresence initial={false} custom={direction} mode="wait">
            <motion.div
              key={current}
              custom={direction}
              initial={{ opacity: 0, x: direction * 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -30 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.12}
              onDragEnd={(_, info) => {
                if (info.offset.x < -50) paginate(1);
                if (info.offset.x > 50) paginate(-1);
              }}
              className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 items-center gap-6 sm:gap-8 px-6 pt-10 pb-24 sm:px-10 sm:pt-12 sm:pb-24 lg:px-12 lg:py-12 xl:px-16"
            >
              {/* RIGHT / TOP: ARCHED STUDIO VISUAL FRAME */}
              <div className="lg:col-span-6 order-1 lg:order-2 flex items-center justify-center">
                <motion.div
                  initial={{ scale: 0.94, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                  className="relative w-full max-w-[260px] sm:max-w-[330px] lg:max-w-[400px] xl:max-w-[440px] aspect-[4/4.2]"
                >
                  {/* Decorative Soft Ring */}
                  <div
                    className="absolute -inset-2.5 sm:-inset-3.5 rounded-t-full rounded-b-[2.5rem] sm:rounded-b-[3rem] border-2 border-dashed opacity-35 pointer-events-none"
                    style={{ borderColor: slideAccent }}
                  />

                  {/* Main Image Container */}
                  <div className="relative w-full h-full rounded-t-full rounded-b-[2rem] sm:rounded-b-[2.5rem] overflow-hidden bg-white dark:bg-zinc-800 shadow-[0_24px_50px_rgba(0,0,0,0.08)] border-4 border-white dark:border-zinc-800">
                    <EditableElement
                      targetId={`home.hero-slider.slides.${current}.imageUrl`}
                      componentKey="HeroSlider"
                      elementKey="imageUrl"
                      label="Slide Image"
                      type="image"
                      defaultValue={activeSlide.productImageUrl || activeSlide.imageUrl || ''}
                      className="w-full h-full"
                    >
                      {(val) =>
                        activeSlide.productImageUrl || val || activeSlide.imageUrl ? (
                          <Image
                            src={activeSlide.productImageUrl || val || activeSlide.imageUrl}
                            alt={
                              activeSlide.headline?.replace('\n', ' ') ||
                              'Baby Collection'
                            }
                            fill
                            priority={current === 0}
                            sizes="(max-width: 639px) 260px, (max-width: 1023px) 330px, 440px"
                            className="object-cover object-center transition-transform duration-700 hover:scale-105"
                          />
                        ) : null
                      }
                    </EditableElement>
                  </div>

                  {/* Floating Safety / Quality Trust Pill */}
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.35, duration: 0.5 }}
                    className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-100 dark:border-zinc-800 shadow-lg absolute -bottom-3 -left-4 z-20"
                  >
                    <ShieldCheckIcon
                      className="w-4 h-4 shrink-0"
                      style={{ color: slideAccent }}
                    />
                    <span className="text-[11px] font-bold text-zinc-700 dark:text-zinc-200 tracking-wide">
                      {activeSlide.trustTag || 'Safe & Gentle for Baby'}
                    </span>
                  </motion.div>
                </motion.div>
              </div>

              {/* LEFT / BOTTOM: EDITORIAL STORYTELLING & ACTIONS */}
              <div className="lg:col-span-6 order-2 lg:order-1 flex flex-col items-center lg:items-start text-center lg:text-left gap-4 sm:gap-5">
                {/* SEASON / COLLECTION BADGE */}
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-800/90 border border-zinc-200/70 dark:border-zinc-700/80 shadow-xs">
                  <SparklesIcon
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
                    style={{ color: slideAccent }}
                  />
                  <EditableElement
                    targetId={`home.hero-slider.slides.${current}.subline`}
                    componentKey="HeroSlider"
                    elementKey="subline"
                    label="Slide Subtitle"
                    type="text"
                    defaultValue={activeSlide.subline || ''}
                  >
                    <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.18em] text-zinc-600 dark:text-zinc-300">
                      {activeSlide.subline}
                    </span>
                  </EditableElement>
                </div>

                {/* HEADLINE */}
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.headline`}
                  componentKey="HeroSlider"
                  elementKey="headline"
                  label="Slide Headline"
                  type="multiline"
                  defaultValue={activeSlide.headline || ''}
                  className="block w-full"
                >
                  {(val) => (
                    <h1 className="w-full font-serif italic text-zinc-900 dark:text-white text-[clamp(2.2rem,5vw,4.35rem)] font-bold leading-[1.05] tracking-tight">
                      {(val || activeSlide.headline || '')
                        .split('\n')
                        .map((line: string, i: number) => (
                          <span key={i} className="block">
                            {line}
                          </span>
                        ))}
                    </h1>
                  )}
                </EditableElement>

                {/* DESCRIPTION */}
                <EditableElement
                  targetId={`home.hero-slider.slides.${current}.badgeText`}
                  componentKey="HeroSlider"
                  elementKey="badgeText"
                  label="Slide Description"
                  type="text"
                  defaultValue={activeSlide.badgeText || ''}
                  className="block w-full"
                >
                  <p className="text-xs sm:text-sm md:text-base text-zinc-600 dark:text-zinc-400 max-w-md mx-auto lg:mx-0 font-normal leading-relaxed">
                    {activeSlide.badgeText}
                  </p>
                </EditableElement>

                {/* CTA GROUP */}
                <div className="flex items-center justify-center lg:justify-start gap-3 w-full sm:w-auto pt-2">
                  <Link
                    href={buildUrl(
                      activeSlide.ctaLink || '/babyecommerce/products'
                    )}
                    className="flex-1 sm:flex-none"
                  >
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="w-full sm:w-auto flex items-center justify-center gap-2.5 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 px-6 sm:px-8 py-3.5 sm:py-4 rounded-2xl font-bold shadow-lg hover:shadow-xl transition-shadow cursor-pointer"
                    >
                      <EditableElement
                        targetId={`home.hero-slider.slides.${current}.ctaText`}
                        componentKey="HeroSlider"
                        elementKey="ctaText"
                        label="Slide Button Text"
                        type="text"
                        defaultValue={activeSlide.ctaText || ''}
                      >
                        <span className="uppercase tracking-[0.15em] text-[10px] sm:text-xs whitespace-nowrap">
                          {activeSlide.ctaText}
                        </span>
                      </EditableElement>
                      <ShoppingBagIcon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                    </motion.button>
                  </Link>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => toggleWishlist(current)}
                    aria-label={
                      isWishlisted
                        ? 'Remove collection from favorites'
                        : 'Save collection to favorites'
                    }
                    className={`shrink-0 p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer shadow-xs ${
                      isWishlisted
                        ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-500'
                        : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    {isWishlisted ? (
                      <HeartSolidIcon className="w-5 h-5 text-rose-500" />
                    ) : (
                      <HeartIcon className="w-5 h-5" />
                    )}
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* BOTTOM CONTROLS BAR */}
          <div className="absolute bottom-5 sm:bottom-7 left-6 sm:left-10 lg:left-12 right-6 sm:right-10 lg:right-12 flex items-center justify-between z-30">
            <div className="flex items-center gap-2">
              <NavBtn
                label="Previous slide"
                icon={<ChevronLeftIcon className="w-4 h-4 sm:w-5 sm:h-5" />}
                onClick={() => paginate(-1)}
              />
              <NavBtn
                label="Next slide"
                icon={<ChevronRightIcon className="w-4 h-4 sm:w-5 sm:h-5" />}
                onClick={() => paginate(1)}
              />
            </div>

            {/* Animated Progress Indicators */}
            <div className="flex items-center gap-2">
              {slides.map((_: any, i: number) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Go to slide ${i + 1}`}
                  onClick={() => {
                    setDirection(i > current ? 1 : -1);
                    setCurrent(i);
                  }}
                  className="relative h-2 rounded-full overflow-hidden transition-all duration-300 cursor-pointer bg-zinc-200/80 dark:bg-zinc-700/80"
                  style={{ width: current === i ? '2.5rem' : '0.5rem' }}
                >
                  {current === i && (
                    <motion.span
                      key={`bar-${current}-${isPaused}`}
                      initial={{ width: '0%' }}
                      animate={{ width: '100%' }}
                      transition={{
                        duration:
                          isPaused || isEditorMode
                            ? 0.2
                            : AUTO_PLAY_INTERVAL / 1000,
                        ease: 'linear',
                      }}
                      className="absolute inset-y-0 left-0 rounded-full bg-zinc-900 dark:bg-white"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* SIDEBAR CURATED CATEGORY CARDS (3 Cols on XL) */}
        <div className="xl:col-span-3 flex flex-row xl:flex-col gap-4 sm:gap-5 overflow-x-auto xl:overflow-visible pb-2 xl:pb-0 snap-x snap-mandatory scrollbar-hide">
          <SidebarCard
            title="Sustainable"
            subtitle="Wooden Toys"
            badge="Ages 0–3"
            href={buildUrl('/babyecommerce/products?category=toys')}
            img="https://images.unsplash.com/photo-1596461404969-9ae70f2830c1?auto=format&fit=crop&w=600&q=80"
            lightBg="#F0F9FF"
            accentColor="#0284C7"
          />

          <SidebarCard
            title="Organic"
            subtitle="Nursery Softs"
            badge="GOTS Certified"
            href={buildUrl('/babyecommerce/products?category=essentials')}
            img="https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=600&q=80"
            lightBg="#FFF5F7"
            accentColor="#E11D48"
          />
        </div>
      </div>
    </section>
  );
}

function NavBtn({
  icon,
  onClick,
  label,
}: {
  icon: React.ReactNode;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white/90 dark:bg-zinc-800/90 backdrop-blur-md border border-zinc-200/70 dark:border-zinc-700 shadow-sm text-zinc-800 dark:text-white active:scale-90 transition-all hover:bg-zinc-900 hover:text-white dark:hover:bg-white dark:hover:text-zinc-900 cursor-pointer"
    >
      {icon}
    </button>
  );
}