'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRightIcon, ArrowLeftIcon, PlayIcon } from '@heroicons/react/24/outline';
import Image from 'next/image';
import Link from 'next/link';
import { HeroSlide, StoreForm } from '@/types/typings';
import { EditableElement, useEditableContent } from '@/components/site/EditableElement';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';

const autoAdvanceDelay = 7000;

export interface HeroSliderProps {
  heroSlides?: HeroSlide[] | null;
  themeSettings?: any;
  name?: string;
  pagedata?: StoreForm;
}

export default function HeroSlider({ heroSlides, themeSettings, name, pagedata }: HeroSliderProps) {
  const { isEditorMode, isPreviewMode } = useEditableContent();
  const resolveDestination = useThemeDestination();

  // 1. Data Handling & Authentic Fallbacks aligned with Editorial Design
  const slides = useMemo(() => {
    const isGenericTemplate = (s: any) =>
      s?.headline === 'Driving Sustainable Impact & Innovation' ||
      s?.headline === 'Corporate Hero Banner' ||
      s?.subline === 'Delivering world-class solutions across sectors.';

    const validSlides = (heroSlides || []).filter(
      (s) =>
        s &&
        (s.productImageUrl || s.imageUrl ||
          (s.headline && !isGenericTemplate(s)) ||
          (s.subline && !isGenericTemplate(s)))
    );

    const defaultHeadline =
      pagedata?.tagline ||
      "Connecting Global Capital\nTo $Africa's Greatest$\nOpportunities";
    const defaultSubline =
      pagedata?.description ||
      'An investment partnership firm structured to bridge financial gaps across East and Southern Africa. We invest alongside businesses and transactions — as partners in the outcome, never as lenders.';
    const defaultBadge =
      (pagedata as any)?.location ||
      (pagedata as any)?.address ||
      'RIVERSIDE DRIVE, NAIROBI';

    if (validSlides.length > 0) {
      return validSlides.map((s) => ({
        ...s,
        imageUrl: s.productImageUrl || s.imageUrl || pagedata?.bannerUrl || '',
        headline: s.headline || defaultHeadline,
        subline: s.subline || defaultSubline,
        badgeText: s.badgeText || defaultBadge,
        ctaText: s.ctaText || 'Explore Our Services',
        ctaLink: s.ctaLink || '#services',
      }));
    }

    const heroCfg = (pagedata as any)?.heroConfig;
    if (
      heroCfg &&
      !isGenericTemplate(heroCfg) &&
      (heroCfg.headline || heroCfg.title || heroCfg.imageUrl || heroCfg.subline || heroCfg.description)
    ) {
      return [
        {
          id: 'hero-config-1',
          imageUrl: heroCfg.productImageUrl || heroCfg.imageUrl || pagedata?.bannerUrl || '',
          headline: heroCfg.headline || heroCfg.title || defaultHeadline,
          subline: heroCfg.subline || heroCfg.description || defaultSubline,
          badgeText: heroCfg.badgeText || heroCfg.eyebrow || defaultBadge,
          ctaText: heroCfg.ctaText || heroCfg.primaryButtonText || 'Explore Our Services',
          ctaLink: heroCfg.ctaLink || heroCfg.primaryButtonUrl || '#services',
          videoLink: heroCfg.videoLink || null,
          type: 'image',
          order: 0,
        } as HeroSlide,
      ];
    }

    return [
      {
        id: 'company-db-slide-1',
        imageUrl: pagedata?.bannerUrl || '',
        headline: defaultHeadline,
        subline: defaultSubline,
        badgeText: defaultBadge,
        ctaText: 'Explore Our Services',
        ctaLink: '#services',
        videoLink: (pagedata as any)?.videoUrl || null,
        type: 'image',
        order: 0,
      } as HeroSlide,
    ];
  }, [heroSlides, pagedata]);

  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
  const timeoutRef = useRef<NodeJS.Timeout>();

  // 2. Auto-Advance Timer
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
  const staggerContainer = {
    initial: {},
    animate: {
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const fadeUp = {
    initial: { opacity: 0, y: 20 },
    animate: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.75, ease: [0.16, 1, 0.3, 1] },
    },
    exit: { opacity: 0, y: -12, transition: { duration: 0.3 } },
  };

  if (slides.length === 0) return null;

  const currentSlide = slides[current];
  const systemAccent = themeSettings?.primaryColor || '#EAB308';
  const secondaryHref = `/companyprofile/contact?store=${pagedata?.slug || 'aurum'}`;
  const mottoText = (pagedata as any)?.motto || 'BRIDGING TRUST, BUILDING FUTURES';

  // Fluid scale tailored for classic serif display typography
  const getFluidSerifClasses = (text?: string) => {
    const cleanLen = (text || '').replace(/\$/g, '').length;
    if (cleanLen > 75) {
      return 'text-[clamp(1.85rem,3.6vw+0.75rem,3.5rem)] leading-[1.15]';
    }
    if (cleanLen > 45) {
      return 'text-[clamp(2.25rem,4.4vw+0.85rem,4.35rem)] leading-[1.1]';
    }
    return 'text-[clamp(2.5rem,5vw+0.9rem,4.85rem)] leading-[1.06]';
  };

  // Helper to render headline lines with $Gold Italic$ highlights
  const renderFormattedHeadline = (rawText: string) => {
    return rawText.split('\n').map((line, i, arr) => {
      if (!line.trim()) return null;
      const segments = line.split('$');
      return (
        <React.Fragment key={i}>
          {segments.map((segment, idx) =>
            idx % 2 === 1 ? (
              <span
                key={idx}
                className="italic font-normal"
                style={{ color: systemAccent }}
              >
                {segment}
              </span>
            ) : (
              <React.Fragment key={idx}>{segment}</React.Fragment>
            )
          )}
          {i < arr.length - 1 && <br />}
        </React.Fragment>
      );
    });
  };

  return (
    <section
      id="home"
      className="relative min-h-[calc(100svh-116px)] w-full flex flex-col items-center justify-center overflow-hidden bg-[#060504] text-white"
    >
      {/* Editor Slide Selector */}
      {isEditorMode && !isPreviewMode && slides.length > 1 && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-zinc-900/95 text-white px-3.5 py-1.5 rounded-full text-xs font-mono shadow-2xl border border-zinc-800">
          <span className="text-zinc-400">Slide:</span>
          {slides.map((_, idx) => (
            <button
              key={idx}
              onClick={(e) => {
                e.stopPropagation();
                goTo(idx);
              }}
              style={current === idx ? { backgroundColor: systemAccent } : undefined}
              className={`px-2 py-0.5 rounded transition-colors ${
                current === idx
                  ? 'text-black font-bold'
                  : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
              }`}
            >
              #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* AMBIENT BACKGROUND LAYER (Radial Warm Glow + Subtle Grid + Optional Photo Blend) */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        {/* Warm Radial Center Glow matching reference */}
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90vw] max-w-[1000px] h-[600px] rounded-full opacity-[0.14] blur-[130px]"
          style={{
            background: `radial-gradient(circle, ${systemAccent} 0%, transparent 70%)`,
          }}
        />

        {/* Subtle Architectural Grid Lines */}
        <div
          className="absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage: `linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)`,
            backgroundSize: '96px 96px',
          }}
        />

        {/* Optional CMS Background Image with Deep Dark Vignette */}
        <AnimatePresence initial={false} custom={direction}>
          {currentSlide.imageUrl && (
            <motion.div
              key={`bg-${current}`}
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 0.22, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0"
            >
              <EditableElement
                targetId={`company-portfolio.home.hero.slide${current}.imageUrl`}
                componentKey="HeroSlider"
                elementKey="imageUrl"
                label={`Hero Slide #${current + 1} Background`}
                type="image"
                defaultValue={currentSlide.imageUrl}
              >
                {(resolvedImg) =>
                  resolvedImg ? (
                    <Image
                      decoding="async"
                      src={resolvedImg}
                      alt={pagedata?.name || name || 'Hero Background'}
                      fill
                      priority
                      className="object-cover object-center mix-blend-luminosity"
                    />
                  ) : null
                }
              </EditableElement>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Edge Vignette for Crisp Center Readability */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_15%,#060504_85%)]" />
      </div>

      {/* CENTERED EDITORIAL CONTENT CONTAINER */}
      <div className="relative z-20 w-full max-w-5xl mx-auto px-5 sm:px-8 py-16 sm:py-24 flex flex-col items-center text-center">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={`content-${current}`}
            variants={staggerContainer}
            initial="initial"
            animate="animate"
            exit="exit"
            className="flex flex-col items-center w-full"
          >
            {/* 1. LOCATION / INSTITUTIONAL PILL BADGE */}
            <motion.div variants={fadeUp} className="mb-7 sm:mb-9">
              <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#12100C]/90 border border-amber-500/20 shadow-[0_0_25px_rgba(234,179,8,0.06)]">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: systemAccent }}
                />
                <EditableElement
                  targetId={`company-portfolio.home.hero.slide${current}.badgeText`}
                  componentKey="HeroSlider"
                  elementKey="badgeText"
                  label={`Hero Slide #${current + 1} Location Badge`}
                  type="text"
                  defaultValue={currentSlide.badgeText || 'RIVERSIDE DRIVE, NAIROBI'}
                  inline
                >
                  {(val) => (
                    <span
                      className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.22em]"
                      style={{ color: systemAccent }}
                    >
                      {val}
                    </span>
                  )}
                </EditableElement>
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: systemAccent }}
                />
              </div>
            </motion.div>

            {/* 2. EDITORIAL SERIF DISPLAY HEADLINE */}
            <EditableElement
              targetId={`company-portfolio.home.hero.slide${current}.headline`}
              componentKey="HeroSlider"
              elementKey="headline"
              label={`Hero Slide #${current + 1} Headline (wrap words in $...$ for gold italic)`}
              type="textarea"
              defaultValue={currentSlide.headline || "Connecting Global Capital\nTo $Africa's Greatest$\nOpportunities"}
              inline
            >
              {(val) => (
                <motion.h1
                  variants={fadeUp}
                  className={`${getFluidSerifClasses(
                    val
                  )} font-serif font-normal text-[#F5F5F0] tracking-[-0.02em] max-w-4xl mx-auto`}
                >
                  {renderFormattedHeadline(
                    val || "Connecting Global Capital\nTo $Africa's Greatest$\nOpportunities"
                  )}
                </motion.h1>
              )}
            </EditableElement>

            {/* 3. FLANKED HORIZONTAL RULE MOTTO */}
            <motion.div
              variants={fadeUp}
              className="flex items-center justify-center gap-3 sm:gap-4 my-6 sm:my-8"
            >
              <span className="w-4 sm:w-6 h-[1px] bg-zinc-700" />
              <span className="font-mono text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.26em] text-zinc-400">
                {mottoText}
              </span>
              <span className="w-4 sm:w-6 h-[1px] bg-zinc-700" />
            </motion.div>

            {/* 4. REFINED VALUE PROPOSITION SUBLINE */}
            <EditableElement
              targetId={`company-portfolio.home.hero.slide${current}.subline`}
              componentKey="HeroSlider"
              elementKey="subline"
              label={`Hero Slide #${current + 1} Subline`}
              type="textarea"
              defaultValue={currentSlide.subline || ''}
              inline
            >
              {(val) => (
                <motion.p
                  variants={fadeUp}
                  className="text-zinc-400 text-sm sm:text-[15px] lg:text-base max-w-[600px] mx-auto leading-[1.75] font-normal px-2"
                >
                  {val}
                </motion.p>
              )}
            </EditableElement>

            {/* 5. DUAL ACTION BUTTONS */}
            <motion.div
              variants={fadeUp}
              className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3.5 sm:gap-4 w-full sm:w-auto mt-8 sm:mt-10"
            >
              {/* Primary Solid Amber-Gold Button */}
              <button
                onClick={() => {
                  const slideDest = (currentSlide as any).destination || (currentSlide as any).stats?.__destination;
                  const target = slideDest
                    ? resolveDestination(slideDest, currentSlide.ctaLink)
                    : (currentSlide.ctaLink && !currentSlide.ctaLink.startsWith('#')
                        ? resolveDestination(null, currentSlide.ctaLink)
                        : currentSlide.ctaLink || '#services');
                  if (target.startsWith('#')) {
                    const el = document.querySelector(target);
                    if (el) {
                      el.scrollIntoView({ behavior: 'smooth' });
                      return;
                    }
                  }
                  window.location.href = target;
                }}
                style={{ backgroundColor: systemAccent }}
                className="group h-12 sm:h-[50px] px-7 sm:px-8 rounded-[4px] text-[#0A0A0A] font-mono font-bold text-[11px] sm:text-xs uppercase tracking-[0.16em] hover:brightness-110 active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-2.5 shadow-[0_8px_25px_rgba(234,179,8,0.18)]"
              >
                <EditableElement
                  targetId={`company-portfolio.home.hero.slide${current}.ctaText`}
                  componentKey="HeroSlider"
                  elementKey="ctaText"
                  label={`Hero Slide #${current + 1} Primary CTA`}
                  type="text"
                  defaultValue={currentSlide.ctaText || 'Explore Our Services'}
                  inline
                >
                  {(val) => <span>{val}</span>}
                </EditableElement>
                <ArrowRightIcon className="w-3.5 h-3.5 stroke-[2.5] transition-transform duration-200 group-hover:translate-x-1 shrink-0" />
              </button>

              {/* Secondary Dark Outline Button */}
              <Link
                href={secondaryHref}
                className="h-12 sm:h-[50px] px-7 sm:px-8 rounded-[4px] bg-[#0B0A08]/90 hover:bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-zinc-200 hover:text-white font-mono font-semibold text-[11px] sm:text-xs uppercase tracking-[0.16em] transition-all duration-200 flex items-center justify-center gap-2"
              >
                <span>Partner With Us</span>
              </Link>

              {/* Optional Video Briefing Trigger */}
              {currentSlide.videoLink && (
                <a
                  href={currentSlide.videoLink}
                  target="_blank"
                  rel="noreferrer"
                  className="h-12 sm:h-[50px] px-5 rounded-[4px] border border-zinc-800/80 hover:border-zinc-700 bg-zinc-950/60 text-zinc-300 hover:text-white font-mono text-[11px] uppercase tracking-widest flex items-center justify-center gap-2 transition-colors"
                >
                  <PlayIcon className="w-3.5 h-3.5" style={{ color: systemAccent }} />
                  <span>Briefing</span>
                </a>
              )}
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* BOTTOM SCROLL INDICATOR */}
      <button
        onClick={() => window.scrollBy({ top: window.innerHeight * 0.85, behavior: 'smooth' })}
        aria-label="Scroll Down"
        className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 group cursor-pointer"
      >
        <span className="font-mono text-[9px] uppercase tracking-[0.3em] text-zinc-600 group-hover:text-zinc-400 transition-colors">
          Scroll
        </span>
        <span className="w-[1px] h-5 bg-gradient-to-b from-zinc-700 to-transparent group-hover:from-amber-400 transition-colors" />
      </button>

      {/* MULTI-SLIDE NAVIGATION CONTROLS (Visible only when > 1 slide exists) */}
      {slides.length > 1 && (
        <div className="absolute bottom-6 right-5 sm:right-10 flex items-center gap-3 z-30">
          <span className="hidden sm:inline-block font-mono text-[11px] tracking-widest text-zinc-500">
            <strong style={{ color: systemAccent }}>0{current + 1}</strong> / 0{slides.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={prevSlide}
              aria-label="Previous Slide"
              className="h-9 w-9 rounded-[4px] border border-zinc-800 bg-zinc-950/80 text-zinc-400 hover:text-white hover:border-zinc-600 flex items-center justify-center transition-colors"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={nextSlide}
              aria-label="Next Slide"
              className="h-9 w-9 rounded-[4px] border border-zinc-800 bg-zinc-950/80 text-zinc-400 hover:text-white hover:border-zinc-600 flex items-center justify-center transition-colors"
            >
              <ArrowRightIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}