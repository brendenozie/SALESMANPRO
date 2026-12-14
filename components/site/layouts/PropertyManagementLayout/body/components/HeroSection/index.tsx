"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  MapPinIcon,
  CurrencyDollarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  BuildingOffice2Icon,
  HomeModernIcon,
  ShieldCheckIcon,
  WrenchScrewdriverIcon,
  SparklesIcon,
  ArrowUpRightIcon,
  SunIcon,
  MoonIcon,
  XMarkIcon,
  BuildingOfficeIcon,
} from "@heroicons/react/24/outline";
import { MagnifyingGlassIcon, CheckBadgeIcon } from "@heroicons/react/24/solid";
import Image from "next/image";
import { HeroSlide, IStoreCategory, ISubcategory, StoreForm } from "@/types/typings";
import { useEditableContent, EditableElement } from "@/contexts/EditableContentContext";

export type ListingIntent = "rent" | "buy" | "manage";

interface SearchFilters {
  intent?: ListingIntent;
  location: string;
  minPrice: string;
  maxPrice: string;
  category?: string;
  subcategory?: string;
}

interface HeroSectionProps {
  store?: StoreForm | null;
  onSearch: (filters: SearchFilters) => void;
  onRequestManagementQuote?: (propertyDetails: {
    location: string;
    propertyType: string;
    minUnits?: string;
    maxUnits?: string;
  }) => void;
  trendingLocations?: { name: string }[];
  /** Optional external theme control; if omitted, uses internal toggle + document class sync */
  theme?: "light" | "dark";
  onThemeToggle?: () => void;
  showThemeToggle?: boolean;
}

const defaultHeroSlides: HeroSlide[] = [
  {
    imageUrl:
      "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?q=80&w=2670&auto=format&fit=crop",
    headline: "Effortless Living.\nElevated Management.",
    subline:
      "Discover verified residential and commercial spaces backed by 24/7 digital property management, transparent leasing, and dedicated care.",
    id: "1",
    companyId: "",
    type: null,
    price: null,
    order: 0,
    ctaText: null,
    ctaLink: null,
    videoLink: null,
    badgeText: "Premier Residential & Commercial Portfolio",
    endsAt: null,
    iconKey: null,
    backgroundColor: null,
    textColor: null,
    productImageUrl: null,
  },
  {
    imageUrl:
      "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=2670&auto=format&fit=crop",
    headline: "Maximize Your\nProperty Yield.",
    subline:
      "Full-service tenant screening, automated rent collection, and proactive maintenance that protects your asset value year-round.",
    id: "2",
    companyId: "",
    type: null,
    price: null,
    order: 1,
    ctaText: null,
    ctaLink: null,
    videoLink: null,
    badgeText: "98.4% Average Portfolio Occupancy",
    endsAt: null,
    iconKey: null,
    backgroundColor: null,
    textColor: null,
    productImageUrl: null,
  },
];

const defaultTrendingLocations = [
  { name: "Westlands" },
  { name: "Kilimani" },
  { name: "Karen" },
  { name: "Upper Hill" },
  { name: "Kileleshwa" },
  { name: "Lavington" },
];

const SLIDE_DURATION_MS = 7000;

