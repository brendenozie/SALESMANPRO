'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRightIcon, ArrowLeftIcon, GlobeAmericasIcon, PlayIcon } from "@heroicons/react/24/outline";
import Image from 'next/image';
import { HeroSlide, StoreForm } from '@/types/typings';
import { EditableElement, useEditableContent } from '@/components/site/EditableElement';

const loader = ({ src, width, quality }: { src: string; width: number; quality?: number }) =>
  `${src}?w=${width}&q=${quality || 75}`;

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

    // A. Check if explicit valid heroSlides exist in DB (excluding generic placeholder template text)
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

  // B. Check if heroConfig was provided via website builder published config (excluding generic placeholder)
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

    // C. Synthesize from authentic company database fields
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
    initial: { opacity: 0, y: 30 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] } },
    exit: { opacity: 0, y: -15, transition: { duration: 0.4 } }
  };

  if (slides.length === 0) return null;

  const currentSlide = slides[current];
  const systemAccent = themeSettings?.primaryColor || '#F59E0B';

  return (
    <section id="home" className="relative min-h-[90vh] md:min-h-screen w-full flex items-center overflow-hidden bg-white dark:bg-zinc-950 transition-colors duration-300">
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


      {/* BACKGROUND IMAGE WITH ADAPTIVE VIGNETTE */}
      <AnimatePresence initial={false} custom={direction}>
        <motion.div
          key={`bg-${current}`}
          initial={{ opacity: 0, scale: 1.03 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0 z-0"
        >
          {/* Targeted Left Vignette: Light & Dark Mode gradient protection */}
          <div className="absolute inset-0 bg-gradient-to-r from-white via-white/80 via-30% to-transparent dark:from-zinc-950 dark:via-zinc-950/20 z-10 transition-colors duration-300" />
          <div className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-transparent dark:from-zinc-950 dark:via-transparent z-10 transition-colors duration-300" />

          <EditableElement
            targetId={`company-portfolio-light.home.hero.slide${current}.imageUrl`}
            componentKey="HeroSlider"
            elementKey="imageUrl"
            label={`Hero Slide #${current + 1} Image`}
            type="image"
            defaultValue={currentSlide.imageUrl || pagedata?.bannerUrl || '/fallback-logistics.jpg'}
          >
            {(resolvedImg) => (
              <Image decoding="async"
                src={resolvedImg || pagedata?.bannerUrl || '/fallback-logistics.jpg'}
                alt={pagedata?.name || name || "Corporate Operations"}
                fill
                priority
                className="object-cover object-right lg:object-center opacity-85 dark:opacity-90 brightness-105 dark:brightness-95 contrast-[1.02] transition-all duration-700"
              />
            )}
          </EditableElement>
        </motion.div>
      </AnimatePresence>

      {/* STRATEGIC FINE GRID LINES */}
      <div className="absolute inset-0 z-10 pointer-events-none opacity-10 dark:opacity-10">
        <div className="absolute inset-y-0 left-12 w-[1px] bg-zinc-300 dark:bg-zinc-800" />
        <div className="absolute inset-y-0 right-1/4 w-[1px] bg-zinc-300 dark:bg-zinc-800 hidden lg:block" />
      </div>

      <div className="max-w-7xl mx-auto px-6 lg:px-8 relative z-20 w-full py-20">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={`content-${current}`}
            className="max-w-5xl space-y-6 md:space-y-8"
          >
            {/* SUBHEADER / INSTITUTIONAL BADGE */}
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-3 text-zinc-900 dark:text-zinc-100"
            >
              <div className="p-2 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-sm dark:shadow-inner" style={{ color: systemAccent }}>
                <GlobeAmericasIcon className="h-4 w-4" />
              </div>
              <EditableElement
                targetId={`company-portfolio-light.home.hero.slide${current}.badgeText`}
                componentKey="HeroSlider"
                elementKey="badgeText"
                label={`Hero Slide #${current + 1} Badge`}
                type="text"
                defaultValue={currentSlide.badgeText || pagedata?.name || "Corporate Profile"}
                inline
              >
                {(val) => (
                  <span className="text-xs font-bold uppercase tracking-[0.25em]" style={{ color: systemAccent }}>
                    {val}
                  </span>
                )}
              </EditableElement>
            </motion.div>

            {/* MAIN HEADING - Safeguarded Responsive Scale */}
            <EditableElement
              targetId={`company-portfolio-light.home.hero.slide${current}.headline`}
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
                  className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl xl:text-8xl font-extrabold text-zinc-900 dark:text-zinc-100 leading-[1.1] tracking-tight uppercase max-w-4xl transition-colors"
                >
                  {val?.split('\n').map((line: string, i: number) => {
                    if (!line) return null;
                    if (line.includes('$')) {
                      const parts = line.split('$');
                      return (
                        <React.Fragment key={i}>
                          {parts[0]}
                          {parts[1] && (
                            <span className="text-zinc-500 font-light italic normal-case tracking-normal inline">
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
              targetId={`company-portfolio-light.home.hero.slide${current}.subline`}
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
                  className="text-zinc-700 dark:text-zinc-300 text-base md:text-lg max-w-xl leading-relaxed font-light border-l border-zinc-300 dark:border-zinc-800 pl-6 text-justify transition-colors"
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
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-4"
            >
              <button
                onClick={() => document.getElementById("corporate-profile")?.scrollIntoView({ behavior: "smooth" })}
                className="relative group overflow-hidden h-14 px-8 bg-zinc-900 dark:bg-zinc-100 hover:bg-black dark:hover:bg-white text-zinc-100 dark:text-zinc-950 font-bold text-xs tracking-wider uppercase rounded-xl transition-all duration-300 flex items-center justify-center gap-3 shadow-md dark:shadow-lg"
              >
                <EditableElement
                  targetId={`company-portfolio-light.home.hero.slide${current}.ctaText`}
                  componentKey="HeroSlider"
                  elementKey="ctaText"
                  label={`Hero Slide #${current + 1} CTA Text`}
                  type="text"
                  defaultValue={currentSlide.ctaText || "Review Portfolio"}
                  inline
                >
                  {(val) => <span>{val}</span>}
                </EditableElement>
                <ArrowRightIcon className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </button>

              {currentSlide.videoLink && (
                <div className="flex items-center justify-center sm:justify-start gap-4 group cursor-pointer py-2 px-4 rounded-xl hover:bg-zinc-200/50 dark:hover:bg-zinc-900/30 transition-colors duration-300">
                  <div className="h-11 w-11 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/50 flex items-center justify-center text-zinc-600 dark:text-zinc-400 group-hover:border-zinc-400 dark:group-hover:border-zinc-700 relative transition-all">
                    <PlayIcon className="h-4 w-4 fill-current ml-0.5 group-hover:text-amber-500 transition-colors" />
                  </div>
                  <div className="flex flex-col items-start">
                    <span className="text-zinc-900 dark:text-zinc-200 font-bold text-xs uppercase tracking-wider">Operational</span>
                    <span className="text-zinc-500 font-medium text-[10px] uppercase tracking-wider">Briefing</span>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* CHRONO PACING CONTROLS */}
      {slides.length > 1 && (
        <div className="absolute bottom-10 right-6 lg:right-12 flex items-center gap-6 z-30">
          <div className="flex items-center gap-3 font-mono text-xs tracking-widest text-zinc-500">
            <span className="font-bold" style={{ color: systemAccent }}>[0{current + 1}]</span>
            <div className="w-8 h-[1px] bg-zinc-300 dark:bg-zinc-800" />
            <span>0{slides.length}</span>
          </div>

          <div className="flex gap-1.5 bg-white/70 dark:bg-zinc-950/60 p-1.5 rounded-xl border border-zinc-200 dark:border-zinc-900 backdrop-blur-md shadow-sm dark:shadow-none">
            <button
              onClick={prevSlide}
              className="h-10 w-10 border border-zinc-200 dark:border-zinc-900 bg-zinc-100 dark:bg-zinc-900/30 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-900 flex items-center justify-center transition-all rounded-lg"
              aria-label="Previous Slide"
            >
              <ArrowLeftIcon className="h-4 w-4" />
            </button>
            <button
              onClick={nextSlide}
              className="h-10 w-10 bg-zinc-900 dark:bg-zinc-100 hover:bg-black dark:hover:bg-white text-zinc-100 dark:text-zinc-950 flex items-center justify-center transition-all rounded-lg shadow-md"
              aria-label="Next Slide"
            >
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STRUCTURAL ASSET ANCHOR */}
      <div className="absolute left-6 bottom-12 hidden lg:flex flex-col gap-6 text-zinc-400 dark:text-zinc-600 z-30">
        <span className="vertical-text tracking-[0.3em] text-[9px] font-bold uppercase mb-2">{pagedata?.name || name || "Corporate Portfolio"}</span>
        <div className="w-[1px] h-16 bg-zinc-300 dark:bg-zinc-800 mx-auto" />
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
