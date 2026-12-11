'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRightIcon, ArrowLeftIcon, GlobeAmericasIcon, PlayIcon } from "@heroicons/react/24/outline";
import Image from 'next/image';
import { HeroSlide, StoreForm } from '@/types/typings';
import { EditableElement, useEditableContent } from '@/components/site/EditableElement';

const autoAdvanceDelay = 6000;

export interface HeroSliderProps {
  heroSlides?: HeroSlide[] | null;
  themeSettings?: any;
  name?: string;
  pagedata?: StoreForm;
}

export default function HeroSlider({ heroSlides, themeSettings, name, pagedata }: HeroSliderProps) {
  const { isEditorMode, isPreviewMode } = useEditableContent();

  // 1. Data Handling & Authentic DB Fallbacks
  const slides = useMemo(() => {
    const isGenericTemplate = (s: any) =>
      s?.headline === "Driving Sustainable Impact & Innovation" ||
      s?.headline === "Corporate Hero Banner" ||
      s?.subline === "Delivering world-class solutions across sectors.";

    const validSlides = (heroSlides || []).filter(
      (s) => s && (s.imageUrl || (s.headline && !isGenericTemplate(s)) || (s.subline && !isGenericTemplate(s)))
    );

    if (validSlides.length > 0) {
      return validSlides.map((s) => ({
        ...s,
        imageUrl: s.productImageUrl || s.imageUrl || pagedata?.bannerUrl || pagedata?.logoUrl || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564',
        headline: s.headline || pagedata?.tagline || pagedata?.name || name || 'Corporate Excellence',
        subline: s.subline || pagedata?.description || 'Delivering high-value strategic solutions and verified execution.',
        badgeText: s.badgeText || pagedata?.name || 'Corporate Profile',
        ctaText: s.ctaText || 'Review Portfolio',
        ctaLink: s.ctaLink || '#corporate-profile',
      }));
    }

    const heroCfg = (pagedata as any)?.heroConfig;
    if (heroCfg && !isGenericTemplate(heroCfg) && (heroCfg.headline || heroCfg.title || heroCfg.imageUrl || heroCfg.subline || heroCfg.description)) {
      return [
        {
          id: 'hero-config-1',
          imageUrl: heroCfg.productImageUrl || heroCfg.imageUrl || pagedata?.bannerUrl || pagedata?.logoUrl || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564',
          headline: heroCfg.headline || heroCfg.title || pagedata?.tagline || pagedata?.name || name || 'Corporate Excellence',
          subline: heroCfg.subline || heroCfg.description || pagedata?.description || 'Delivering high-value strategic solutions and verified execution.',
          badgeText: heroCfg.badgeText || heroCfg.eyebrow || pagedata?.name || 'Corporate Profile',
          ctaText: heroCfg.ctaText || heroCfg.primaryButtonText || 'Review Portfolio',
          ctaLink: heroCfg.ctaLink || heroCfg.primaryButtonUrl || '#corporate-profile',
          videoLink: heroCfg.videoLink || null,
          type: 'image',
          order: 0,
        } as HeroSlide,
      ];
    }

    const companyName = pagedata?.name || name || 'Corporate Profile';
    const companyHeadline = pagedata?.tagline || pagedata?.name || name || 'Corporate Excellence';
    const companySubline = pagedata?.description || 'Delivering high-value strategic solutions and verified execution.';
    const companyImage = pagedata?.bannerUrl || pagedata?.logoUrl || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564';

    return [
      {
        id: 'company-db-slide-1',
        imageUrl: companyImage,
        headline: companyHeadline,
        subline: companySubline,
        badgeText: companyName,
        ctaText: 'Review Portfolio',
        ctaLink: '#corporate-profile',
        videoLink: (pagedata as any)?.videoUrl || null,
        type: 'image',
        order: 0,
      } as HeroSlide,
    ];
  }, [heroSlides, pagedata, name]);

  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
  const timeoutRef = useRef<NodeJS.Timeout>();

  // 2. Navigation Logic
  const resetTimer = useCallback(() => {
    clearTimeout(timeoutRef.current);
    if (isEditorMode && !isPreviewMode) return;
    if (slides.length > 1) {
      timeoutRef.current = setTimeout(() => {
        setDirection(1);
        setCurrent((prev) => (prev + 1) % slides.length);
      }, autoAdvanceDelay);
    }
  }, [slides.length, isEditorMode, isPreviewMode]);

  useEffect(() => {
    resetTimer();
    return () => clearTimeout(timeoutRef.current);
  }, [current, resetTimer]);

  const goTo = (idx: number, dir = 0) => {
    if (slides.length <= 1) return;
    clearTimeout(timeoutRef.current);
    setDirection(dir);
    setCurrent(idx);
  };

  const prevSlide = () => goTo((current - 1 + slides.length) % slides.length, -1);
  const nextSlide = () => goTo((current + 1) % slides.length, 1);

  // 3. Animation Variants
  const fadeUp = {
    initial: { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.16, 1, 0.3, 1] } },
    exit: { opacity: 0, y: -12, transition: { duration: 0.35 } }
  };

  if (slides.length === 0) return null;

  const currentSlide = slides[current];
  const systemAccent = themeSettings?.primaryColor || '#F59E0B';

  // Helper to adapt headline fluid scale based on dynamic character count
  const getFluidHeadlineClasses = (text?: string) => {
    const len = (text || '').replace(/\$/g, '').length;
    if (len > 65) {
      // Very long taglines: scale between 24px and 44px
      return 'text-[clamp(1.5rem,3vw+0.75rem,2.75rem)] leading-[1.18]';
    }
    if (len > 35) {
      // Medium-long taglines: scale between 28px and 56px
      return 'text-[clamp(1.75rem,3.8vw+0.75rem,3.5rem)] leading-[1.14]';
    }
    // Punchy short headlines: scale smoothly between 32px and 72px (avoids oversized 96px jumps)
    return 'text-[clamp(2rem,4.5vw+0.85rem,4.5rem)] leading-[1.08]';
  };

  return (
    <section
      id="home"
      className="relative min-h-[100svh] w-full flex items-center overflow-hidden bg-zinc-950"
    >
      {/* Editor Slide Navigation Toolbar */}
      {isEditorMode && !isPreviewMode && slides.length > 1 && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-zinc-900/90 text-white px-3 py-1.5 rounded-full text-xs font-mono shadow-xl border border-zinc-700">
          <span className="text-zinc-400">Edit Slide:</span>
          {slides.map((_, idx) => (
            <button
              key={idx}
              onClick={(e) => { e.stopPropagation(); goTo(idx); }}
              className={`px-2 py-0.5 rounded ${current === idx ? 'bg-amber-500 text-black font-bold' : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'}`}
            >
              #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* BACKGROUND IMAGE WITH BALANCED VIGNETTE */}
      <AnimatePresence initial={false} custom={direction}>
        <motion.div
          key={`bg-${current}`}
          initial={{ opacity: 0, scale: 1.03 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0 z-0"
        >
          {/* Stronger mobile readability scrim, feathering out on larger screens */}
          <div className="absolute inset-0 bg-zinc-950/50 sm:bg-transparent z-10" />
          <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/70 sm:via-zinc-950/35 via-45% to-transparent z-10" />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-zinc-950/30 z-10" />

          <EditableElement
            targetId={`company-portfolio.home.hero.slide${current}.imageUrl`}
            componentKey="HeroSlider"
            elementKey="imageUrl"
            label={`Hero Slide #${current + 1} Image`}
            type="image"
            defaultValue={currentSlide.imageUrl || pagedata?.bannerUrl || '/fallback-logistics.jpg'}
          >
            {(resolvedImg) => (
              <Image
                decoding="async"
                src={resolvedImg || pagedata?.bannerUrl || '/fallback-logistics.jpg'}
                alt={pagedata?.name || name || "Corporate Operations"}
                fill
                priority
                className="object-cover object-right lg:object-center opacity-90 brightness-95 contrast-[1.02] transition-all duration-700"
              />
            )}
          </EditableElement>
        </motion.div>
      </AnimatePresence>

      {/* STRATEGIC FINE GRID LINES */}
      <div className="absolute inset-0 z-10 pointer-events-none opacity-10">
        <div className="absolute inset-y-0 left-12 w-[1px] bg-zinc-800 hidden sm:block" />
        <div className="absolute inset-y-0 right-1/4 w-[1px] bg-zinc-800 hidden lg:block" />
      </div>

      {/* MAIN CONTENT CONTAINER */}
      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-12 relative z-20 w-full py-20 sm:py-24 lg:py-28">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={`content-${current}`}
            className="max-w-4xl space-y-4 sm:space-y-6 lg:space-y-7"
          >
            {/* SUBHEADER / INSTITUTIONAL BADGE */}
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-2.5 sm:gap-3 text-zinc-100"
            >
              <div
                className="p-1.5 sm:p-2 bg-zinc-900/90 border border-zinc-800 rounded-lg shadow-inner shrink-0"
                style={{ color: systemAccent }}
              >
                <GlobeAmericasIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </div>
              <EditableElement
                targetId={`company-portfolio.home.hero.slide${current}.badgeText`}
                componentKey="HeroSlider"
                elementKey="badgeText"
                label={`Hero Slide #${current + 1} Badge`}
                type="text"
                defaultValue={currentSlide.badgeText || pagedata?.name || "Corporate Profile"}
                inline
              >
                {(val) => (
                  <span
                    className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] sm:tracking-[0.25em] line-clamp-1"
                    style={{ color: systemAccent }}
                  >
                    {val}
                  </span>
                )}
              </EditableElement>
            </motion.div>

            {/* MAIN HEADING - Fluid & Length-Adaptive Scale */}
            <EditableElement
              targetId={`company-portfolio.home.hero.slide${current}.headline`}
              componentKey="HeroSlider"
              elementKey="headline"
              label={`Hero Slide #${current + 1} Headline`}
              type="textarea"
              defaultValue={currentSlide.headline || pagedata?.tagline || pagedata?.name || name || 'Corporate Excellence'}
              inline
            >
              {(val) => (
                <motion.h1
                  variants={fadeUp}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className={`${getFluidHeadlineClasses(val)} font-extrabold text-zinc-100 tracking-tight uppercase max-w-4xl break-words`}
                >
                  {val?.split('\n').map((line: string, i: number) => {
                    if (!line) return null;
                    if (line.includes('$')) {
                      const parts = line.split('$');
                      return (
                        <React.Fragment key={i}>
                          {parts[0]}
                          {parts[1] && (
                            <span className="text-zinc-400 font-light italic normal-case tracking-normal inline">
                              {parts[1]}
                            </span>
                          )}
                          {parts.slice(2).join('$')}
                          <br className="hidden sm:inline" />
                        </React.Fragment>
                      );
                    }
                    return (
                      <React.Fragment key={i}>
                        {line}
                        <br className="hidden sm:inline" />
                      </React.Fragment>
                    );
                  })}
                </motion.h1>
              )}
            </EditableElement>

            {/* CONTEXT DESCRIPTION */}
            <EditableElement
              targetId={`company-portfolio.home.hero.slide${current}.subline`}
              componentKey="HeroSlider"
              elementKey="subline"
              label={`Hero Slide #${current + 1} Subline`}
              type="textarea"
              defaultValue={currentSlide.subline || pagedata?.description || 'Delivering high-value strategic solutions and verified execution.'}
              inline
            >
              {(val) => (
                <motion.p
                  variants={fadeUp}
                  initial="initial"
                  animate="animate"
                  className="text-zinc-300 text-sm sm:text-base lg:text-lg max-w-xl leading-relaxed font-light border-l-2 border-zinc-700/80 pl-4 sm:pl-6 line-clamp-3 sm:line-clamp-4"
                >
                  {val}
                </motion.p>
              )}
            </EditableElement>

            {/* INSTITUTIONAL CTAs */}
            <motion.div
              variants={fadeUp}
              initial="initial"
              animate="animate"
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 pt-2 sm:pt-4"
            >
              <button
                onClick={() => document.getElementById("corporate-profile")?.scrollIntoView({ behavior: "smooth" })}
                className="relative group overflow-hidden h-12 sm:h-14 px-6 sm:px-8 bg-zinc-100 hover:bg-white text-zinc-950 font-bold text-xs tracking-wider uppercase rounded-xl transition-all duration-300 flex items-center justify-center gap-3 shadow-lg"
              >
                <EditableElement
                  targetId={`company-portfolio.home.hero.slide${current}.ctaText`}
                  componentKey="HeroSlider"
                  elementKey="ctaText"
                  label={`Hero Slide #${current + 1} CTA Text`}
                  type="text"
                  defaultValue={currentSlide.ctaText || "Review Portfolio"}
                  inline
                >
                  {(val) => <span>{val}</span>}
                </EditableElement>
                <ArrowRightIcon className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1 shrink-0" />
              </button>

              {currentSlide.videoLink && (
                <div className="flex items-center justify-center sm:justify-start gap-3.5 group cursor-pointer py-2 px-4 rounded-xl hover:bg-zinc-900/40 transition-colors duration-300">
                  <div
                    className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl border border-zinc-800 bg-zinc-900/70 flex items-center justify-center text-zinc-400 group-hover:border-zinc-700 relative transition-all shrink-0"
                    style={{ '--hover-color': systemAccent } as React.CSSProperties}
                  >
                    <PlayIcon className="h-4 w-4 fill-current ml-0.5 group-hover:text-amber-500 transition-colors" />
                  </div>
                  <div className="flex flex-col items-start">
                    <span className="text-zinc-200 font-bold text-xs uppercase tracking-wider">Operational</span>
                    <span className="text-zinc-500 font-medium text-[10px] uppercase tracking-wider">Briefing</span>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* PREMIUM CHRONO PACING CONTROLS */}
      {slides.length > 1 && (
        <div className="absolute bottom-6 sm:bottom-10 right-5 sm:right-6 lg:right-12 flex items-center gap-4 sm:gap-6 z-30">
          <div className="hidden xs:flex items-center gap-3 font-mono text-xs tracking-widest text-zinc-500">
            <span className="font-bold" style={{ color: systemAccent }}>[0{current + 1}]</span>
            <div className="w-6 sm:w-8 h-[1px] bg-zinc-800" />
            <span>0{slides.length}</span>
          </div>

          <div className="flex gap-1.5 bg-zinc-950/70 p-1.5 rounded-xl border border-zinc-900 backdrop-blur-md">
            <button
              onClick={prevSlide}
              className="h-9 w-9 sm:h-10 sm:w-10 border border-zinc-900 bg-zinc-900/30 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 flex items-center justify-center transition-all rounded-lg"
              aria-label="Previous Slide"
            >
              <ArrowLeftIcon className="h-4 w-4" />
            </button>
            <button
              onClick={nextSlide}
              className="h-9 w-9 sm:h-10 sm:w-10 bg-zinc-100 hover:bg-white text-zinc-950 flex items-center justify-center transition-all rounded-lg shadow-md"
              aria-label="Next Slide"
            >
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STRUCTURAL ASSET ANCHOR */}
      <div className="absolute left-6 bottom-12 hidden xl:flex flex-col gap-6 text-zinc-600 z-30">
        <span className="vertical-text tracking-[0.3em] text-[9px] font-bold uppercase mb-2">
          {pagedata?.name || name || "Corporate Portfolio"}
        </span>
        <div className="w-[1px] h-16 bg-zinc-800 mx-auto" />
      </div>

      <style jsx>{`
        .vertical-text {
          writing-mode: vertical-rl;
          transform: rotate(180deg);
        }
      `}</style>
    </section>
  );
}