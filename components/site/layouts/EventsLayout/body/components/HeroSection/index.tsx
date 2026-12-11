'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  MapPinIcon,
  SparklesIcon,
  TicketIcon,
} from '@heroicons/react/24/solid';
import { StoreForm } from '@/types/typings';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { useEditor } from '@/contexts/EditorContext';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';

// --- Fallback Data ---
const fallbackEvent = {
  id: 'sample-id',
  title: 'Neon Nights Music & Arts Festival',
  description:
    'Experience an unforgettable night of live performances, immersive light installations, and vibrant community energy.',
  startDateTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days from now
  location: 'Main Arena, Downtown',
  price: 'From $45',
  bannerUrl: '/default-event-banner.jpg',
};

// --- Motion Variants ---
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.12, delayChildren: 0.05 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
  },
};

interface HeroComponentProps {
  storeFormData: StoreForm;
}

export default function HeroComponent({ storeFormData }: HeroComponentProps) {
  const router = useRouter();
  const { isEditorMode, isPreviewMode } = useEditor();
  const resolveDestination = useThemeDestination();
  const isInlineEditing = isEditorMode && !isPreviewMode;

  const store = storeFormData;
  const slides = store.heroSlides && store.heroSlides.length > 0 ? store.heroSlides : null;

  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [timeLeft, setTimeLeft] = useState<{ days: number; hours: number; mins: number; secs: number } | null>(null);

  const activeSlide = slides ? slides[currentSlideIndex] : null;
  const hasEvents = store.events && Array.isArray(store.events) && store.events.length > 0;
  const rawEvent = (hasEvents ? store.events[currentSlideIndex % store.events.length] : fallbackEvent) as any;

  // Resolved Content
  const eventTitle =
    activeSlide?.headline || (rawEvent.title ? rawEvent.title : 'Upcoming Event');
  const bannerSrc =
    activeSlide?.productImageUrl || activeSlide?.imageUrl || rawEvent.bannerUrl || store.bannerUrl || fallbackEvent.bannerUrl;
  const subline =
    activeSlide?.subline ||
    rawEvent.description ||
    store.description ||
    'Your ultimate destination for discovering and booking tickets for the most exciting upcoming events.';
  const buttonText = activeSlide?.ctaText || 'Get Tickets';
  const targetUrl = resolveDestination(
    (activeSlide as any)?.destination || (activeSlide?.stats as any)?.__destination,
    activeSlide?.ctaLink || (rawEvent.id && rawEvent.id !== 'sample-id' ? `/events/products/${rawEvent.id}` : '/events/products')
  );

  // Formatted Event Date & Location
  const eventDateFormatted = useMemo(() => {
    if (!rawEvent?.startDateTime) return 'Date TBA';
    const date = new Date(rawEvent.startDateTime);
    if (isNaN(date.getTime())) return 'Upcoming Date';
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  }, [rawEvent?.startDateTime]);

  const eventLocation = rawEvent?.location || rawEvent?.venue || 'Venue Announced Soon';

  // --- Auto-play Carousel (Disabled during inline editing or hover) ---
  useEffect(() => {
    if (!slides || slides.length <= 1 || isInlineEditing || isPaused) return;
    const interval = setInterval(() => {
      setCurrentSlideIndex((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [slides, isInlineEditing, isPaused]);

  // --- Live Countdown Timer ---
  useEffect(() => {
    if (!rawEvent?.startDateTime) {
      setTimeLeft(null);
      return;
    }

    const updateTimer = () => {
      const target = new Date(rawEvent.startDateTime).getTime();
      const now = Date.now();
      const diff = target - now;

      if (isNaN(target) || diff <= 0) {
        setTimeLeft(null);
        return;
      }

      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        mins: Math.floor((diff / 1000 / 60) % 60),
        secs: Math.floor((diff / 1000) % 60),
      });
    };

    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [rawEvent?.startDateTime]);

  const handlePrimaryAction = (e: React.MouseEvent) => {
    if (isInlineEditing) {
      e.preventDefault();
      return;
    }
    router.push(targetUrl);
  };

  const nextSlide = () => {
    if (!slides) return;
    setCurrentSlideIndex((prev) => (prev + 1) % slides.length);
  };

  const prevSlide = () => {
    if (!slides) return;
    setCurrentSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  return (
    <section
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative w-full min-h-[calc(100svh-80px)] overflow-hidden bg-gray-950 text-white flex items-center py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-8"
    >
      {/* Dynamic Ambient Background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {/* Subtle blurred poster reflection */}
        <Image
          src={bannerSrc}
          alt=""
          fill
          aria-hidden="true"
          className="object-cover opacity-15 blur-3xl scale-110 transition-all duration-1000"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-gray-950/70 via-gray-950/85 to-gray-950" />

        {/* Animated Aurora Orbs */}
        <motion.div
          animate={{ x: [0, 30, 0], y: [0, -20, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-24 -left-24 w-72 h-72 sm:w-96 sm:h-96 bg-purple-600/25 rounded-full blur-3xl"
        />
        <motion.div
          animate={{ x: [0, -30, 0], y: [0, 25, 0] }}
          transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-1/3 right-0 w-72 h-72 sm:w-[28rem] sm:h-[28rem] bg-pink-600/20 rounded-full blur-3xl"
        />
      </div>

      {/* Editor Slide Switcher Toolbar */}
      {slides && slides.length > 1 && isInlineEditing && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-black/80 backdrop-blur-md px-4 py-1.5 rounded-full border border-white/15 text-xs shadow-xl">
          <span className="text-gray-400 font-medium">Editing Slide:</span>
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrentSlideIndex(idx)}
              className={`px-2.5 py-0.5 rounded-full font-bold transition-all ${
                currentSlideIndex === idx
                  ? 'bg-purple-600 text-white shadow'
                  : 'bg-white/10 text-gray-300 hover:bg-white/20'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* Main Content Container */}
      <div className="relative z-10 w-full max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          
          {/* ==== POSTER / EVENT VISUAL (Top on mobile, Right on desktop) ==== */}
          <div className="order-1 lg:order-2 lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-[280px] sm:max-w-[340px] lg:max-w-[390px]">
              {/* Glow Backdrop */}
              <div className="absolute -inset-1.5 bg-gradient-to-tr from-purple-600 via-pink-500 to-indigo-500 rounded-[2rem] opacity-40 blur-lg" />

              <EditableElement
                targetId="events.home.hero.image"
                field="imageUrl"
                label="Hero Banner Image"
                type="image"
                defaultValue={bannerSrc}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={bannerSrc}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 1.02 }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    className="relative aspect-[4/5] w-full rounded-3xl overflow-hidden border border-white/15 bg-gray-900 shadow-2xl group"
                  >
                    <Image
                      decoding="async"
                      priority
                      src={bannerSrc}
                      fill
                      sizes="(max-width: 640px) 280px, (max-width: 1024px) 340px, 390px"
                      className="object-cover transition-transform duration-700 group-hover:scale-105"
                      alt={eventTitle}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-gray-950 via-gray-950/20 to-transparent" />

                    {/* Top Price / Status Pill */}
                    {rawEvent?.price && (
                      <div className="absolute top-4 right-4 bg-black/60 backdrop-blur-md border border-white/15 px-3 py-1 rounded-full text-xs font-semibold text-white">
                        {rawEvent.price}
                      </div>
                    )}

                    {/* Floating Glass Event Quick-Info Card */}
                    <div className="absolute bottom-3 left-3 right-3 bg-gray-950/75 backdrop-blur-md border border-white/15 rounded-2xl p-3.5 text-left">
                      <div className="flex items-center gap-2 text-xs text-purple-300 font-medium mb-1">
                        <CalendarDaysIcon className="h-4 w-4 text-purple-400 shrink-0" />
                        <span className="truncate">{eventDateFormatted}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-gray-300">
                        <MapPinIcon className="h-4 w-4 text-pink-400 shrink-0" />
                        <span className="truncate">{eventLocation}</span>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </EditableElement>
            </div>
          </div>

          {/* ==== TEXT & CONVERSION COLUMN ==== */}
          <motion.div
            key={currentSlideIndex}
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="order-2 lg:order-1 lg:col-span-7 text-center lg:text-left flex flex-col items-center lg:items-start"
          >
            {/* Eyebrow Pill */}
            <motion.div
              variants={itemVariants}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs sm:text-sm font-medium text-purple-300 mb-4 sm:mb-6"
            >
              <SparklesIcon className="h-4 w-4 text-pink-400" />
              <span>{hasEvents ? 'Featured Upcoming Event' : 'Live Experiences & Tickets'}</span>
            </motion.div>

            {/* Headline */}
            <EditableElement
              targetId="events.home.hero.headline"
              field="headline"
              label="Hero Headline"
              type="text"
              defaultValue={eventTitle}
            >
              <motion.h1
                variants={itemVariants}
                className="text-3xl sm:text-5xl lg:text-6xl xl:text-7xl font-black tracking-tight leading-[1.08] mb-4 sm:mb-6 bg-gradient-to-br from-white via-white to-gray-300 bg-clip-text text-transparent"
              >
                {eventTitle}
              </motion.h1>
            </EditableElement>

            {/* Subline */}
            <EditableElement
              targetId="events.home.hero.subline"
              field="subline"
              label="Hero Subline"
              type="textarea"
              defaultValue={subline}
            >
              <motion.p
                variants={itemVariants}
                className="text-base sm:text-lg lg:text-xl text-gray-300 leading-relaxed mb-6 sm:mb-8 max-w-2xl"
              >
                {subline}
              </motion.p>
            </EditableElement>

            {/* Live Countdown Strip (Visible if event is in the future) */}
            {timeLeft && (
              <motion.div
                variants={itemVariants}
                className="mb-7 sm:mb-8 inline-flex items-center gap-2 sm:gap-3 bg-white/[0.04] border border-white/10 rounded-2xl px-4 py-2.5 backdrop-blur-sm"
              >
                <ClockIcon className="h-4 w-4 text-pink-400 hidden sm:block" />
                <span className="text-xs uppercase tracking-wider text-gray-400 font-semibold mr-1">
                  Starts in
                </span>
                {[
                  { label: 'D', value: timeLeft.days },
                  { label: 'H', value: timeLeft.hours },
                  { label: 'M', value: timeLeft.mins },
                  { label: 'S', value: timeLeft.secs },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="flex items-baseline gap-0.5 bg-gray-900/90 border border-white/10 px-2.5 py-1 rounded-lg"
                  >
                    <span className="text-sm sm:text-base font-bold tabular-nums text-white">
                      {String(unit.value).padStart(2, '0')}
                    </span>
                    <span className="text-[10px] font-semibold text-purple-400">{unit.label}</span>
                  </div>
                ))}
              </motion.div>
            )}

            {/* Primary & Secondary CTAs */}
            <motion.div
              variants={itemVariants}
              className="w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 sm:gap-4"
            >
              <EditableElement
                targetId="events.home.hero.buttonText"
                field="buttonText"
                label="CTA Button Text"
                type="text"
                defaultValue={buttonText}
              >
                <motion.button
                  type="button"
                  onClick={handlePrimaryAction}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-bold py-3.5 px-8 rounded-full shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
                >
                  <TicketIcon className="h-5 w-5" />
                  <span>{buttonText}</span>
                </motion.button>
              </EditableElement>

              <Link
                href={isInlineEditing ? '#' : '/events/products'}
                onClick={(e) => isInlineEditing && e.preventDefault()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/15 text-white font-semibold py-3.5 px-7 rounded-full transition-colors"
              >
                <span>Explore All Events</span>
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </motion.div>

            {/* Visitor Carousel Controls (when multiple slides exist) */}
            {slides && slides.length > 1 && (
              <motion.div
                variants={itemVariants}
                className="mt-8 flex items-center gap-4"
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={prevSlide}
                    aria-label="Previous slide"
                    className="p-2 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-gray-300 transition"
                  >
                    <ChevronLeftIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={nextSlide}
                    aria-label="Next slide"
                    className="p-2 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-gray-300 transition"
                  >
                    <ChevronRightIcon className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {slides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Go to slide ${idx + 1}`}
                      onClick={() => setCurrentSlideIndex(idx)}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        currentSlideIndex === idx
                          ? 'w-8 bg-gradient-to-r from-purple-400 to-pink-400'
                          : 'w-2 bg-white/25 hover:bg-white/50'
                      }`}
                    />
                  ))}
                </div>
              </motion.div>
            )}
          </motion.div>
        </div>
      </div>
    </section>
  );
}