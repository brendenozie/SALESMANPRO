"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MapPinIcon,
  BanknotesIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  BuildingOffice2Icon,
  HomeModernIcon,
  ShieldCheckIcon,
  ArrowUpRightIcon,
  XMarkIcon,
  SparklesIcon,
  CheckBadgeIcon,
} from "@heroicons/react/24/outline";
import { MagnifyingGlassIcon } from "@heroicons/react/24/solid";
import Image from "next/image";
import Link from "next/link";
import { HeroSlide, IStoreCategory, ISubcategory, StoreForm } from "@/types/typings";
import { useEditableContent, EditableElement } from "@/contexts/EditableContentContext";

interface SearchFilters {
  location: string;
  minPrice: string;
  maxPrice: string;
  category?: string;
  subcategory?: string;
  categoryId?: string;
  subcategoryId?: string;
}

interface HeroSectionProps {
  store?: StoreForm | null;
  onSearch: (filters: SearchFilters) => void;
  trendingLocations?: { name: string }[];
}

const defaultHeroSlides: HeroSlide[] = [
  {
    imageUrl: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=2070",
    headline: "Find Your Next\nSignature Home",
    subline: "Curated residences, modern apartments, and prime investment plots built for lasting value.",
    id: "1",
    companyId: "",
    type: null,
    price: null,
    order: 0,
    ctaText: "Explore All Listings",
    ctaLink: "/realestate/listings",
    videoLink: null,
    badgeText: "Homes, land and commercial property",
    endsAt: null,
    iconKey: null,
    backgroundColor: null,
    textColor: null,
    productImageUrl: null,
    stats: null,
  },
  {
    imageUrl: "https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?q=80&w=2070",
    headline: "Calm Spaces.\nConnected Living.",
    subline: "Explore sunlit family homes and serene neighborhoods with transparent pricing.",
    id: "2",
    companyId: "",
    type: null,
    price: null,
    order: 1,
    ctaText: "Schedule a Private Tour",
    ctaLink: "/realestate/contact",
    videoLink: null,
    badgeText: "Prime Nairobi & Environs Portfolio",
    endsAt: null,
    iconKey: null,
    backgroundColor: null,
    textColor: null,
    productImageUrl: null,
    stats: null,
  },
];

const defaultTrendingLocations = [
  { name: "Westlands" },
  { name: "Kilimani" },
  { name: "Karen" },
  { name: "Kileleshwa" },
  { name: "Runda" },
  { name: "Ruiru" },
];

const budgetPresets = [
  { label: "Any Budget", min: "", max: "" },
  { label: "Under 15M", min: "", max: "15000000" },
  { label: "15M – 40M", min: "15000000", max: "40000000" },
  { label: "40M – 85M", min: "40000000", max: "85000000" },
  { label: "85M+", min: "85000000", max: "" },
];

const SLIDE_DURATION_MS = 8500;

