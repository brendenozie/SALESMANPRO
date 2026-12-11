"use client";

import React, { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import {
  SparklesIcon,
  TruckIcon,
  ShieldCheckIcon,
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CalendarDaysIcon,
  ClockIcon,
  CheckCircleIcon,
  PauseIcon,
  PlayIcon,
} from "@heroicons/react/24/outline";
import { StarIcon } from "@heroicons/react/24/solid";
import { useStoreContext } from "@/contexts/StoreContext";
import { useEditor } from "@/contexts/EditorContext";
import { EditableElement } from "@/components/site/EditableElement";
import { MarketListingForm, HeroSlide } from "@/types/typings";
import { useRouter } from "next/navigation";

interface HeroProps {
  name?: string | null;
  description?: string | null;
  bannerUrl?: string | null;
  heroSlides?: HeroSlide[] | null;
  marketplaceListings?: MarketListingForm[] | null;
}

const defaultHeroData = {
  name: "Garment Care, Elevated to an Art.",
  description:
    "Eco-friendly dry cleaning, precision pressing, and contactless doorstep pickup & delivery—tailored around your schedule.",
  bannerUrl:
    "https://images.unsplash.com/photo-1581578731548-c64695cc6952?q=80&w=2940&auto=format&fit=crop",
  marketplaceListings: [] as MarketListingForm[],
  badgeText: "24-Hour Express Turnaround",
  ctaText: "Schedule Pickup",
  ctaLink: "/bookings",
};

const TIME_SLOTS = [
  { label: "Morning", range: "08:00 AM - 11:00 AM" },
  { label: "Midday", range: "11:00 AM - 02:00 PM" },
  { label: "Afternoon", range: "02:00 PM - 05:00 PM" },
  { label: "Evening", range: "05:00 PM - 08:00 PM" },
];

export default function Hero({
  name,
  description,
  bannerUrl,
  heroSlides,
  marketplaceListings,
}: HeroProps) {
  const { storeFormData } = useStoreContext();
  const { isEditorMode } = useEditor();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#00A880";
  const router = useRouter();

  // --- Slideshow State ---
  const [currentSlide, setCurrentSlide] = useState(0);
  const [direction, setDirection] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const slides = useMemo(() => {
    if (heroSlides && heroSlides.length > 0) {
      return heroSlides.map((slide) => ({
        name: slide.headline || name || defaultHeroData.name,
        description:
          slide.subline || description || defaultHeroData.description,
        bannerUrl:
          slide.productImageUrl ||
          slide.imageUrl ||
          bannerUrl ||
          defaultHeroData.bannerUrl,
        badgeText: slide.badgeText || defaultHeroData.badgeText,
        ctaText: slide.ctaText || defaultHeroData.ctaText,
        ctaLink: slide.ctaLink || defaultHeroData.ctaLink,
      }));
    }
    return [
      {
        name: name || defaultHeroData.name,
        description: description || defaultHeroData.description,
        bannerUrl: bannerUrl || defaultHeroData.bannerUrl,
        badgeText: defaultHeroData.badgeText,
        ctaText: defaultHeroData.ctaText,
        ctaLink: defaultHeroData.ctaLink,
      },
    ];
  }, [name, description, bannerUrl, heroSlides]);

  useEffect(() => {
    if (slides.length <= 1 || isEditorMode || isPaused) return;
    const interval = setInterval(() => {
      setDirection(1);
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, 7000);
    return () => clearInterval(interval);
  }, [slides.length, isEditorMode, isPaused]);

  const handleNextSlide = () => {
    setDirection(1);
    setCurrentSlide((prev) => (prev + 1) % slides.length);
  };

  const handlePrevSlide = () => {
    setDirection(-1);
    setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const activeSlide = slides[currentSlide];
  const verifiedListings = marketplaceListings?.length
    ? marketplaceListings
    : defaultHeroData.marketplaceListings;

  // --- Booking Form State ---
  const [selectedServiceId, setSelectedServiceId] = useState<string>("");
  const [date, setDate] = useState<Date | null>(new Date());
  const [timeSlot, setTimeSlot] = useState<string>(TIME_SLOTS[0].range);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (verifiedListings.length > 0 && !selectedServiceId) {
      setSelectedServiceId(String(verifiedListings[0].id));
    }
  }, [verifiedListings, selectedServiceId]);

  const selectedService = useMemo(
    () =>
      verifiedListings.find((item) => String(item.id) === selectedServiceId),
    [verifiedListings, selectedServiceId]
  );

  const activePrice = useMemo(() => {
    if (!selectedService) return null;
    const price =
      selectedService.finalPrice !== undefined
        ? selectedService.finalPrice
        : selectedService.sellingPrice;
    return price !== undefined ? Number(price).toFixed(2) : null;
  }, [selectedService]);

  const isSameDay = (d1: Date | null, d2: Date) => {
    if (!d1) return false;
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  };

  const today = useMemo(() => new Date(), []);
  const tomorrow = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!selectedService) {
      setError("Please select a laundry or dry-cleaning service.");
      return;
    }
    if (!date || !timeSlot) {
      setError("Please choose both a pickup date and time window.");
      return;
    }

    setLoading(true);

    const query: Record<string, string> = {
      listingId: String(selectedService.id),
      name: selectedService.name ?? "",
      price:
        selectedService.finalPrice !== undefined
          ? String(selectedService.finalPrice)
          : String(selectedService.sellingPrice ?? 0),
      date: date.toISOString().split("T")[0],
      timeSlot,
    };
    const params = new URLSearchParams(query);
    router.push(`/bookings/checkout?${params.toString()}`);
  };

  const slideVariants = {
    enter: (dir: number) => ({
      opacity: 0,
      scale: 1.04,
      x: dir > 0 ? 40 : -40,
    }),
    center: {
      opacity: 1,
      scale: 1,
      x: 0,
      transition: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
    },
    exit: (dir: number) => ({
      opacity: 0,
      x: dir > 0 ? -40 : 40,
      transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
    }),
  };

  return (
    <section
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative min-h-[100dvh] w-full bg-slate-50 dark:bg-[#060911] transition-colors duration-500 overflow-hidden flex items-center pt-24 pb-14 sm:pt-28 sm:pb-16 lg:py-20"
    >
      {/* Background Slideshow Layer */}
      <div className="absolute inset-0 z-0">
        <AnimatePresence initial={false} custom={direction}>
          <motion.div
            key={currentSlide}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            className="absolute inset-0 w-full h-full"
          >
            <EditableElement
              targetId="drycleaning.home.hero.image"
              label="Hero Background Image"
              type="image"
            >
              <Image
                decoding="async"
                src={activeSlide.bannerUrl}
                alt={activeSlide.name}
                fill
                priority
                unoptimized
                className="object-cover object-center motion-safe:animate-[heroZoom_24s_ease-in-out_infinite_alternate]"
              />
            </EditableElement>

            {/* Light Mode Editorial Gradient: Crisp, bright left canvas fading gently into photo */}
            <div
              className="absolute inset-0 dark:hidden"
              style={{
                background:
                  "linear-gradient(105deg, rgba(248,250,252,0.97) 0%, rgba(248,250,252,0.90) 46%, rgba(248,250,252,0.55) 75%, rgba(248,250,252,0.35) 100%)",
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-50 via-transparent to-slate-50/60 dark:hidden lg:hidden" />

            {/* Dark Mode Obsidian Gradient: Deep atmospheric vignette */}
            <div
              className="absolute inset-0 hidden dark:block"
              style={{
                background:
                  "linear-gradient(105deg, rgba(6,9,17,0.97) 0%, rgba(6,9,17,0.88) 48%, rgba(6,9,17,0.55) 78%, rgba(6,9,17,0.40) 100%)",
              }}
            />
            <div className="absolute inset-0 hidden dark:block lg:dark:hidden bg-gradient-to-t from-[#060911] via-transparent to-[#060911]/70" />
          </motion.div>
        </AnimatePresence>

        {/* Subtle Brand Ambient Glow */}
        <div
          className="pointer-events-none absolute -top-24 -left-24 h-[420px] w-[420px] rounded-full opacity-15 dark:opacity-20 blur-[110px]"
          style={{ backgroundColor: primaryColor }}
        />
      </div>

      {/* Subtle Kinetic Watermark */}
      <div className="absolute inset-x-0 bottom-2 pointer-events-none z-10 hidden md:block overflow-hidden select-none">
        <motion.p
          initial={{ x: "0%" }}
          animate={{ x: "-50%" }}
          transition={{ duration: 42, repeat: Infinity, ease: "linear" }}
          className="text-[11vw] font-black text-slate-900/[0.03] dark:text-white/[0.02] uppercase whitespace-nowrap leading-none tracking-tighter"
        >
          Eco-Friendly • Precision Pressing • 24H Express • Doorstep Care •
          Eco-Friendly • Precision Pressing • 24H Express • Doorstep Care •
        </motion.p>
      </div>

      {/* Main Content Container */}
      <div className="relative z-20 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 xl:gap-16 items-center">
          {/* LEFT COLUMN: Editorial Value Proposition */}
          <div className="lg:col-span-7 flex flex-col justify-center text-left">
            {/* Editor Mode Slide Switcher */}
            {isEditorMode && slides.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 mb-5 p-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm w-fit">
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 px-2 uppercase tracking-wider">
                  Slides:
                </span>
                {slides.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentSlide(idx)}
                    className={`px-3 py-1 text-xs rounded-lg font-semibold transition ${
                      idx === currentSlide
                        ? "text-white shadow-sm"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                    style={
                      idx === currentSlide
                        ? { backgroundColor: primaryColor }
                        : undefined
                    }
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={currentSlide}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-5 sm:space-y-6"
              >
                {/* Top Eyebrow Badge + Rating Pill */}
                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                  <EditableElement
                    targetId="drycleaning.home.hero.badgeText"
                    label="Badge Text"
                  >
                    <span
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-white/90 dark:bg-white/[0.06] backdrop-blur-md border border-slate-200/80 dark:border-white/10 shadow-sm"
                      style={{ color: primaryColor }}
                    >
                      <SparklesIcon className="h-3.5 w-3.5 shrink-0" />
                      {activeSlide.badgeText}
                    </span>
                  </EditableElement>

                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-white/10 backdrop-blur-md">
                    <div className="flex items-center text-amber-400">
                      <StarIcon className="h-3.5 w-3.5" />
                      <StarIcon className="h-3.5 w-3.5" />
                      <StarIcon className="h-3.5 w-3.5" />
                      <StarIcon className="h-3.5 w-3.5" />
                      <StarIcon className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      4.9
                    </span>
                    <span className="text-slate-400 dark:text-slate-500">
                      •
                    </span>
                    <span>2,400+ Garments Cared For</span>
                  </div>
                </div>

                {/* Headline */}
                <EditableElement
                  targetId="drycleaning.home.hero.headline"
                  label="Hero Headline"
                >
                  <h1 className="text-3xl sm:text-5xl lg:text-[3.5rem] xl:text-[4rem] font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08] max-w-2xl">
                    {activeSlide.name}
                  </h1>
                </EditableElement>

                {/* Subheadline */}
                <EditableElement
                  targetId="drycleaning.home.hero.subline"
                  label="Hero Description"
                  type="textarea"
                >
                  <p className="max-w-xl text-slate-600 dark:text-slate-300 text-base sm:text-lg font-normal leading-relaxed">
                    {activeSlide.description}
                  </p>
                </EditableElement>

                {/* Trust & Value Feature Pills */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 max-w-xl">
                  <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 backdrop-blur-md shadow-xs">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <TruckIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        Free Doorstep Pickup
                      </p>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                        Contactless collection & delivery
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 backdrop-blur-md shadow-xs">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <ShieldCheckIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        Fabric-Safe Guarantee
                      </p>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                        Non-toxic, delicate solvent care
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Slider Navigation Controls */}
            {slides.length > 1 && (
              <div className="flex items-center gap-4 mt-8 sm:mt-10">
                <div className="flex items-center gap-1.5">
                  {slides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setDirection(idx > currentSlide ? 1 : -1);
                        setCurrentSlide(idx);
                      }}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        idx === currentSlide
                          ? "w-8"
                          : "w-2 bg-slate-300 dark:bg-white/25 hover:bg-slate-400 dark:hover:bg-white/40"
                      }`}
                      style={
                        idx === currentSlide
                          ? { backgroundColor: primaryColor }
                          : undefined
                      }
                      aria-label={`Go to slide ${idx + 1}`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrevSlide}
                    aria-label="Previous slide"
                    className="p-2 rounded-full bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-white shadow-xs transition"
                  >
                    <ChevronLeftIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSlide}
                    aria-label="Next slide"
                    className="p-2 rounded-full bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-white shadow-xs transition"
                  >
                    <ChevronRightIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPaused((prev) => !prev)}
                    aria-label={isPaused ? "Play slideshow" : "Pause slideshow"}
                    className="p-2 rounded-full bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-white shadow-xs transition"
                  >
                    {isPaused ? (
                      <PlayIcon className="h-3.5 w-3.5" />
                    ) : (
                      <PauseIcon className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Interactive Instant Booking Card */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 w-full max-w-lg mx-auto lg:max-w-none"
          >
            <div className="relative rounded-3xl bg-white/95 dark:bg-[#0f1623]/95 backdrop-blur-2xl p-6 sm:p-8 border border-slate-200/90 dark:border-slate-800/90 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.12)] dark:shadow-[0_25px_70px_-15px_rgba(0,0,0,0.65)] transition-colors duration-300">
              {/* Top Card Accent Bar */}
              <div
                className="absolute top-0 inset-x-8 h-1 rounded-b-full opacity-90"
                style={{ backgroundColor: primaryColor }}
              />

              {/* Card Header */}
              <div className="flex items-start justify-between gap-4 mb-6">
                <div>
                  <span
                    className="text-[11px] font-bold uppercase tracking-widest"
                    style={{ color: primaryColor }}
                  >
                    Instant Scheduling
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                    Book a Pickup
                  </h2>
                </div>

                {activePrice && (
                  <div className="text-right shrink-0 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Starting at
                    </span>
                    <span className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                      ${activePrice}
                    </span>
                  </div>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
                {/* 1. Service Selection */}
                <div>
                  <label
                    htmlFor="hero-service-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    1. Choose Service
                  </label>
                  <div className="relative">
                    <select
                      id="hero-service-select"
                      value={selectedServiceId}
                      onChange={(e) => {
                        setSelectedServiceId(e.target.value);
                        setError("");
                      }}
                      className="w-full appearance-none px-4 py-3.5 pr-10 rounded-xl bg-slate-50 dark:bg-slate-900/90 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700/80 focus:border-slate-400 dark:focus:border-slate-500 focus:ring-2 focus:ring-slate-900/5 dark:focus:ring-white/10 outline-none transition text-sm font-medium cursor-pointer"
                    >
                      {verifiedListings.length === 0 ? (
                        <option value="">No services currently available</option>
                      ) : (
                        verifiedListings.map((service) => (
                          <option key={service.id} value={service.id}>
                            {service.name} — $
                            {Number(
                              service.finalPrice ?? service.sellingPrice ?? 0
                            ).toFixed(2)}
                          </option>
                        ))
                      )}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-500 dark:text-slate-400">
                      <ChevronRightIcon className="h-4 w-4 rotate-90" />
                    </div>
                  </div>
                </div>

                {/* 2. Pickup Date with Quick-Select Pills */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      2. Pickup Date
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setDate(today);
                          setError("");
                        }}
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold transition ${
                          isSameDay(date, today)
                            ? "text-white shadow-xs"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                        }`}
                        style={
                          isSameDay(date, today)
                            ? { backgroundColor: primaryColor }
                            : undefined
                        }
                      >
                        Today
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDate(tomorrow);
                          setError("");
                        }}
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold transition ${
                          isSameDay(date, tomorrow)
                            ? "text-white shadow-xs"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                        }`}
                        style={
                          isSameDay(date, tomorrow)
                            ? { backgroundColor: primaryColor }
                            : undefined
                        }
                      >
                        Tomorrow
                      </button>
                    </div>
                  </div>

                  <div className="relative custom-datepicker-container">
                    <DatePicker
                      selected={date}
                      onChange={(d) => {
                        setDate(d);
                        setError("");
                      }}
                      minDate={new Date()}
                      className="w-full py-3.5 pl-11 pr-4 rounded-xl bg-slate-50 dark:bg-slate-900/90 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700/80 focus:border-slate-400 dark:focus:border-slate-500 outline-none transition text-sm font-medium cursor-pointer"
                      placeholderText="Select pickup date"
                      dateFormat="EEEE, MMM d, yyyy"
                    />
                    <CalendarDaysIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400 dark:text-slate-500 pointer-events-none" />
                  </div>
                </div>

                {/* 3. Time Window Selection */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    3. Arrival Window
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {TIME_SLOTS.map((slot) => {
                      const isSelected = timeSlot === slot.range;
                      return (
                        <button
                          key={slot.range}
                          type="button"
                          onClick={() => {
                            setTimeSlot(slot.range);
                            setError("");
                          }}
                          className={`group relative p-2.5 sm:p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                            isSelected
                              ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-sm"
                              : "bg-slate-50 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="block text-[11px] font-bold uppercase tracking-wider opacity-75">
                              {slot.label}
                            </span>
                            <span className="block text-xs font-semibold truncate mt-0.5">
                              {slot.range.split(" - ")[0]} –{" "}
                              {slot.range.split(" - ")[1]}
                            </span>
                          </div>
                          {isSelected ? (
                            <CheckCircleIcon
                              className="h-4 w-4 shrink-0"
                              style={{ color: primaryColor }}
                            />
                          ) : (
                            <ClockIcon className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition-colors" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Validation Error Alert */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300 font-medium"
                    >
                      {error}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Primary CTA Submit Button */}
                <button
                  type="submit"
                  disabled={loading || verifiedListings.length === 0}
                  className="w-full relative mt-2 text-white rounded-xl py-4 px-6 font-bold tracking-wide text-sm flex items-center justify-center gap-2.5 shadow-lg hover:brightness-110 transition-all active:scale-[0.985] disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
                  style={{ backgroundColor: primaryColor }}
                >
                  {loading ? (
                    <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>{activeSlide.ctaText || "Check Availability"}</span>
                      <ArrowRightIcon className="h-4 w-4 stroke-[2.5]" />
                    </>
                  )}
                </button>

                {/* Micro Reassurance Footer */}
                <p className="text-center text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                  No upfront payment required • Free cancellation up to 2h prior
                </p>
              </form>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Global Datepicker & Keyframe Styles */}
      <style jsx global>{`
        .custom-datepicker-container .react-datepicker-wrapper {
          width: 100%;
        }
        .react-datepicker-popper {
          z-index: 50 !important;
        }
        .react-datepicker {
          font-family: inherit !important;
          border-radius: 1rem !important;
          border-color: #e2e8f0 !important;
          box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1) !important;
          overflow: hidden;
        }
        .react-datepicker__header {
          background-color: #f8fafc !important;
          border-bottom-color: #e2e8f0 !important;
          padding-top: 0.75rem !important;
        }
        .react-datepicker__day--selected,
        .react-datepicker__day--keyboard-selected {
          background-color: ${primaryColor} !important;
          color: #ffffff !important;
          border-radius: 0.5rem !important;
        }
        .dark .react-datepicker {
          background-color: #0f172a !important;
          border-color: #1e293b !important;
          color: #f8fafc !important;
        }
        .dark .react-datepicker__header {
          background-color: #090d16 !important;
          border-bottom-color: #1e293b !important;
        }
        .dark .react-datepicker__current-month,
        .dark .react-datepicker__day-name,
        .dark .react-datepicker__day {
          color: #e2e8f0 !important;
        }
        .dark .react-datepicker__day:hover {
          background-color: #1e293b !important;
          border-radius: 0.5rem !important;
        }
        .dark .react-datepicker__day--disabled {
          color: #475569 !important;
        }
        @keyframes heroZoom {
          0% {
            transform: scale(1);
          }
          100% {
            transform: scale(1.07);
          }
        }
      `}</style>
    </section>
  );
}