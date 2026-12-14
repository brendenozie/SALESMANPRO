"use client";

import React, { useState, useRef, useMemo, useCallback, useEffect } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import {
  MagnifyingGlassIcon,
  CalendarDaysIcon,
  ClockIcon,
  ChevronRightIcon,
  CheckCircleIcon,
  XMarkIcon,
  ShieldCheckIcon,
  ArrowUpRightIcon,
  BoltIcon,
  CheckIcon,
} from "@heroicons/react/24/outline";
import { StarIcon as StarSolidIcon } from "@heroicons/react/24/solid";
import { useStoreContext } from "@/contexts/StoreContext";
import { MarketListingForm, HeroSlide } from "@/types/typings";
import { useRouter } from "next/navigation";
import { EditableElement } from "@/components/website-builder/EditableElement";
import { useEditor } from "@/contexts/EditorContext";

const defaultHeroData = {
  name: "Book Trusted Professionals in Seconds",
  description:
    "Vetted specialists at your doorstep. Upfront pricing, verified reviews, and instant confirmation with zero back-and-forth.",
  bannerUrl:
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=2000&auto=format&fit=crop",
  marketplaceListings: [],
};

const TIME_SLOTS = [
  { time: "09:00", label: "Morning", period: "AM" },
  { time: "11:30", label: "Midday", period: "AM" },
  { time: "14:00", label: "Afternoon", period: "PM" },
  { time: "16:30", label: "Evening", period: "PM" },
];

export interface HeroProps {
  name?: string | null;
  description?: string | null;
  bannerUrl?: string | null;
  heroSlides?: HeroSlide[] | null;
  marketplaceListings?: MarketListingForm[] | null;
}