export default function HeroSection({
  store,
  onSearch,
  trendingLocations = defaultTrendingLocations,
}: HeroSectionProps) {
  const heroSlides = store?.heroSlides?.length ? store.heroSlides : defaultHeroSlides;
  const categories = (store?.StoreCategory ?? [])
    .filter((c) => c.visible ?? true)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const primaryColor = store?.themeSettings?.primaryColor || "#10B981";

  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [location, setLocation] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<IStoreCategory | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<ISubcategory | null>(null);

  const [isLocationDropdownOpen, setIsLocationDropdownOpen] = useState(false);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [isSubcategoryDropdownOpen, setIsSubcategoryDropdownOpen] = useState(false);
  const [isBudgetDropdownOpen, setIsBudgetDropdownOpen] = useState(false);

  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const locationRef = useRef<HTMLDivElement>(null);
  const categoryRef = useRef<HTMLDivElement>(null);
  const subcategoryRef = useRef<HTMLDivElement>(null);
  const budgetRef = useRef<HTMLDivElement>(null);

  const { isEditorMode } = useEditableContent();
  const activeSlide = heroSlides[current] || heroSlides[0];

  const closeAllDropdowns = () => {
    setIsLocationDropdownOpen(false);
    setIsCategoryDropdownOpen(false);
    setIsSubcategoryDropdownOpen(false);
    setIsBudgetDropdownOpen(false);
  };

  const buildFilters = useCallback(
    (overrideLocation?: string): SearchFilters => ({
      location: (overrideLocation ?? location).trim(),
      minPrice: minPrice ? String(minPrice) : "",
      maxPrice: maxPrice ? String(maxPrice) : "",
      categoryId: selectedCategory?.categoryId ?? "",
      category: selectedCategory?.displayName ?? undefined,
      subcategory: selectedSubcategory?.name ?? undefined,
      subcategoryId: selectedSubcategory?.id ?? undefined,
    }),
    [location, minPrice, maxPrice, selectedCategory, selectedSubcategory]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    closeAllDropdowns();
    onSearch(buildFilters());
  };

  const filteredTrendingLocations = trendingLocations.filter((loc) =>
    loc.name.toLowerCase().includes(location.trim().toLowerCase())
  );

  const filteredSubcategories = selectedCategory
    ? (selectedCategory.subcategories || []).filter((sub) => sub.visible ?? true)
    : [];

  const nextSlide = useCallback(() => {
    setCurrent((prev) => (prev + 1) % heroSlides.length);
  }, [heroSlides.length]);

  const prevSlide = useCallback(() => {
    setCurrent((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  }, [heroSlides.length]);

  // Outside click & Escape handler
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (locationRef.current && !locationRef.current.contains(event.target as Node)) {
        setIsLocationDropdownOpen(false);
      }
      if (categoryRef.current && !categoryRef.current.contains(event.target as Node)) {
        setIsCategoryDropdownOpen(false);
      }
      if (subcategoryRef.current && !subcategoryRef.current.contains(event.target as Node)) {
        setIsSubcategoryDropdownOpen(false);
      }
      if (budgetRef.current && !budgetRef.current.contains(event.target as Node)) {
        setIsBudgetDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAllDropdowns();
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Auto-advance slides unless paused or in editor mode
  useEffect(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (isEditorMode || isPaused || heroSlides.length <= 1) return;
    timeoutRef.current = setTimeout(nextSlide, SLIDE_DURATION_MS);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [current, nextSlide, isEditorMode, isPaused, heroSlides.length]);

  const currentImageSrc =
    activeSlide.productImageUrl ||
    activeSlide.imageUrl ||
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=2070";

  const hasActiveFilters = Boolean(
    location || minPrice || maxPrice || selectedCategory || selectedSubcategory
  );

  const resetFilters = () => {
    setLocation("");
    setMinPrice("");
    setMaxPrice("");
    setSelectedCategory(null);
    setSelectedSubcategory(null);
  };

  return (
    <section
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative min-h-[100dvh] lg:min-h-[820px] w-full flex flex-col justify-between bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white overflow-visible transition-colors duration-300"
    >
      {/* Editor Mode Slide Switcher */}
      {isEditorMode && (
        <div className="absolute top-28 right-4 sm:right-6 z-40 flex items-center gap-1.5 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md p-1.5 rounded-xl border border-emerald-500/40 shadow-xl">
          <span className="text-emerald-600 dark:text-emerald-400 px-2 font-mono font-bold uppercase text-[10px] tracking-wider">
            Slide:
          </span>
          {heroSlides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setCurrent(idx);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold font-mono transition-colors ${current === idx
                  ? "bg-emerald-500 text-zinc-950"
                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                }`}
            >
              #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* Architectural Backdrop: Sunlit Daylight Wash in Light Mode, Deep Editorial Contrast in Dark Mode */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <AnimatePresence initial={false} mode="sync">
          <motion.div
            key={current}
            initial={{ opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.25, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0"
          >
            <EditableElement
              targetId={`HeroSection.slide${current}.imageUrl`}
              componentKey="HeroSection"
              elementKey="imageUrl"
              label={`Slide ${current + 1} Background Image`}
              type="image"
              defaultValue={currentImageSrc}
              className="w-full h-full pointer-events-auto"
            >
              {(val) => (
                <Image
                  decoding="async"
                  src={val || currentImageSrc}
                  alt={activeSlide.headline || "Featured property"}
                  fill
                  className="object-cover brightness-[0.95] dark:brightness-[0.58] contrast-[1.03] saturate-[1.05] transition-all duration-500"
                  priority
                />
              )}
            </EditableElement>
          </motion.div>
        </AnimatePresence>

        {/* Adaptive Light & Dark Mode Scrims for Guaranteed Legibility */}
        <div className="absolute inset-0 bg-gradient-to-b from-white/85 via-white/70 to-zinc-50/95 dark:from-zinc-950/80 dark:via-zinc-950/50 dark:to-zinc-950/95 transition-colors duration-300" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.45)_0%,rgba(250,250,250,0.85)_100%)] dark:bg-[radial-gradient(circle_at_center,transparent_15%,rgba(9,9,11,0.75)_100%)]" />
      </div>

      {/* Main Content Stage */}
      <div className="relative z-20 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-28 md:pt-36 pb-8 my-auto flex flex-col items-center text-center gap-6 sm:gap-7 lg:gap-8">
        {/* Verified Eyebrow Pill */}
        {/* <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/95 dark:bg-zinc-900/85 backdrop-blur-xl border border-zinc-200/90 dark:border-white/15 shadow-sm text-xs font-semibold tracking-wide text-zinc-800 dark:text-zinc-200"
        >
          <ShieldCheckIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{activeSlide.badgeText || "Verified Title Deeds & Direct Owner Viewings"}</span>
        </motion.div> */}

        {/* Headline & Subline */}
        <div className="space-y-3.5 sm:space-y-4 max-w-4xl mx-auto">
          <EditableElement
            targetId={`HeroSection.slide${current}.headline`}
            componentKey="HeroSection"
            elementKey="headline"
            label={`Slide ${current + 1} Headline`}
            type="text"
            defaultValue={activeSlide.headline}
          >
            {(val) => (
              <motion.h1
                key={`h1-${current}`}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: "easeOut" }}
                className="text-4xl sm:text-5xl md:text-6xl lg:text-[4.35rem] font-black tracking-tight leading-[1.05] text-zinc-950 dark:text-white drop-shadow-[0_1px_1px_rgba(255,255,255,0.6)] dark:drop-shadow-none"
              >
                {(val ?? activeSlide.headline)?.split("\n").map((line: string, i: number) => (
                  <span key={i} className="block">
                    {line}
                  </span>
                ))}
              </motion.h1>
            )}
          </EditableElement>

          <EditableElement
            targetId={`HeroSection.slide${current}.subline`}
            componentKey="HeroSection"
            elementKey="subline"
            label={`Slide ${current + 1} Subline`}
            type="textarea"
            defaultValue={activeSlide.subline}
          >
            {(val) => (
              <motion.p
                key={`p-${current}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1, duration: 0.55 }}
                className="text-base sm:text-lg md:text-xl text-zinc-700 dark:text-zinc-200 max-w-2xl mx-auto font-medium leading-relaxed"
              >
                {val ?? activeSlide.subline}
              </motion.p>
            )}
          </EditableElement>

          {/* Optional Slide CTA Action */}
          {/* {activeSlide.ctaText && activeSlide.ctaLink && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.18, duration: 0.45 }}
              className="pt-1"
            >
              <Link
                href={activeSlide.ctaLink}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold bg-zinc-900 dark:bg-white/10 text-white hover:bg-emerald-600 dark:hover:bg-emerald-500 dark:hover:text-zinc-950 border border-zinc-900 dark:border-white/15 transition-all shadow-sm"
              >
                <span>{activeSlide.ctaText}</span>
                <ArrowUpRightIcon className="w-4 h-4" />
              </Link>
            </motion.div>
          )} */}
        </div>

        {/* Light & Dark Mode Architectural Search Dock */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.6 }}
          className="w-full max-w-6xl mx-auto relative z-30"
        >
          {/* Quick Category Pills + Clear Filters */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
            {categories.length > 0 && (
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/95 dark:bg-zinc-900/90 backdrop-blur-xl border border-zinc-200/90 dark:border-white/15 shadow-sm overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(null);
                    setSelectedSubcategory(null);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 ${!selectedCategory
                      ? "bg-emerald-500 text-zinc-950 font-bold shadow-xs"
                      : "text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
                    }`}
                >
                  All Properties
                </button>
                {categories.slice(0, 4).map((cat) => {
                  const active = selectedCategory?.id === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setSelectedSubcategory(null);
                      }}
                      className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer shrink-0 ${active
                          ? "bg-emerald-500 text-zinc-950 font-bold shadow-xs"
                          : "text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
                        }`}
                    >
                      {cat.displayName}
                    </button>
                  );
                })}
              </div>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/90 dark:bg-zinc-900/90 text-rose-600 dark:text-rose-400 border border-zinc-200 dark:border-white/15 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
              >
                <XMarkIcon className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Main Frosted Search Form */}
          <form
            onSubmit={handleSearchSubmit}
            className="bg-white/95 dark:bg-zinc-900/90 backdrop-blur-2xl p-3 sm:p-3.5 rounded-2xl lg:rounded-full border border-zinc-200/90 dark:border-white/15 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.12)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.8)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 lg:gap-2 items-stretch text-zinc-900 dark:text-white transition-colors"
          >
            {/* 1. Location Field */}
            <div
              className={`sm:col-span-2 lg:col-span-3 relative ${isLocationDropdownOpen ? "z-50" : "z-20"
                }`}
              ref={locationRef}
            >
              <div className="relative flex items-center h-12 lg:h-14 bg-zinc-100/90 dark:bg-white/[0.06] hover:bg-zinc-100 dark:hover:bg-white/[0.10] focus-within:bg-white dark:focus-within:bg-zinc-950 rounded-xl lg:rounded-full border border-zinc-200/80 dark:border-white/10 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 transition-colors">
                <MapPinIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 ml-4 shrink-0" />
                <div className="flex flex-col flex-1 min-w-0 text-left px-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 leading-none pt-1">
                    Location
                  </span>
                  <input
                    type="text"
                    placeholder="Neighborhood or city"
                    aria-label="Location"
                    value={location}
                    onChange={(e) => {
                      setLocation(e.target.value);
                      setIsLocationDropdownOpen(true);
                    }}
                    onFocus={() => {
                      closeAllDropdowns();
                      setIsLocationDropdownOpen(true);
                    }}
                    className="w-full bg-transparent text-zinc-900 dark:text-white text-sm font-semibold outline-none placeholder:text-zinc-400 dark:placeholder:text-zinc-500 pt-0.5"
                  />
                </div>
                {location && (
                  <button
                    type="button"
                    aria-label="Clear location"
                    onClick={() => setLocation("")}
                    className="mr-3 p-1 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-white hover:bg-zinc-200 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <XMarkIcon className="w-4 h-4" />
                  </button>
                )}
              </div>

              <AnimatePresence>
                {isLocationDropdownOpen && filteredTrendingLocations.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: 0.16 }}
                    className="absolute top-[calc(100%+10px)] left-0 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/15 rounded-2xl overflow-y-auto max-h-64 shadow-2xl py-2 z-50 text-left"
                  >
                    <div className="px-4 py-1 text-[10px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                      Popular Areas
                    </div>
                    {filteredTrendingLocations.map((loc, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setLocation(loc.name);
                          setIsLocationDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm text-zinc-800 dark:text-zinc-100 hover:bg-emerald-500 hover:text-zinc-950 font-medium flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <span>{loc.name}</span>
                        <ArrowUpRightIcon className="w-3.5 h-3.5 opacity-60" />
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 2. Category Selector */}
            <div
              className={`sm:col-span-1 lg:col-span-2 relative ${isCategoryDropdownOpen ? "z-50" : "z-10"
                }`}
              ref={categoryRef}
            >
              <button
                type="button"
                aria-expanded={isCategoryDropdownOpen}
                onClick={() => {
                  const next = !isCategoryDropdownOpen;
                  closeAllDropdowns();
                  setIsCategoryDropdownOpen(next);
                }}
                className="w-full h-12 lg:h-14 bg-zinc-100/90 dark:bg-white/[0.06] hover:bg-zinc-100 dark:hover:bg-white/[0.10] rounded-xl lg:rounded-full border border-zinc-200/80 dark:border-white/10 focus:border-emerald-500 dark:focus:border-emerald-400 px-4 flex items-center justify-between gap-2 text-sm transition-colors outline-none cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0 text-left">
                  <BuildingOffice2Icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 leading-none">
                      Listing
                    </span>
                    <span className="truncate text-zinc-900 dark:text-zinc-100 font-semibold pt-0.5">
                      {selectedCategory?.displayName || "All Categories"}
                    </span>
                  </span>
                </span>
                <ChevronDownIcon
                  className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ${isCategoryDropdownOpen ? "rotate-180" : ""
                    }`}
                />
              </button>

              <AnimatePresence>
                {isCategoryDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: 0.16 }}
                    className="absolute top-[calc(100%+10px)] left-0 w-full min-w-[200px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/15 rounded-2xl overflow-y-auto max-h-64 shadow-2xl py-2 z-50 text-left"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(null);
                        setSelectedSubcategory(null);
                        setIsCategoryDropdownOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      All Categories
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setSelectedCategory(cat);
                          setSelectedSubcategory(null);
                          setIsCategoryDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm text-zinc-800 dark:text-zinc-100 hover:bg-emerald-500 hover:text-zinc-950 font-medium transition-colors cursor-pointer"
                      >
                        {cat.displayName}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 3. Subcategory / Property Type Selector */}
            <div
              className={`sm:col-span-1 lg:col-span-2 relative ${isSubcategoryDropdownOpen ? "z-50" : "z-10"
                }`}
              ref={subcategoryRef}
            >
              <button
                type="button"
                disabled={!selectedCategory || filteredSubcategories.length === 0}
                aria-expanded={isSubcategoryDropdownOpen}
                onClick={() => {
                  const next = !isSubcategoryDropdownOpen;
                  closeAllDropdowns();
                  setIsSubcategoryDropdownOpen(next);
                }}
                className={`w-full h-12 lg:h-14 bg-zinc-100/90 dark:bg-white/[0.06] rounded-xl lg:rounded-full border border-zinc-200/80 dark:border-white/10 px-4 flex items-center justify-between gap-2 text-sm transition-colors outline-none ${!selectedCategory || filteredSubcategories.length === 0
                    ? "opacity-50 cursor-not-allowed"
                    : "hover:bg-zinc-100 dark:hover:bg-white/[0.10] focus:border-emerald-500 dark:focus:border-emerald-400 cursor-pointer"
                  }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 text-left">
                  <HomeModernIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 leading-none">
                      Type
                    </span>
                    <span className="truncate text-zinc-900 dark:text-zinc-100 font-semibold pt-0.5">
                      {selectedSubcategory?.name || "Property Type"}
                    </span>
                  </span>
                </span>
                <ChevronDownIcon
                  className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ${isSubcategoryDropdownOpen ? "rotate-180" : ""
                    }`}
                />
              </button>

              <AnimatePresence>
                {isSubcategoryDropdownOpen && filteredSubcategories.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: 0.16 }}
                    className="absolute top-[calc(100%+10px)] left-0 w-full min-w-[200px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/15 rounded-2xl overflow-y-auto max-h-64 shadow-2xl py-2 z-50 text-left"
                  >
                    {filteredSubcategories.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setSelectedSubcategory(sub);
                          setIsSubcategoryDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm text-zinc-800 dark:text-zinc-100 hover:bg-emerald-500 hover:text-zinc-950 font-medium transition-colors cursor-pointer"
                      >
                        {sub.name}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 4. Budget Range with Quick Presets Popover */}
            <div
              ref={budgetRef}
              className={`sm:col-span-2 lg:col-span-3 relative ${isBudgetDropdownOpen ? "z-50" : "z-10"
                }`}
            >
              <div
                onFocus={() => {
                  closeAllDropdowns();
                  setIsBudgetDropdownOpen(true);
                }}
                className="flex items-center h-12 lg:h-14 bg-zinc-100/90 dark:bg-white/[0.06] focus-within:bg-white dark:focus-within:bg-zinc-950 rounded-xl lg:rounded-full border border-zinc-200/80 dark:border-white/10 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 px-4 transition-colors"
              >
                <BanknotesIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mr-2.5" />
                <div className="flex items-center flex-1 min-w-0">
                  <div className="w-1/2 min-w-0 text-left">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 leading-none">
                      Min Budget
                    </span>
                    <input
                      type="number"
                      min={0}
                      placeholder="Any"
                      aria-label="Minimum price"
                      value={minPrice}
                      onChange={(e) => setMinPrice(e.target.value)}
                      className="w-full bg-transparent text-zinc-900 dark:text-white text-sm font-semibold outline-none placeholder:text-zinc-400 dark:placeholder:text-zinc-500 pt-0.5"
                    />
                  </div>
                  <span className="text-zinc-300 dark:text-white/15 px-2 select-none text-lg font-light">
                    |
                  </span>
                  <div className="w-1/2 min-w-0 text-left">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 leading-none">
                      Max Budget
                    </span>
                    <input
                      type="number"
                      min={0}
                      placeholder="Any"
                      aria-label="Maximum price"
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      className="w-full bg-transparent text-zinc-900 dark:text-white text-sm font-semibold outline-none placeholder:text-zinc-400 dark:placeholder:text-zinc-500 pt-0.5"
                    />
                  </div>
                </div>
              </div>

              <AnimatePresence>
                {isBudgetDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: 0.16 }}
                    className="absolute top-[calc(100%+10px)] left-0 w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-white/15 rounded-2xl shadow-2xl p-3 z-50 text-left"
                  >
                    <p className="px-1 pb-2 text-[10px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                      Quick Ranges ({store?.currency || "KES"})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {budgetPresets.map((preset) => {
                        const isSelected = minPrice === preset.min && maxPrice === preset.max;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setMinPrice(preset.min);
                              setMaxPrice(preset.max);
                              setIsBudgetDropdownOpen(false);
                            }}
                            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${isSelected
                                ? "bg-emerald-500 text-zinc-950 font-bold"
                                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-emerald-500/20"
                              }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 5. Submit CTA */}
            <div className="sm:col-span-2 lg:col-span-2">
              <button
                type="submit"
                style={{ backgroundColor: primaryColor }}
                className="w-full h-12 lg:h-14 hover:brightness-105 active:scale-[0.99] text-zinc-950 font-extrabold text-sm rounded-xl lg:rounded-full flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
              >
                <MagnifyingGlassIcon className="w-4 h-4" />
                <EditableElement targetId="realestate.home.hero.searchButton" componentKey="HeroSection" elementKey="searchButton" label="Search Button Text" defaultValue="Explore" type="text">
              {(val) => <span>{val || "Explore"}</span>}
            </EditableElement>
              </button>
            </div>
          </form>

          {/* Trending Neighborhoods Bar */}
          {trendingLocations.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-zinc-700 dark:text-zinc-200 font-bold mr-1">
                Popular Areas:
              </span>
              {trendingLocations.slice(0, 6).map((loc) => (
                <button
                  key={loc.name}
                  type="button"
                  onClick={() => {
                    setLocation(loc.name);
                    closeAllDropdowns();
                    onSearch(buildFilters(loc.name));
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-zinc-900/80 hover:bg-emerald-500 dark:hover:bg-emerald-500 text-zinc-800 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-zinc-950 border border-zinc-200/90 dark:border-white/15 hover:border-emerald-400 backdrop-blur-md transition-all font-semibold shadow-2xs cursor-pointer"
                >
                  {loc.name}
                </button>
              ))}
            </div>
          )}
        </motion.div>
      </div>

      {/* Bottom Architectural Bar: Trust Highlights + Slide Controls */}
      <div className="relative z-20 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-6 pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-zinc-200/60 dark:border-white/10">
        {/* Compact Key Highlights */}
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-6 gap-y-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          <span className="inline-flex items-center gap-1.5">
            <CheckBadgeIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <EditableElement targetId="realestate.home.hero.highlight1" componentKey="HeroSection" elementKey="highlight1" label="Highlight 1" defaultValue="Viewings by appointment" type="text">
              {(val) => <span>{val || "Viewings by appointment"}</span>}
            </EditableElement>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <SparklesIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <EditableElement targetId="realestate.home.hero.highlight2" componentKey="HeroSection" elementKey="highlight2" label="Highlight 2" defaultValue="Inquire online any time" type="text">
              {(val) => <span>{val || "Inquire online any time"}</span>}
            </EditableElement>
          </span>
        </div>

        {/* Slide Progress & Controls */}
        {heroSlides.length > 1 && (
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-bold text-zinc-800 dark:text-zinc-200 tracking-wider">
                {String(current + 1).padStart(2, "0")}{" "}
                <span className="text-zinc-400 dark:text-zinc-500">
                  / {String(heroSlides.length).padStart(2, "0")}
                </span>
              </span>

              <div className="flex items-center gap-2" role="tablist" aria-label="Hero slides">
                {heroSlides.map((slide, idx) => {
                  const isActive = idx === current;
                  return (
                    <button
                      key={slide.id || idx}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`Show slide ${idx + 1}`}
                      onClick={() => setCurrent(idx)}
                      className={`relative h-1.5 rounded-full overflow-hidden transition-all duration-300 cursor-pointer ${isActive
                          ? "w-12 bg-zinc-300 dark:bg-white/25"
                          : "w-3 bg-zinc-300/80 dark:bg-white/30 hover:bg-zinc-400 dark:hover:bg-white/60"
                        }`}
                    >
                      {isActive && !isEditorMode && !isPaused && (
                        <motion.span
                          key={`progress-${current}`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: SLIDE_DURATION_MS / 1000, ease: "linear" }}
                          style={{ transformOrigin: "left" }}
                          className="absolute inset-0 bg-emerald-500 dark:bg-emerald-400"
                        />
                      )}
                      {isActive && (isEditorMode || isPaused) && (
                        <span className="absolute inset-0 bg-emerald-500 dark:bg-emerald-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous slide"
                className="p-2.5 rounded-full bg-white/95 dark:bg-zinc-900/85 hover:bg-emerald-500 dark:hover:bg-emerald-500 text-zinc-900 dark:text-white hover:text-zinc-950 dark:hover:text-zinc-950 border border-zinc-200/90 dark:border-white/15 hover:border-emerald-400 backdrop-blur-md transition-all active:scale-95 shadow-2xs cursor-pointer"
              >
                <ChevronLeftIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next slide"
                className="p-2.5 rounded-full bg-white/95 dark:bg-zinc-900/85 hover:bg-emerald-500 dark:hover:bg-emerald-500 text-zinc-900 dark:text-white hover:text-zinc-950 dark:hover:text-zinc-950 border border-zinc-200/90 dark:border-white/15 hover:border-emerald-400 backdrop-blur-md transition-all active:scale-95 shadow-2xs cursor-pointer"
              >
                <ChevronRightIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}