export default function HeroSection({
  store,
  onSearch,
  onRequestManagementQuote,
  trendingLocations = defaultTrendingLocations,
  theme: controlledTheme,
  onThemeToggle,
  showThemeToggle = true,
}: HeroSectionProps) {
  const { isEditorMode, isPreviewMode } = useEditableContent();

  // --- Theme State (Supports both Global Tailwind `dark` class & Controlled Props) ---
  const [internalDark, setInternalDark] = useState<boolean>(true);
  const isDark = controlledTheme ? controlledTheme === "dark" : internalDark;

  useEffect(() => {
    if (controlledTheme) return;
    // Detect system or existing document class on mount
    const root = document.documentElement;
    if (root.classList.contains("dark")) {
      setInternalDark(true);
    } else if (root.classList.contains("light")) {
      setInternalDark(false);
    }
  }, [controlledTheme]);

  const handleToggleTheme = () => {
    if (onThemeToggle) {
      onThemeToggle();
      return;
    }
    setInternalDark((prev) => {
      const next = !prev;
      const root = document.documentElement;
      root.classList.toggle("dark", next);
      root.classList.toggle("light", !next);
      return next;
    });
  };

  // --- Data Initialization ---
  const heroSlides = store?.heroSlides?.length ? store.heroSlides : defaultHeroSlides;
  const categories = (store?.StoreCategory ?? [])
    .filter((c) => c.visible ?? true)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const allSubcategories = categories.flatMap((cat) => cat.subcategories || []);

  // --- Component States ---
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [activeIntent, setActiveIntent] = useState<ListingIntent>("rent");

  const [location, setLocation] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<IStoreCategory | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<ISubcategory | null>(null);

  const [isLocationDropdownOpen, setIsLocationDropdownOpen] = useState(false);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [isSubcategoryDropdownOpen, setIsSubcategoryDropdownOpen] = useState(false);

  // --- Refs ---
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const locationRef = useRef<HTMLDivElement>(null);
  const categoryRef = useRef<HTMLDivElement>(null);
  const subcategoryRef = useRef<HTMLDivElement>(null);

  // --- Search & Lead Logic ---
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (activeIntent === "manage" && onRequestManagementQuote) {
      onRequestManagementQuote({
        location,
        propertyType: selectedCategory?.displayName || "Residential / Commercial",
        minUnits: minPrice,
        maxUnits: maxPrice,
      });
      return;
    }

    onSearch({
      intent: activeIntent,
      location,
      minPrice,
      maxPrice,
      category: selectedCategory?.categoryId || selectedCategory?.id,
      subcategory: selectedSubcategory?.slug || selectedSubcategory?.id,
    });
  };

  const filteredTrendingLocations = trendingLocations.filter((loc) =>
    loc.name.toLowerCase().includes(location.toLowerCase())
  );

  const filteredSubcategories = selectedCategory
    ? (selectedCategory.subcategories || []).filter((sub) => sub.visible ?? true)
    : allSubcategories.filter((sub) => sub.visible ?? true);

  // --- Carousel Navigation ---
  const nextSlide = useCallback(() => {
    setDirection(1);
    setCurrent((prev) => (prev + 1) % heroSlides.length);
  }, [heroSlides.length]);

  const prevSlide = useCallback(() => {
    setDirection(-1);
    setCurrent((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  }, [heroSlides.length]);

  // --- Outside Click Handling ---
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
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // --- Auto Advance ---
  useEffect(() => {
    if ((isEditorMode && !isPreviewMode) || isPaused || heroSlides.length <= 1) return;
    timeoutRef.current = setTimeout(nextSlide, SLIDE_DURATION_MS);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [current, nextSlide, isEditorMode, isPreviewMode, isPaused, heroSlides.length]);

  const intentTabs: { id: ListingIntent; label: string; subtitle: string }[] = [
    { id: "rent", label: "Rent a Property", subtitle: "Verified leases" },
    { id: "buy", label: "Buy Property", subtitle: "Managed estates" },
    { id: "manage", label: "List With Us", subtitle: "For landlords" },
  ];

  const activeSlide = heroSlides[current] || defaultHeroSlides[0];

  return (
    <section
      aria-label="Featured Properties & Search"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className={`${isDark ? "dark" : ""
        } relative min-h-[92vh] w-full overflow-hidden bg-stone-50 dark:bg-gray-950 text-slate-900 dark:text-white flex flex-col justify-between pt-24 sm:pt-28 pb-8 sm:pb-10 transition-colors duration-500`}
    >
      {/* EDITOR SLIDE SWITCHER */}
      {isEditorMode && !isPreviewMode && heroSlides.length > 1 && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-stone-900/95 text-white px-3.5 py-1.5 rounded-full text-xs font-mono shadow-2xl border border-stone-700">
          <span className="text-stone-400">Edit Slide:</span>
          {heroSlides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setCurrent(idx);
              }}
              className={`px-2.5 py-0.5 rounded-full transition-colors ${current === idx
                  ? "bg-emerald-500 text-gray-950 font-bold"
                  : "bg-stone-800 hover:bg-stone-700 text-stone-300"
                }`}
            >
              #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* THEME SWITCHER PILL (OPTIONAL / SELF-CONTAINED) */}
      {showThemeToggle && (
        <div className="relative z-30 max-w-7xl mx-auto w-full px-4 sm:px-6 flex justify-end mb-2 sm:mb-0">
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/80 dark:bg-gray-900/75 text-slate-700 dark:text-gray-200 border border-slate-200/80 dark:border-white/15 backdrop-blur-xl shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer"
          >
            {isDark ? (
              <>
                <SunIcon className="w-3.5 h-3.5 text-amber-400" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <MoonIcon className="w-3.5 h-3.5 text-emerald-600" />
                <span>Dark Mode</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* ANIMATED ARCHITECTURAL BACKGROUND */}
      <AnimatePresence initial={false} custom={direction}>
        <motion.div
          key={current}
          initial={{ opacity: 0, scale: 1.06 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 pointer-events-none"
        >
          <EditableElement
            targetId={`home.hero-slider.slides.${current}.imageUrl`}
            componentKey="HeroSlider"
            elementKey="imageUrl"
            label="Slide Image"
            type="image"
            defaultValue={
              activeSlide.productImageUrl ||
              activeSlide.imageUrl ||
              "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?q=80&w=2670"
            }
          >
            {(resolvedSrc) => (
              <Image
                decoding="async"
                src={
                  resolvedSrc ||
                  activeSlide.productImageUrl ||
                  activeSlide.imageUrl ||
                  "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?q=80&w=2670"
                }
                alt="Managed Property Showcase"
                fill
                className="object-cover brightness-[0.88] dark:brightness-[0.5] saturate-[1.06] transition-all duration-700"
                priority
              />
            )}
          </EditableElement>
        </motion.div>
      </AnimatePresence>

      {/* ADAPTIVE LAYERED VIGNETTE (LIGHT & DARK MODE) */}
      <div className="absolute inset-0 z-10 pointer-events-none bg-gradient-to-r from-stone-50/95 via-stone-50/80 to-stone-50/35 dark:from-gray-950/95 dark:via-gray-950/70 dark:to-gray-950/30 transition-colors duration-500" />
      <div className="absolute inset-0 z-10 pointer-events-none bg-gradient-to-t from-stone-50 via-transparent to-stone-50/60 dark:from-gray-950 dark:via-transparent dark:to-gray-950/50 transition-colors duration-500" />

      {/* MAIN HERO CONTAINER */}
      <div className="relative z-20 max-w-7xl mx-auto w-full px-4 sm:px-6 my-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* LEFT COLUMN: VALUE PROPOSITION & HEADLINE */}
          <div className="lg:col-span-8 space-y-5 sm:space-y-6 text-left">
            {/* CREDIBILITY PILL */}
            <motion.div
              key={`badge-${current}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 dark:bg-white/10 border border-emerald-600/20 dark:border-white/15 backdrop-blur-md text-xs font-semibold text-emerald-800 dark:text-emerald-300 shadow-xs"
            >
              <CheckBadgeIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="line-clamp-1">
                {activeSlide.badgeText ||
                  "Full-Service Residential & Commercial Property Management"}
              </span>
            </motion.div>

            {/* HEADLINE */}
            <EditableElement
              targetId={`home.hero-slider.slides.${current}.headline`}
              componentKey="HeroSlider"
              elementKey="headline"
              label="Slide Headline"
              type="multiline"
              defaultValue={activeSlide.headline || ""}
            >
              {(val) => (
                <motion.h1
                  key={`h1-${current}`}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="text-4xl sm:text-6xl lg:text-[4.25rem] font-black text-slate-900 dark:text-white leading-[1.06] tracking-tight"
                >
                  {(val || activeSlide.headline)?.split("\n").map((line: string, i: number) => (
                    <span
                      key={i}
                      className={`block ${i === 1
                          ? "text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-500 dark:from-emerald-300 dark:via-emerald-400 dark:to-teal-200"
                          : ""
                        }`}
                    >
                      {line}
                    </span>
                  ))}
                </motion.h1>
              )}
            </EditableElement>

            {/* SUBLINE */}
            <EditableElement
              targetId={`home.hero-slider.slides.${current}.subline`}
              componentKey="HeroSlider"
              elementKey="subline"
              label="Slide Subtitle"
              type="multiline"
              defaultValue={activeSlide.subline || ""}
            >
              <motion.p
                key={`sub-${current}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15, duration: 0.5 }}
                className="text-base sm:text-lg text-slate-600 dark:text-gray-300 max-w-2xl leading-relaxed font-normal"
              >
                {activeSlide.subline}
              </motion.p>
            </EditableElement>

            {/* MOBILE & TABLET COMPACT TRUST METRICS STRIP */}
            <div className="flex lg:hidden flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 backdrop-blur-md">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  98.4% Occupancy
                </span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 backdrop-blur-md">
                <WrenchScrewdriverIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  &lt; 2hr Maintenance SLA
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: FLOATING MANAGEMENT TRUST CARD (DESKTOP) */}
          <motion.div
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="hidden lg:block lg:col-span-4"
          >
            <div className="p-6 rounded-3xl bg-white/85 dark:bg-white/[0.07] border border-slate-200/90 dark:border-white/15 backdrop-blur-2xl shadow-[0_20px_50px_-15px_rgba(15,23,42,0.12)] dark:shadow-2xl space-y-5 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Managed Portfolio Live
                </span>
                <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-gray-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                  Active Leasing
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-100/90 dark:bg-black/30 border border-slate-200/70 dark:border-white/10">
                  <p className="text-2xl font-black text-slate-900 dark:text-white">98.4%</p>
                  <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                    Occupancy Rate
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-100/90 dark:bg-black/30 border border-slate-200/70 dark:border-white/10">
                  <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    &lt; 2 hrs
                  </p>
                  <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                    Maintenance SLA
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-1 text-xs text-slate-600 dark:text-gray-300">
                <div className="flex items-center gap-2.5">
                  <ShieldCheckIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Verified landlords & digital lease agreements</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <WrenchScrewdriverIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>In-house facility inspection & 24/7 dispatch</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveIntent("manage")}
                className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white/10 dark:hover:bg-white/15 border border-slate-900/10 dark:border-white/15 text-white text-xs font-bold flex items-center justify-between transition-all group cursor-pointer"
              >
                <span>Own property? Get a management proposal</span>
                <ArrowUpRightIcon className="w-4 h-4 text-emerald-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </button>
            </div>
          </motion.div>
        </div>

        {/* INTENT-SWITCHING PROPERTY SEARCH CONSOLE */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.6 }}
          className="mt-8 sm:mt-10 w-full"
        >
          {/* SCROLLABLE MOBILE-FRIENDLY INTENT TABS WITH SPRING INDICATOR */}
          <div className="flex overflow-x-auto no-scrollbar max-w-full">
            <div
              role="tablist"
              aria-label="Property Search Intent"
              className="inline-flex p-1.5 rounded-t-2xl bg-white/90 dark:bg-gray-950/85 backdrop-blur-xl border-t border-x border-slate-200/90 dark:border-white/15 gap-1 shrink-0"
            >
              {intentTabs.map((tab) => {
                const isActive = activeIntent === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={isActive}
                    type="button"
                    onClick={() => setActiveIntent(tab.id)}
                    className={`relative px-4 sm:px-6 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${isActive
                        ? "text-white dark:text-gray-950"
                        : "text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="activeIntentPill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-emerald-600 dark:bg-emerald-500 shadow-md"
                      />
                    )}
                    <span className="relative z-10 block text-xs sm:text-sm font-extrabold leading-tight whitespace-nowrap">
                      {tab.label}
                    </span>
                    <span
                      className={`relative z-10 hidden sm:block text-[11px] font-medium ${isActive
                          ? "text-emerald-50 dark:text-gray-900/80"
                          : "text-slate-400 dark:text-gray-400"
                        }`}
                    >
                      {tab.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* SEARCH BAR BODY */}
          <form
            onSubmit={handleSearchSubmit}
            className="bg-white/95 dark:bg-gray-950/90 backdrop-blur-2xl p-3 sm:p-3.5 rounded-b-3xl rounded-tr-3xl border border-slate-200/90 dark:border-white/15 shadow-[0_25px_60px_-15px_rgba(15,23,42,0.16)] dark:shadow-[0_25px_70px_-15px_rgba(0,0,0,0.85)] grid grid-cols-1 md:grid-cols-12 gap-2.5 transition-colors"
          >
            {/* LOCATION INPUT */}
            <div
              className="md:col-span-3 relative rounded-2xl md:rounded-none bg-slate-100/70 md:bg-transparent dark:bg-white/[0.04] md:dark:bg-transparent p-1 md:p-0"
              ref={locationRef}
            >
              <label
                htmlFor="hero-location-input"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400 px-3.5 pt-1.5"
              >
                Neighborhood / Area
              </label>
              <div className="relative flex items-center">
                <MapPinIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 ml-3.5 shrink-0" />
                <input
                  id="hero-location-input"
                  type="text"
                  placeholder="e.g. Westlands, Kilimani..."
                  className="w-full bg-transparent text-slate-900 dark:text-white text-sm font-semibold px-2.5 pb-2 pt-0.5 outline-none placeholder:text-slate-400 dark:placeholder:text-gray-500"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    setIsLocationDropdownOpen(true);
                  }}
                  onFocus={() => setIsLocationDropdownOpen(true)}
                />
                {location && (
                  <button
                    type="button"
                    aria-label="Clear location"
                    onClick={() => setLocation("")}
                    className="mr-2.5 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
                  >
                    <XMarkIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <AnimatePresence>
                {isLocationDropdownOpen && filteredTrendingLocations.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="absolute top-full left-0 w-full mt-2 bg-white dark:bg-gray-900 border border-slate-200 dark:border-white/15 rounded-2xl overflow-hidden shadow-2xl z-50 py-1.5"
                  >
                    <p className="px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-gray-500">
                      Popular Managed Zones
                    </p>
                    {filteredTrendingLocations.map((loc, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setLocation(loc.name);
                          setIsLocationDropdownOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-sm text-slate-700 dark:text-gray-200 hover:bg-emerald-600 dark:hover:bg-emerald-500 hover:text-white dark:hover:text-gray-950 font-medium flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <MapPinIcon className="w-4 h-4 opacity-70" />
                        <span>{loc.name}</span>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* PROPERTY CATEGORY */}
            <div
              className="md:col-span-2 relative rounded-2xl md:rounded-none bg-slate-100/70 md:bg-transparent dark:bg-white/[0.04] md:dark:bg-transparent p-1 md:p-0 md:border-l md:border-slate-200 md:dark:border-white/10"
              ref={categoryRef}
            >
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400 px-3.5 pt-1.5">
                Property Sector
              </label>
              <button
                type="button"
                aria-expanded={isCategoryDropdownOpen}
                onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
                className="w-full px-3.5 pb-2 pt-0.5 text-left flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-white cursor-pointer"
              >
                <span className="truncate flex items-center gap-2">
                  <BuildingOffice2Icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{selectedCategory?.displayName || "All Sectors"}</span>
                </span>
                <ChevronDownIcon
                  className={`w-4 h-4 text-slate-400 dark:text-gray-400 shrink-0 transition-transform duration-200 ${isCategoryDropdownOpen ? "rotate-180" : ""
                    }`}
                />
              </button>

              <AnimatePresence>
                {isCategoryDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="absolute top-full left-0 w-full md:w-56 mt-2 bg-white dark:bg-gray-900 border border-slate-200 dark:border-white/15 rounded-2xl overflow-hidden shadow-2xl z-50 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(null);
                        setSelectedSubcategory(null);
                        setIsCategoryDropdownOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-slate-600 dark:text-gray-300 hover:bg-emerald-600 dark:hover:bg-emerald-500 hover:text-white dark:hover:text-gray-950 font-medium transition-colors cursor-pointer"
                    >
                      All Sectors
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
                        className="w-full text-left px-4 py-2.5 text-sm text-slate-700 dark:text-gray-200 hover:bg-emerald-600 dark:hover:bg-emerald-500 hover:text-white dark:hover:text-gray-950 font-medium transition-colors cursor-pointer"
                      >
                        {cat.displayName}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* UNIT TYPE / SUBCATEGORY */}
            <div
              className="md:col-span-2 relative rounded-2xl md:rounded-none bg-slate-100/70 md:bg-transparent dark:bg-white/[0.04] md:dark:bg-transparent p-1 md:p-0 md:border-l md:border-slate-200 md:dark:border-white/10"
              ref={subcategoryRef}
            >
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400 px-3.5 pt-1.5">
                Unit Type
              </label>
              <button
                type="button"
                aria-expanded={isSubcategoryDropdownOpen}
                disabled={!selectedCategory && filteredSubcategories.length === 0}
                onClick={() => setIsSubcategoryDropdownOpen(!isSubcategoryDropdownOpen)}
                className={`w-full px-3.5 pb-2 pt-0.5 text-left flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-white cursor-pointer ${!selectedCategory && filteredSubcategories.length === 0
                    ? "opacity-50 cursor-not-allowed"
                    : ""
                  }`}
              >
                <span className="truncate flex items-center gap-2">
                  <HomeModernIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{selectedSubcategory?.name || "Any Type"}</span>
                </span>
                <ChevronDownIcon
                  className={`w-4 h-4 text-slate-400 dark:text-gray-400 shrink-0 transition-transform duration-200 ${isSubcategoryDropdownOpen ? "rotate-180" : ""
                    }`}
                />
              </button>

              <AnimatePresence>
                {isSubcategoryDropdownOpen && filteredSubcategories.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="absolute top-full left-0 w-full md:w-56 mt-2 bg-white dark:bg-gray-900 border border-slate-200 dark:border-white/15 rounded-2xl overflow-hidden shadow-2xl z-50 py-1.5 max-h-64 overflow-y-auto"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubcategory(null);
                        setIsSubcategoryDropdownOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-slate-600 dark:text-gray-300 hover:bg-emerald-600 dark:hover:bg-emerald-500 hover:text-white dark:hover:text-gray-950 font-medium transition-colors cursor-pointer"
                    >
                      Any Type
                    </button>
                    {filteredSubcategories.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setSelectedSubcategory(sub);
                          setIsSubcategoryDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm text-slate-700 dark:text-gray-200 hover:bg-emerald-600 dark:hover:bg-emerald-500 hover:text-white dark:hover:text-gray-950 font-medium transition-colors cursor-pointer"
                      >
                        {sub.name}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* BUDGET RANGE (OR UNIT COUNT FOR LANDLORDS) */}
            <div className="md:col-span-3 rounded-2xl md:rounded-none bg-slate-100/70 md:bg-transparent dark:bg-white/[0.04] md:dark:bg-transparent p-1 md:p-0 md:border-l md:border-slate-200 md:dark:border-white/10">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400 px-3.5 pt-1.5">
                {activeIntent === "manage"
                  ? "Portfolio Size (Units)"
                  : activeIntent === "rent"
                    ? "Monthly Budget"
                    : "Price Range"}
              </label>
              <div className="flex items-center px-3.5 pb-2 pt-0.5">
                {activeIntent === "manage" ? (
                  <BuildingOfficeIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mr-2 shrink-0" />
                ) : (
                  <CurrencyDollarIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mr-2 shrink-0" />
                )}
                <input
                  type="number"
                  min="0"
                  aria-label={activeIntent === "manage" ? "Minimum units" : "Minimum price"}
                  placeholder={activeIntent === "manage" ? "Min units" : "Min"}
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="w-full bg-transparent text-slate-900 dark:text-white outline-none text-sm font-semibold placeholder:text-slate-400 dark:placeholder:text-gray-500"
                />
                <span className="text-slate-300 dark:text-gray-600 mx-2">–</span>
                <input
                  type="number"
                  min="0"
                  aria-label={activeIntent === "manage" ? "Maximum units" : "Maximum price"}
                  placeholder={activeIntent === "manage" ? "Max units" : "Max"}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-full bg-transparent text-slate-900 dark:text-white outline-none text-sm font-semibold placeholder:text-slate-400 dark:placeholder:text-gray-500"
                />
              </div>
            </div>

            {/* SUBMIT BUTTON */}
            <div className="md:col-span-2 flex items-stretch pt-1 md:pt-0">
              <button
                type="submit"
                className="w-full bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-gray-950 font-extrabold text-sm py-3.5 px-5 rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 dark:shadow-emerald-500/25 active:scale-[0.99] transition-all cursor-pointer"
              >
                {activeIntent === "manage" ? (
                  <>
                    <SparklesIcon className="w-4 h-4 shrink-0" />
                    <span>Get Proposal</span>
                  </>
                ) : (
                  <>
                    <MagnifyingGlassIcon className="w-4 h-4 shrink-0" />
                    <span>Find Spaces</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* QUICK LOCATION CHIPS */}
          <div className="mt-3.5 flex items-center gap-2 text-xs overflow-x-auto no-scrollbar pb-1">
            <span className="text-slate-500 dark:text-gray-400 font-semibold shrink-0">
              Popular zones:
            </span>
            {trendingLocations.slice(0, 5).map((loc) => (
              <button
                key={loc.name}
                type="button"
                onClick={() => {
                  setLocation(loc.name);
                  onSearch({
                    intent: activeIntent,
                    location: loc.name,
                    minPrice,
                    maxPrice,
                    category: selectedCategory?.categoryId || selectedCategory?.id,
                    subcategory: selectedSubcategory?.slug || selectedSubcategory?.id,
                  });
                }}
                className="px-3 py-1.5 rounded-full bg-white/80 dark:bg-white/5 hover:bg-emerald-600 dark:hover:bg-emerald-500/20 border border-slate-200/80 dark:border-white/10 hover:border-emerald-600 dark:hover:border-emerald-400/40 text-slate-700 dark:text-gray-300 hover:text-white dark:hover:text-emerald-300 font-medium shrink-0 transition-all cursor-pointer"
              >
                {loc.name}
              </button>
            ))}
          </div>
        </motion.div>
      </div>

      {/* BOTTOM SLIDE CONTROLS & PROGRESS INDICATORS */}
      <div className="relative z-20 max-w-7xl mx-auto w-full px-4 sm:px-6 pt-6 sm:pt-8 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {heroSlides.map((_, i) => {
            const isCurrent = i === current;
            return (
              <button
                key={i}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                onClick={() => {
                  setDirection(i > current ? 1 : -1);
                  setCurrent(i);
                }}
                className={`relative h-1.5 rounded-full overflow-hidden transition-all duration-500 cursor-pointer ${isCurrent
                    ? "w-12 bg-slate-300 dark:bg-white/25"
                    : "w-2.5 bg-slate-300/80 dark:bg-white/30 hover:bg-slate-400 dark:hover:bg-white/50"
                  }`}
              >
                {isCurrent && (
                  <motion.span
                    key={`progress-${current}-${isPaused}`}
                    initial={{ width: "0%" }}
                    animate={{ width: isPaused ? "45%" : "100%" }}
                    transition={{
                      duration: isPaused ? 0.3 : SLIDE_DURATION_MS / 1000,
                      ease: "linear",
                    }}
                    className="absolute inset-y-0 left-0 bg-emerald-600 dark:bg-emerald-400 rounded-full"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={prevSlide}
            aria-label="Previous Slide"
            className="p-2.5 rounded-full border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 hover:bg-white dark:hover:bg-white/15 text-slate-800 dark:text-white backdrop-blur-md shadow-xs transition-all cursor-pointer"
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={nextSlide}
            aria-label="Next Slide"
            className="p-2.5 rounded-full border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 hover:bg-white dark:hover:bg-white/15 text-slate-800 dark:text-white backdrop-blur-md shadow-xs transition-all cursor-pointer"
          >
            <ChevronRightIcon className="w-5 h-5" />
          </button>
        </div>
      </div>
    </section>
  );
}