export default function Hero({
  name,
  description,
  bannerUrl,
  heroSlides,
  marketplaceListings,
}: HeroProps) {
  const { isEditorMode, isPreviewMode } = useEditor();
  const isInlineEditing = isEditorMode && !isPreviewMode;
  const slides = heroSlides && heroSlides.length > 0 ? heroSlides : null;
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const activeSlide = slides ? slides[currentSlideIndex] : null;

  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#00A880";
  const currency = storeFormData?.currency || "$";

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const [date, setDate] = useState<Date | null>(null);
  const [timeSlot, setTimeSlot] = useState<string>("");
  const [selectedListing, setSelectedListing] = useState<MarketListingForm | null>(null);
  const [activeStep, setActiveStep] = useState<"service" | "date" | "time">("service");

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const router = useRouter();

  const heroData = useMemo(() => {
    const slide: Partial<HeroSlide> = activeSlide || heroSlides?.[0] || {};
    return {
      name: slide.headline || name || defaultHeroData.name,
      description: slide.subline || description || defaultHeroData.description,
      bannerUrl:
        slide.productImageUrl ||
        slide.imageUrl ||
        bannerUrl ||
        defaultHeroData.bannerUrl,
      badgeText: "Instant Booking • Verified Specialists",
      marketplaceListings: marketplaceListings?.length
        ? marketplaceListings
        : defaultHeroData.marketplaceListings,
    };
  }, [name, description, bannerUrl, heroSlides, activeSlide, marketplaceListings]);

  // Dynamic quick-pick tags derived from actual listings if available, otherwise fallback
  const quickPickTags = useMemo(() => {
    const list = heroData.marketplaceListings || [];
    if (list.length >= 3) {
      return list.slice(0, 4).map((item) => item.name || "Service");
    }
    return ["House Cleaning", "Plumbing", "Massage", "Tutors"];
  }, [heroData.marketplaceListings]);

  // Top 4 matching services
  const displayedListings = useMemo(() => {
    const list = heroData.marketplaceListings || [];
    const filtered = searchTerm.trim()
      ? list.filter(
          (item) =>
            item.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            item.category?.toLowerCase().includes(searchTerm.toLowerCase())
        )
      : list;

    return filtered.slice(0, 4).map((item) => ({
      id: item.id,
      name: item.name || "Untitled Service",
      imageUrl: item.images?.[0] ?? null,
      category: item.category || "Service",
      price: item.finalPrice ?? item.sellingPrice ?? 0,
      duration: (item as any).duration || "60 min",
    }));
  }, [heroData.marketplaceListings, searchTerm]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [displayedListings.length, searchTerm]);

  const handleSelectListing = useCallback(
    (listingId: string | number, listingName: string) => {
      const fullListing =
        heroData.marketplaceListings?.find((l) => l.id === listingId) || null;
      setSelectedListing(fullListing);
      setSearchTerm(listingName);
      setIsSearchFocused(false);
      setError("");
      setActiveStep("date");
    },
    [heroData.marketplaceListings]
  );

  const handleClearListing = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedListing(null);
    setSearchTerm("");
    setDate(null);
    setTimeSlot("");
    setActiveStep("service");
    setTimeout(() => searchInputRef.current?.focus(), 50);
  };

  const handleQuickDate = (offsetDays: number) => {
    const target = new Date();
    target.setDate(target.getDate() + offsetDays);
    setDate(target);
    setError("");
    setActiveStep("time");
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!displayedListings.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % displayedListings.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex(
        (prev) => (prev - 1 + displayedListings.length) % displayedListings.length
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = displayedListings[highlightedIndex];
      if (target) handleSelectListing(target.id, target.name);
    } else if (e.key === "Escape") {
      setIsSearchFocused(false);
    }
  };

  const handleSubmit = () => {
    setError("");
    if (!selectedListing) {
      setError("Select a service to get started.");
      setActiveStep("service");
      searchInputRef.current?.focus();
      return;
    }
    if (!date) {
      setError("Choose your preferred appointment date.");
      setActiveStep("date");
      return;
    }
    if (!timeSlot) {
      setError("Pick an arrival time window.");
      setActiveStep("time");
      return;
    }

    setLoading(true);
    const query: Record<string, string> = {
      listingId: String(selectedListing.id),
      name: selectedListing.name ?? "",
      price:
        selectedListing.finalPrice !== undefined
          ? String(selectedListing.finalPrice)
          : String(selectedListing.sellingPrice ?? 0),
      date: date.toISOString().split("T")[0],
      timeSlot,
    };
    router.push(`/bookings/checkout?${new URLSearchParams(query).toString()}`);
  };

  const selectedPrice =
    selectedListing?.finalPrice ?? selectedListing?.sellingPrice ?? 0;
  const completedSteps = [selectedListing, date, timeSlot].filter(Boolean).length;

  const isSameDay = (d1: Date | null, offsetDays: number) => {
    if (!d1) return false;
    const d2 = new Date();
    d2.setDate(d2.getDate() + offsetDays);
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  };

  return (
    <section className="relative w-full bg-neutral-50 dark:bg-neutral-950 border-b border-neutral-200 dark:border-neutral-800/90 transition-colors duration-300 overflow-hidden">
      {/* Subtle Architectural Dot Grid Pattern (Flat, No Gradients) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.4] dark:opacity-[0.18]"
        style={{
          backgroundImage:
            "radial-gradient(circle, currentColor 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      {/* In-Editor Slide Switcher */}
      {slides && slides.length > 1 && isInlineEditing && (
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-50 flex items-center gap-1.5 bg-white dark:bg-neutral-900 px-3 py-1.5 rounded-full border border-neutral-200 dark:border-neutral-800 shadow-sm">
          <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 mr-1">
            Slide
          </span>
          {slides.map((_, sIdx) => (
            <button
              key={sIdx}
              type="button"
              onClick={() => setCurrentSlideIndex(sIdx)}
              className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center transition-colors cursor-pointer ${
                currentSlideIndex === sIdx
                  ? "text-white"
                  : "bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700"
              }`}
              style={{
                backgroundColor:
                  currentSlideIndex === sIdx ? primaryColor : undefined,
              }}
            >
              {sIdx + 1}
            </button>
          ))}
        </div>
      )}

      {/* Main Content Container */}
      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start lg:items-center">
          {/* LEFT COLUMN: Editorial Copy + Framed Showcase Card */}
          <div className="lg:col-span-7 space-y-8">
            {/* Live Status Pill */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="inline-flex items-center gap-2.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-3.5 py-1.5 rounded-full shadow-2xs"
            >
              <span className="relative flex h-2 w-2">
                <span
                  className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                  style={{ backgroundColor: primaryColor }}
                />
                <span
                  className="relative inline-flex rounded-full h-2 w-2"
                  style={{ backgroundColor: primaryColor }}
                />
              </span>
              <EditableElement
                targetId="bookings.home.hero.badgeText"
                label="Hero Badge"
                type="text"
                inline={true}
              >
                <span className="text-xs font-semibold tracking-wide text-neutral-700 dark:text-neutral-300">
                  {heroData.badgeText}
                </span>
              </EditableElement>
            </motion.div>

            {/* Headline & Subheadline */}
            <div className="space-y-4">
              <motion.h1
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06, duration: 0.45 }}
                className="text-3xl sm:text-5xl lg:text-[3.4rem] font-extrabold text-neutral-950 dark:text-white tracking-tight leading-[1.08]"
              >
                <EditableElement
                  targetId="bookings.home.hero.headline"
                  label="Hero Headline"
                  type="text"
                  inline={true}
                >
                  <span>{heroData.name}</span>
                </EditableElement>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12, duration: 0.45 }}
                className="text-base sm:text-lg text-neutral-600 dark:text-neutral-400 max-w-2xl leading-relaxed"
              >
                <EditableElement
                  targetId="bookings.home.hero.subline"
                  label="Hero Subline"
                  type="textarea"
                  inline={true}
                >
                  <span>{heroData.description}</span>
                </EditableElement>
              </motion.p>
            </div>

            {/* Popular Services Bar */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.18, duration: 0.45 }}
              className="space-y-2.5"
            >
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
                <BoltIcon className="h-3.5 w-3.5" style={{ color: primaryColor }} />
                <span>Quick-Select Service</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {quickPickTags.map((tag) => {
                  const isSelected = selectedListing?.name
                    ?.toLowerCase()
                    .includes(tag.toLowerCase());
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setSearchTerm(tag);
                        setActiveStep("service");
                        setIsSearchFocused(true);
                        const match = heroData.marketplaceListings?.find((i) =>
                          i.name?.toLowerCase().includes(tag.toLowerCase())
                        );
                        if (match) {
                          handleSelectListing(match.id, match.name || "");
                        } else {
                          searchInputRef.current?.focus();
                        }
                      }}
                      className={`group inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-all active:scale-95 cursor-pointer ${
                        isSelected
                          ? "text-white border-transparent shadow-xs"
                          : "bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-neutral-400 dark:hover:border-neutral-600"
                      }`}
                      style={{
                        backgroundColor: isSelected ? primaryColor : undefined,
                      }}
                    >
                      <span>{tag}</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5 opacity-55 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </button>
                  );
                })}
              </div>
            </motion.div>

            {/* Framed Editorial Media Showcase Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.24, duration: 0.5 }}
              className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-2.5 sm:p-3 shadow-sm"
            >
              <div className="relative aspect-[16/8] sm:aspect-[16/7] w-full overflow-hidden rounded-xl bg-neutral-100 dark:bg-neutral-800">
                {heroData.bannerUrl && (
                  <EditableElement
                    targetId="bookings.home.hero.image"
                    label="Hero Showcase Image"
                    type="image"
                    inline={false}
                    className="w-full h-full relative"
                  >
                    <Image
                      decoding="async"
                      src={heroData.bannerUrl}
                      alt="Featured Professional Service"
                      fill
                      priority
                      unoptimized
                      className="object-cover object-center"
                    />
                  </EditableElement>
                )}

                {/* Crisp Floating Trust Strip Inside Frame */}
                <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-xs border border-neutral-200 dark:border-neutral-800 px-3.5 py-2.5 rounded-xl">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center text-amber-500">
                      {[...Array(5)].map((_, i) => (
                        <StarSolidIcon key={i} className="h-3.5 w-3.5" />
                      ))}
                    </div>
                    <span className="text-xs font-extrabold text-neutral-900 dark:text-white">
                      4.9
                    </span>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      (2,400+ verified bookings)
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    <ShieldCheckIcon
                      className="h-4 w-4 shrink-0"
                      style={{ color: primaryColor }}
                    />
                    <span>100% Satisfaction Guarantee</span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* RIGHT COLUMN: INTERACTIVE STEPPED BOOKING TICKET */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end w-full">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-[460px] bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl shadow-xl shadow-neutral-950/5 dark:shadow-black/50 overflow-hidden"
            >
              {/* Top Accent Bar */}
              <div
                className="h-1.5 w-full transition-all duration-300"
                style={{ backgroundColor: primaryColor }}
              />

              <div className="p-5 sm:p-7">
                {/* Validation Alert Banner */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="mb-4 bg-red-50 dark:bg-red-950/70 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2"
                    >
                      <span>{error}</span>
                      <button
                        type="button"
                        onClick={() => setError("")}
                        className="p-0.5 hover:opacity-75 cursor-pointer"
                      >
                        <XMarkIcon className="h-4 w-4" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Card Header & Interactive Stepper */}
                <div className="flex items-start justify-between gap-3 pb-4 mb-5 border-b border-neutral-100 dark:border-neutral-800">
                  <div>
                    <h2 className="text-lg font-extrabold tracking-tight text-neutral-950 dark:text-white">
                      Reserve Your Slot
                    </h2>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {completedSteps === 3
                        ? "All set — review & confirm below"
                        : "Complete 3 quick steps to lock in your time"}
                    </p>
                  </div>

                  {/* Stepper Pills */}
                  <div className="flex items-center gap-1.5 pt-1">
                    {(["service", "date", "time"] as const).map((step, idx) => {
                      const isActive = activeStep === step;
                      const isDone =
                        (step === "service" && !!selectedListing) ||
                        (step === "date" && !!date) ||
                        (step === "time" && !!timeSlot);

                      return (
                        <button
                          key={step}
                          type="button"
                          aria-label={`Step ${idx + 1}`}
                          onClick={() => {
                            if (step === "service") setActiveStep("service");
                            if (step === "date" && selectedListing)
                              setActiveStep("date");
                            if (step === "time" && date) setActiveStep("time");
                          }}
                          className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                            !isActive && !isDone
                              ? "bg-neutral-200 dark:bg-neutral-800"
                              : ""
                          }`}
                          style={{
                            width: isActive ? "24px" : "8px",
                            backgroundColor: isActive
                              ? primaryColor
                              : isDone
                              ? `${primaryColor}75`
                              : undefined,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* ACCORDION STEPS */}
                <div className="space-y-3 unique-datepicker-theme-wrapper">
                  {/* STEP 01: SERVICE SELECTOR */}
                  <div
                    onClick={() => setActiveStep("service")}
                    className={`p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer ${
                      activeStep === "service"
                        ? "bg-neutral-50 dark:bg-neutral-800/60 border-neutral-300 dark:border-neutral-700"
                        : "bg-white dark:bg-neutral-950/60 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-xl border flex items-center justify-center transition-colors shrink-0"
                          style={{
                            backgroundColor:
                              activeStep === "service" || selectedListing
                                ? `${primaryColor}14`
                                : undefined,
                            borderColor:
                              activeStep === "service" || selectedListing
                                ? `${primaryColor}45`
                                : undefined,
                            color:
                              activeStep === "service" || selectedListing
                                ? primaryColor
                                : undefined,
                          }}
                        >
                          {selectedListing ? (
                            <CheckIcon className="h-4 w-4 stroke-[2.5]" />
                          ) : (
                            <MagnifyingGlassIcon className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold tracking-wider text-neutral-400 dark:text-neutral-500 uppercase">
                            Step 01 • Service
                          </p>
                          <p className="text-sm font-bold text-neutral-900 dark:text-white truncate mt-0.5">
                            {selectedListing
                              ? selectedListing.name
                              : "Select a service..."}
                          </p>
                        </div>
                      </div>

                      {selectedListing && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className="text-xs font-extrabold px-2.5 py-1 rounded-lg"
                            style={{
                              color: primaryColor,
                              backgroundColor: `${primaryColor}14`,
                            }}
                          >
                            {currency}
                            {selectedPrice}
                          </span>
                          <button
                            type="button"
                            onClick={handleClearListing}
                            title="Change service"
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                          >
                            <XMarkIcon className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <AnimatePresence initial={false}>
                      {activeStep === "service" && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22 }}
                          className="overflow-hidden"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="pt-3.5 space-y-2.5">
                            <div className="relative">
                              <MagnifyingGlassIcon className="h-4 w-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                ref={searchInputRef}
                                value={searchTerm}
                                onFocus={() => setIsSearchFocused(true)}
                                onKeyDown={handleSearchKeyDown}
                                onChange={(e) => {
                                  setSearchTerm(e.target.value);
                                  setIsSearchFocused(true);
                                }}
                                placeholder="Search service or category..."
                                className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl pl-9 pr-8 py-2.5 text-sm text-neutral-900 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none transition-colors"
                                style={{
                                  borderColor: isSearchFocused
                                    ? primaryColor
                                    : undefined,
                                }}
                              />
                              {searchTerm && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchTerm("");
                                    searchInputRef.current?.focus();
                                  }}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
                                >
                                  <XMarkIcon className="h-4 w-4" />
                                </button>
                              )}
                            </div>

                            {/* Interactive Service Results List */}
                            {displayedListings.length > 0 ? (
                              <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden divide-y divide-neutral-100 dark:divide-neutral-900 max-h-[220px] overflow-y-auto">
                                {displayedListings.map((item, idx) => {
                                  const isHighlighted = idx === highlightedIndex;
                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onMouseEnter={() => setHighlightedIndex(idx)}
                                      onClick={() =>
                                        handleSelectListing(item.id, item.name)
                                      }
                                      className={`w-full p-2.5 text-left transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                                        isHighlighted
                                          ? "bg-neutral-100 dark:bg-neutral-900"
                                          : "hover:bg-neutral-50 dark:hover:bg-neutral-900/60"
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        {item.imageUrl ? (
                                          <img
                                            src={item.imageUrl}
                                            alt={item.name}
                                            className="w-9 h-9 rounded-lg object-cover shrink-0 border border-neutral-200 dark:border-neutral-800"
                                          />
                                        ) : (
                                          <div
                                            className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0"
                                            style={{
                                              backgroundColor: `${primaryColor}14`,
                                              color: primaryColor,
                                            }}
                                          >
                                            {item.name.charAt(0)}
                                          </div>
                                        )}
                                        <div className="min-w-0">
                                          <p className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                                            {item.name}
                                          </p>
                                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                                            {item.category} • {item.duration}
                                          </p>
                                        </div>
                                      </div>
                                      <span
                                        className="text-xs font-extrabold shrink-0 px-2 py-1 rounded-md"
                                        style={{
                                          color: primaryColor,
                                          backgroundColor: `${primaryColor}12`,
                                        }}
                                      >
                                        {currency}
                                        {item.price}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              searchTerm && (
                                <p className="text-xs text-neutral-500 dark:text-neutral-400 text-center py-3 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
                                  No services matching &ldquo;{searchTerm}&rdquo;.
                                </p>
                              )
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* STEP 02: DATE PICKER */}
                  <div
                    onClick={() => selectedListing && setActiveStep("date")}
                    className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
                      !selectedListing
                        ? "opacity-50 cursor-not-allowed bg-neutral-50 dark:bg-neutral-950/30 border-neutral-200/70 dark:border-neutral-900"
                        : activeStep === "date"
                        ? "cursor-pointer bg-neutral-50 dark:bg-neutral-800/60 border-neutral-300 dark:border-neutral-700"
                        : "cursor-pointer bg-white dark:bg-neutral-950/60 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded-xl border flex items-center justify-center transition-colors shrink-0"
                          style={{
                            backgroundColor:
                              activeStep === "date" || date
                                ? `${primaryColor}14`
                                : undefined,
                            borderColor:
                              activeStep === "date" || date
                                ? `${primaryColor}45`
                                : undefined,
                            color:
                              activeStep === "date" || date
                                ? primaryColor
                                : undefined,
                          }}
                        >
                          <CalendarDaysIcon className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold tracking-wider text-neutral-400 dark:text-neutral-500 uppercase">
                            Step 02 • Date
                          </p>
                          <p className="text-sm font-bold text-neutral-900 dark:text-white mt-0.5">
                            {date
                              ? date.toLocaleDateString("en-US", {
                                  weekday: "short",
                                  month: "short",
                                  day: "numeric",
                                })
                              : "Select appointment date"}
                          </p>
                        </div>
                      </div>
                      {date && (
                        <CheckCircleIcon
                          className="h-5 w-5 shrink-0"
                          style={{ color: primaryColor }}
                        />
                      )}
                    </div>

                    <AnimatePresence initial={false}>
                      {activeStep === "date" && selectedListing && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22 }}
                          className="overflow-hidden"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="mt-3.5 space-y-2.5">
                            {/* Quick Date Shortcuts */}
                            <div className="grid grid-cols-2 gap-2">
                              {[
                                { label: "Today", offset: 0 },
                                { label: "Tomorrow", offset: 1 },
                              ].map(({ label, offset }) => {
                                const active = isSameDay(date, offset);
                                return (
                                  <button
                                    key={label}
                                    type="button"
                                    onClick={() => handleQuickDate(offset)}
                                    style={{
                                      backgroundColor: active
                                        ? primaryColor
                                        : undefined,
                                      borderColor: active
                                        ? primaryColor
                                        : undefined,
                                    }}
                                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                                      active
                                        ? "text-white"
                                        : "bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-neutral-400 dark:hover:border-neutral-600"
                                    }`}
                                  >
                                    {label}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex justify-center bg-white dark:bg-neutral-950 rounded-xl p-2 border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
                              <DatePicker
                                selected={date}
                                onChange={(d) => {
                                  setDate(d);
                                  setError("");
                                  setActiveStep("time");
                                }}
                                inline
                                minDate={new Date()}
                              />
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* STEP 03: TIME SLOT MATRIX */}
                  <div
                    onClick={() => date && setActiveStep("time")}
                    className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
                      !date
                        ? "opacity-50 cursor-not-allowed bg-neutral-50 dark:bg-neutral-950/30 border-neutral-200/70 dark:border-neutral-900"
                        : activeStep === "time"
                        ? "cursor-pointer bg-neutral-50 dark:bg-neutral-800/60 border-neutral-300 dark:border-neutral-700"
                        : "cursor-pointer bg-white dark:bg-neutral-950/60 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded-xl border flex items-center justify-center transition-colors shrink-0"
                          style={{
                            backgroundColor:
                              activeStep === "time" || timeSlot
                                ? `${primaryColor}14`
                                : undefined,
                            borderColor:
                              activeStep === "time" || timeSlot
                                ? `${primaryColor}45`
                                : undefined,
                            color:
                              activeStep === "time" || timeSlot
                                ? primaryColor
                                : undefined,
                          }}
                        >
                          <ClockIcon className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold tracking-wider text-neutral-400 dark:text-neutral-500 uppercase">
                            Step 03 • Arrival Window
                          </p>
                          <p className="text-sm font-bold text-neutral-900 dark:text-white mt-0.5">
                            {timeSlot
                              ? `${timeSlot} Arrival`
                              : "Choose arrival window"}
                          </p>
                        </div>
                      </div>
                      {timeSlot && (
                        <CheckCircleIcon
                          className="h-5 w-5 shrink-0"
                          style={{ color: primaryColor }}
                        />
                      )}
                    </div>

                    <AnimatePresence initial={false}>
                      {activeStep === "time" && date && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22 }}
                          className="overflow-hidden"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="mt-3.5 grid grid-cols-2 gap-2">
                            {TIME_SLOTS.map(({ time, label }) => {
                              const isSelected = timeSlot === time;
                              return (
                                <button
                                  key={time}
                                  type="button"
                                  onClick={() => {
                                    setTimeSlot(time);
                                    setError("");
                                  }}
                                  style={{
                                    backgroundColor: isSelected
                                      ? primaryColor
                                      : undefined,
                                    borderColor: isSelected
                                      ? primaryColor
                                      : undefined,
                                  }}
                                  className={`py-2.5 px-3 rounded-xl border transition-all text-left flex items-center justify-between cursor-pointer ${
                                    isSelected
                                      ? "text-white shadow-xs"
                                      : "bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-neutral-400 dark:hover:border-neutral-600"
                                  }`}
                                >
                                  <span className="text-xs font-extrabold">
                                    {time}
                                  </span>
                                  <span
                                    className={`text-[10px] font-semibold ${
                                      isSelected
                                        ? "text-white/90"
                                        : "text-neutral-400 dark:text-neutral-500"
                                    }`}
                                  >
                                    {label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* PERFORATED BOOKING SUMMARY STRIP */}
                <AnimatePresence>
                  {selectedListing && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-4 pt-4 border-t border-dashed border-neutral-200 dark:border-neutral-800 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                          <span>Service Total</span>
                          <span className="text-base font-extrabold text-neutral-950 dark:text-white">
                            {currency}
                            {selectedPrice}
                          </span>
                        </div>
                        {(date || timeSlot) && (
                          <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                            {date
                              ? date.toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })
                              : ""}
                            {date && timeSlot ? ` at ${timeSlot}` : ""}
                          </p>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* PRIMARY CTA BUTTON */}
                <div className="mt-5">
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={handleSubmit}
                    disabled={loading}
                    className="w-full py-3.5 px-5 rounded-xl text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 group transition-all cursor-pointer disabled:opacity-60 shadow-sm"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <span>
                      {loading
                        ? "Preparing Checkout..."
                        : completedSteps === 3
                        ? "Confirm & Continue to Checkout"
                        : `Complete Step ${completedSteps + 1} of 3`}
                    </span>
                    <ChevronRightIcon className="h-4 w-4 transform group-hover:translate-x-0.5 transition-transform" />
                  </motion.button>
                  <p className="text-[11px] text-center text-neutral-400 dark:text-neutral-500 mt-2.5">
                    Free cancellation up to 24 hours before arrival
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Global CSS Overrides for react-datepicker */}
      <style jsx global>{`
        .unique-datepicker-theme-wrapper .react-datepicker {
          background-color: transparent !important;
          border: none !important;
          font-family: inherit !important;
        }
        .unique-datepicker-theme-wrapper .react-datepicker__header {
          background-color: transparent !important;
          border-bottom: 1px solid #e5e5e5 !important;
          padding-top: 6px !important;
        }
        .dark .unique-datepicker-theme-wrapper .react-datepicker__header {
          border-bottom: 1px solid #262626 !important;
        }
        .unique-datepicker-theme-wrapper .react-datepicker__current-month,
        .unique-datepicker-theme-wrapper .react-datepicker__day-name {
          color: #525252 !important;
          font-weight: 700 !important;
        }
        .dark .unique-datepicker-theme-wrapper .react-datepicker__current-month,
        .dark .unique-datepicker-theme-wrapper .react-datepicker__day-name,
        .dark .unique-datepicker-theme-wrapper .react-datepicker__day {
          color: #e5e5e5 !important;
        }
        .unique-datepicker-theme-wrapper .react-datepicker__day:hover {
          background-color: #f5f5f5 !important;
          border-radius: 0.5rem !important;
        }
        .dark .unique-datepicker-theme-wrapper .react-datepicker__day:hover {
          background-color: #262626 !important;
        }
        .unique-datepicker-theme-wrapper .react-datepicker__day--today {
          border: 1px solid ${primaryColor} !important;
          background: transparent !important;
          border-radius: 0.5rem !important;
          font-weight: 700 !important;
        }
        .unique-datepicker-theme-wrapper .react-datepicker__day--selected {
          background-color: ${primaryColor} !important;
          color: #ffffff !important;
          border-radius: 0.5rem !important;
          font-weight: 700 !important;
        }
        .unique-datepicker-theme-wrapper .react-datepicker__day--disabled {
          opacity: 0.3 !important;
        }
      `}</style>
    </section>
  );
}