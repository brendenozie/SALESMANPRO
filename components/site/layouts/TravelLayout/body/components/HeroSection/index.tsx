"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import {
  MapPinIcon,
  CalendarDaysIcon,
  UserGroupIcon,
  MagnifyingGlassIcon,
  ArrowRightIcon,
  ArrowLeftIcon,
  XMarkIcon,
  GlobeAmericasIcon,
  SparklesIcon,
  PlusIcon,
  MinusIcon,
  ChevronRightIcon,
} from "@heroicons/react/24/outline";
import {
  HeroSlide,
  IStoreCategory,
  StoreForm,
} from "@/types/typings";
import {
  useEditableContent,
  EditableElement,
} from "@/contexts/EditableContentContext";

/* ----------------------------- Types ----------------------------------- */
export interface SearchFilters {
  location?: string;
  destination?: string;
  category?: string;
  subcategory?: string;
  date?: string;
  guests?: number;
}

interface TrendingLocation {
  name: string;
  slug: string;
  image?: string;
}

interface SuggestionItem {
  name: string;
  slug: string;
  type: "location" | "destination";
  image?: string;
}

interface Props {
  storeFormData?: StoreForm | null;
  onSearch: (filters: SearchFilters) => void;
  filters: SearchFilters;
  setFilters: (filters: SearchFilters) => void;
  trendingLocations: TrendingLocation[];
}

/* ----------------------------- Constants ----------------------------------- */
const curatedCategoriesFallback: Partial<IStoreCategory>[] = [
  {
    id: "adventure",
    displayName: "Adventure",
    subcategories: [
      { id: "hiking", name: "Hiking", slug: "hiking" },
      { id: "safari", name: "Safari", slug: "safari" },
    ],
  },
  {
    id: "relax",
    displayName: "Relaxation",
    subcategories: [
      { id: "beach", name: "Beach", slug: "beach" },
      { id: "spa", name: "Spa", slug: "spa" },
    ],
  },
];

const defaultHeroSlides: HeroSlide[] = [
  {
    id: "1",
    type: "image",
    imageUrl:
      "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=2621&auto=format&fit=crop",
    productImageUrl:
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=2670&auto=format&fit=crop",
    headline: "Wanderlust Awaits",
    subline: "Discover the world's most breathtaking hidden gems.",
    companyId: "",
    ctaText: null,
    ctaLink: null,
    videoLink: null,
    badgeText: null,
    price: null,
    endsAt: null,
    order: 0,
    iconKey: null,
    backgroundColor: null,
    textColor: null,
  },
  {
    id: "2",
    type: "image",
    imageUrl:
      "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?q=80&w=2670&auto=format&fit=crop",
    productImageUrl:
      "https://images.unsplash.com/photo-1500534623283-312aade485b7?q=80&w=2670&auto=format&fit=crop",
    headline: "Escape the Ordinary",
    subline: "Curated experiences for the modern explorer.",
    companyId: "",
    ctaText: null,
    ctaLink: null,
    videoLink: null,
    badgeText: null,
    price: null,
    endsAt: null,
    order: 0,
    iconKey: null,
    backgroundColor: null,
    textColor: null,
  },
];

const AUTO_ADVANCE_DELAY = 8000;

/* ---------------------------- Component ------------------------------- */
export default function HeroSection({
  storeFormData,
  onSearch,
  filters,
  setFilters,
  trendingLocations = [],
}: Props) {
  const heroSlides =
    storeFormData?.heroSlides && storeFormData.heroSlides.length > 0
      ? storeFormData.heroSlides.map((h, idx) => ({ ...h, id: h.id ?? idx }))
      : defaultHeroSlides;

  const { destinations = [] } = storeFormData || {};
  const { isEditorMode } = useEditableContent();

  // State
  const [currentSlide, setCurrentSlide] = useState<number>(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [isDesktopDropdownOpen, setIsDesktopDropdownOpen] = useState(false);
  const [searchInput, setSearchInput] = useState(
    filters?.location || filters?.destination || ""
  );

  const slideTimerRef = useRef<number | null>(null);
  const desktopSearchRef = useRef<HTMLDivElement | null>(null);

  const todayISO = useMemo(() => new Date().toISOString().split("T")[0], []);

  // Sync external filter resets back to searchInput
  useEffect(() => {
    if (!filters.location && !filters.destination) {
      setSearchInput("");
    }
  }, [filters.location, filters.destination]);

  // Close desktop dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        desktopSearchRef.current &&
        !desktopSearchRef.current.contains(e.target as Node)
      ) {
        setIsDesktopDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Keyboard shortcuts (Escape to close modals/dropdowns, Left/Right for slides)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMobileModalOpen(false);
        setIsDesktopDropdownOpen(false);
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || isMobileModalOpen) return;

      if (e.key === "ArrowLeft") {
        setCurrentSlide((s) => (s - 1 + heroSlides.length) % heroSlides.length);
      } else if (e.key === "ArrowRight") {
        setCurrentSlide((s) => (s + 1) % heroSlides.length);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [heroSlides.length, isMobileModalOpen]);

  // Categories & Subcategories
  const rawCategories = useMemo(() => {
    const storeCats = (storeFormData as any)?.StoreCategory;
    if (Array.isArray(storeCats) && storeCats.length > 0) {
      return storeCats.map((c: any) => ({
        ...c,
        subcategories: c.subcategories ?? c.Subcategory ?? [],
      })) as IStoreCategory[];
    }
    return curatedCategoriesFallback as IStoreCategory[];
  }, [storeFormData]);

  const selectedCategory = useMemo(
    () => rawCategories.find((c) => c.id === filters?.category),
    [filters?.category, rawCategories]
  );

  const selectedSubcategory = useMemo(
    () =>
      selectedCategory?.subcategories?.find(
        (sub: any) =>
          sub.id === filters?.subcategory || sub.slug === filters?.subcategory
      ),
    [selectedCategory, filters?.subcategory]
  );

  // Filter Suggestions
  const filteredSuggestions: SuggestionItem[] = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    const locs: SuggestionItem[] = trendingLocations.map((l) => ({
      name: l.name,
      slug: l.slug,
      image: l.image,
      type: "location",
    }));
    const dests: SuggestionItem[] = destinations.map((d: any) => ({
      name: d.name,
      slug: d.slug,
      image: d.image,
      type: "destination",
    }));

    const combined = [...locs, ...dests];
    if (!q) return combined.slice(0, 6);

    return combined
      .filter((item) => item.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [trendingLocations, destinations, searchInput]);

  // Slider Timer
  const resetSlideTimer = useCallback(() => {
    if (isEditorMode || isPaused || isMobileModalOpen || isDesktopDropdownOpen)
      return;
    if (slideTimerRef.current) window.clearTimeout(slideTimerRef.current);
    slideTimerRef.current = window.setTimeout(() => {
      setCurrentSlide((s) => (s + 1) % heroSlides.length);
    }, AUTO_ADVANCE_DELAY);
  }, [
    heroSlides.length,
    isEditorMode,
    isPaused,
    isMobileModalOpen,
    isDesktopDropdownOpen,
  ]);

  useEffect(() => {
    resetSlideTimer();
    return () => {
      if (slideTimerRef.current) window.clearTimeout(slideTimerRef.current);
    };
  }, [currentSlide, resetSlideTimer]);

  const changeSlide = (direction: number) => {
    setCurrentSlide(
      (s) => (s + direction + heroSlides.length) % heroSlides.length
    );
  };

  // Search & Filter Handlers
  const handleInputChange = (val: string) => {
    setSearchInput(val);
    setFilters({
      ...filters,
      location: val.trim() || undefined,
      destination: undefined,
    });
  };

  const handleSelectSuggestion = (item: SuggestionItem) => {
    if (item.type === "location") {
      setFilters({ ...filters, location: item.slug, destination: undefined });
    } else {
      setFilters({ ...filters, destination: item.slug, location: undefined });
    }
    setSearchInput(item.name);
    setIsDesktopDropdownOpen(false);
  };

  const handleCategorySelect = (catId: string) => {
    setFilters({
      ...filters,
      category: catId === filters.category ? undefined : catId,
      subcategory: undefined,
    });
  };

  const handleSubcategorySelect = (subSlug: string) => {
    setFilters({
      ...filters,
      subcategory: subSlug === filters.subcategory ? undefined : subSlug,
    });
  };

  const updateGuests = (delta: number) => {
    const current = filters.guests || 0;
    const next = Math.max(0, Math.min(30, current + delta));
    setFilters({ ...filters, guests: next === 0 ? undefined : next });
  };

  const handleClearAll = () => {
    setFilters({});
    setSearchInput("");
  };

  const handleSubmitSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const finalFilters: SearchFilters = {
      ...filters,
      ...(searchInput.trim() && !filters.destination
        ? { location: filters.location || searchInput.trim() }
        : {}),
    };
    onSearch(finalFilters);
    setIsMobileModalOpen(false);
    setIsDesktopDropdownOpen(false);
  };

  const activeFilterCount = [
    filters.location || filters.destination || searchInput.trim(),
    filters.date,
    filters.guests,
    filters.category,
  ].filter(Boolean).length;

  return (
    <section
      aria-label="Featured travel destinations"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative min-h-[620px] h-[100dvh] w-full overflow-hidden bg-neutral-950 flex flex-col justify-between"
    >
      {/* Editor Mode Slide Switcher */}
      {isEditorMode && (
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-40 flex items-center gap-1.5 bg-neutral-950/90 backdrop-blur-md p-1.5 rounded-xl border border-rose-500/30 shadow-xl">
          <span className="text-rose-400 px-2 font-mono font-bold uppercase text-[10px] tracking-wider">
            Edit Slide:
          </span>
          {heroSlides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setCurrentSlide(idx);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold font-mono transition-all ${currentSlide === idx
                  ? "bg-rose-600 text-white"
                  : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
                }`}
            >
              #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* 1. IMMERSIVE BACKGROUND SLIDER */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentSlide}
          className="absolute inset-0 z-0"
          initial={{ scale: 1.07, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, ease: "easeOut" }}
        >
          {heroSlides[currentSlide]?.type === "video" ? (
            <video
              src={
                storeFormData?.videoUrl ||
                "https://www.w3schools.com/html/mov_bbb.mp4"
              }
              autoPlay
              muted
              loop
              playsInline
              className="h-full w-full object-cover brightness-[0.7]"
            />
          ) : (
            <EditableElement
              targetId={
                currentSlide === 0
                  ? "travel.home.hero.imageUrl"
                  : `travel.home.hero.slide${currentSlide}.imageUrl`
              }
              componentKey="TravelHero"
              elementKey="imageUrl"
              label={`Slide ${currentSlide + 1} Image URL`}
              type="image"
              defaultValue={
                heroSlides[currentSlide].imageUrl ||
                heroSlides[currentSlide].productImageUrl ||
                defaultHeroSlides[0].imageUrl!
              }
              className="w-full h-full"
            >
              {(val) => (
                <Image
                  src={
                    val ||
                    heroSlides[currentSlide].imageUrl ||
                    heroSlides[currentSlide].productImageUrl ||
                    defaultHeroSlides[0].imageUrl!
                  }
                  alt={heroSlides[currentSlide]?.headline || "Travel Hero"}
                  fill
                  sizes="100vw"
                  priority={currentSlide === 0}
                  className="object-cover brightness-[0.68]"
                />
              )}
            </EditableElement>
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/25 to-black/75" />
        </motion.div>
      </AnimatePresence>

      {/* Top Spacer for Navbars */}
      <div className="h-16 sm:h-20 shrink-0" />

      {/* 2. HERO CONTENT & SEARCH */}
      <div className="relative z-20 flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 text-center my-auto w-full max-w-6xl mx-auto">
        <motion.div
          key={`text-${currentSlide}`}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.1 }}
          className="max-w-4xl mx-auto"
        >
          {/* Eyebrow Badge */}
          <div className="inline-flex items-center justify-center gap-2.5 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 mb-5">
            <SparklesIcon className="w-3.5 h-3.5 text-amber-300" />
            <EditableElement
              targetId={
                currentSlide === 0
                  ? "travel.home.hero.badgeText"
                  : `travel.home.hero.slide${currentSlide}.badgeText`
              }
              componentKey="TravelHero"
              elementKey="badgeText"
              label="Badge Text"
              defaultValue="Explore The World"
              inline
            >
              {(val) => (
                <span className="text-white/95 uppercase tracking-[0.2em] text-[11px] sm:text-xs font-semibold">
                  {val}
                </span>
              )}
            </EditableElement>
          </div>

          {/* Headline */}
          <EditableElement
            targetId={
              currentSlide === 0
                ? "travel.home.hero.headline"
                : `travel.home.hero.slide${currentSlide}.headline`
            }
            componentKey="TravelHero"
            elementKey="headline"
            label="Headline"
            defaultValue={
              heroSlides[currentSlide]?.headline || "Wanderlust Awaits"
            }
          >
            {(val) => (
              <h1 className="text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-serif text-white mb-4 sm:mb-6 drop-shadow-xl leading-[1.08] tracking-tight">
                {val}
              </h1>
            )}
          </EditableElement>

          {/* Subline */}
          <EditableElement
            targetId={
              currentSlide === 0
                ? "travel.home.hero.subline"
                : `travel.home.hero.slide${currentSlide}.subline`
            }
            componentKey="TravelHero"
            elementKey="subline"
            label="Subline"
            defaultValue={
              heroSlides[currentSlide]?.subline ||
              "Discover the world's most breathtaking hidden gems."
            }
          >
            {(val) => (
              <p className="text-base sm:text-lg md:text-xl text-gray-200/95 max-w-2xl mx-auto font-light leading-relaxed mb-7 sm:mb-9">
                {val}
              </p>
            )}
          </EditableElement>
        </motion.div>

        {/* 3A. MOBILE SEARCH TRIGGER PILL (< md) */}
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.4 }}
          onClick={() => setIsMobileModalOpen(true)}
          className="md:hidden w-full max-w-md bg-white dark:bg-neutral-900 text-left rounded-2xl p-3 flex items-center gap-3 shadow-2xl border border-white/20 active:scale-[0.99] transition-transform"
        >
          <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <MagnifyingGlassIcon className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
              {searchInput || filters?.destination || "Where are you going?"}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
              {[
                filters?.date || "Anytime",
                filters?.guests
                  ? `${filters.guests} ${filters.guests === 1 ? "guest" : "guests"}`
                  : "Add guests",
                selectedCategory?.displayName,
              ]
                .filter(Boolean)
                .join(" • ")}
            </p>
          </div>
          {activeFilterCount > 0 && (
            <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">
              {activeFilterCount}
            </span>
          )}
        </motion.button>

        {/* 3B. DESKTOP INLINE SEGMENTED SEARCH BAR (>= md) */}
        <motion.div
          ref={desktopSearchRef}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.5 }}
          className="hidden md:block w-full max-w-4xl relative"
        >
          <form
            onSubmit={handleSubmitSearch}
            className="bg-white dark:bg-neutral-900 rounded-2xl lg:rounded-full p-2 shadow-2xl border border-white/20 dark:border-neutral-800 grid grid-cols-12 items-center gap-1"
          >
            {/* Destination Input */}
            <div
              onClick={() => setIsDesktopDropdownOpen(true)}
              className="col-span-4 flex items-center gap-3 px-5 py-2.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition-colors cursor-text text-left"
            >
              <MapPinIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div className="w-full min-w-0">
                <label
                  htmlFor="desktop-hero-where"
                  className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
                >
                  Where
                </label>
                <input
                  id="desktop-hero-where"
                  type="text"
                  value={searchInput}
                  onFocus={() => setIsDesktopDropdownOpen(true)}
                  onChange={(e) => {
                    handleInputChange(e.target.value);
                    setIsDesktopDropdownOpen(true);
                  }}
                  placeholder="Search destinations..."
                  className="w-full bg-transparent text-sm font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none truncate"
                />
              </div>
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear destination"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleInputChange("");
                  }}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  <XMarkIcon className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Date Input */}
            <div className="col-span-3 flex items-center gap-3 px-4 py-2.5 border-l border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 rounded-full transition-colors text-left">
              <CalendarDaysIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div className="w-full min-w-0">
                <label
                  htmlFor="desktop-hero-date"
                  className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
                >
                  When
                </label>
                <input
                  id="desktop-hero-date"
                  type="date"
                  min={todayISO}
                  value={filters.date || ""}
                  onChange={(e) =>
                    setFilters({ ...filters, date: e.target.value || undefined })
                  }
                  className="w-full bg-transparent text-sm font-medium text-neutral-900 dark:text-white focus:outline-none"
                />
              </div>
            </div>

            {/* Guests Stepper */}
            <div className="col-span-3 flex items-center justify-between gap-2 px-4 py-2.5 border-l border-neutral-200 dark:border-neutral-800 text-left">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserGroupIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Guests
                  </span>
                  <span className="text-sm font-medium text-neutral-900 dark:text-white">
                    {filters.guests
                      ? `${filters.guests} ${filters.guests === 1 ? "Guest" : "Guests"}`
                      : "Add guests"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Decrease guests"
                  disabled={!filters.guests}
                  onClick={() => updateGuests(-1)}
                  className="w-7 h-7 rounded-full border border-neutral-300 dark:border-neutral-700 flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 transition"
                >
                  <MinusIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Increase guests"
                  onClick={() => updateGuests(1)}
                  className="w-7 h-7 rounded-full border border-neutral-300 dark:border-neutral-700 flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Submit CTA */}
            <div className="col-span-2 flex justify-end pr-1">
              <button
                type="submit"
                className="w-full h-12 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 px-4"
              >
                <MagnifyingGlassIcon className="w-4 h-4 stroke-[2.5]" />
                <span>Explore</span>
              </button>
            </div>
          </form>

          {/* Quick Category Pills Below Search Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {rawCategories.map((cat) => {
              const isSelected = filters.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategorySelect(cat.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium backdrop-blur-md border transition-all ${isSelected
                      ? "bg-white text-neutral-900 border-white shadow-md"
                      : "bg-black/35 text-white/90 border-white/20 hover:bg-black/55"
                    }`}
                >
                  {cat.displayName}
                </button>
              );
            })}
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="px-3 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white underline underline-offset-2"
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Desktop Autocomplete & Subcategory Popover */}
          <AnimatePresence>
            {isDesktopDropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.18 }}
                className="absolute left-0 right-0 mt-3 bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl border border-neutral-200 dark:border-neutral-800 p-5 text-left z-40 grid grid-cols-12 gap-6"
              >
                {/* Left: Suggestions */}
                <div className="col-span-7 border-r border-neutral-100 dark:border-neutral-800 pr-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-3">
                    {searchInput ? "Matching Places" : "Trending Destinations"}
                  </p>
                  {filteredSuggestions.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2">
                      {filteredSuggestions.map((item, idx) => (
                        <button
                          key={`${item.slug}-${idx}`}
                          type="button"
                          onClick={() => handleSelectSuggestion(item)}
                          className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 transition text-left"
                        >
                          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                            {item.type === "location" ? (
                              <MapPinIcon className="w-4 h-4" />
                            ) : (
                              <GlobeAmericasIcon className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-neutral-500 capitalize">
                              {item.type}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-neutral-500 py-4">
                      Press Explore to search for &ldquo;{searchInput}&rdquo;
                    </p>
                  )}
                </div>

                {/* Right: Travel Style & Subcategories */}
                <div className="col-span-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-3">
                    Travel Style
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {rawCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleCategorySelect(cat.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition ${filters.category === cat.id
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:border-indigo-400"
                          }`}
                      >
                        {cat.displayName}
                      </button>
                    ))}
                  </div>

                  {selectedCategory?.subcategories &&
                    selectedCategory.subcategories.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-neutral-100 dark:border-neutral-800">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
                          {selectedCategory.displayName} Experiences
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {selectedCategory.subcategories.map((sub: any) => {
                            const subKey = sub.slug || sub.id;
                            return (
                              <button
                                key={subKey}
                                type="button"
                                onClick={() => handleSubcategorySelect(subKey)}
                                className={`px-2.5 py-1 text-xs rounded-md transition ${filters.subcategory === subKey
                                    ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200 font-semibold"
                                    : "bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900"
                                  }`}
                              >
                                {sub.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* 4. SLIDER CONTROLS (Bottom) */}
      <div className="relative z-20 w-full px-4 sm:px-8 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex items-center justify-between max-w-7xl mx-auto text-white">
        {/* Progress Indicators */}
        <div
          className="flex items-center gap-2.5"
          role="tablist"
          aria-label="Slide indicators"
        >
          {heroSlides.map((slide, idx) => (
            <button
              key={slide.id ?? idx}
              type="button"
              role="tab"
              aria-selected={currentSlide === idx}
              aria-label={`Go to slide ${idx + 1}`}
              onClick={() => setCurrentSlide(idx)}
              className="relative h-1.5 rounded-full bg-white/30 overflow-hidden transition-all duration-300"
              style={{ width: currentSlide === idx ? "2.75rem" : "0.85rem" }}
            >
              {currentSlide === idx && (
                <motion.div
                  key={`progress-${currentSlide}-${isPaused}`}
                  className="absolute inset-0 bg-white"
                  initial={{ width: "0%" }}
                  animate={{ width: isPaused ? "35%" : "100%" }}
                  transition={{
                    duration: isPaused ? 0.3 : AUTO_ADVANCE_DELAY / 1000,
                    ease: "linear",
                  }}
                />
              )}
            </button>
          ))}
        </div>

        {/* Slide Counter + Prev/Next Buttons */}
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs font-mono text-white/70 mr-1">
            {String(currentSlide + 1).padStart(2, "0")} /{" "}
            {String(heroSlides.length).padStart(2, "0")}
          </span>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => changeSlide(-1)}
            className="p-2.5 sm:p-3 rounded-full border border-white/25 bg-black/20 backdrop-blur-sm hover:bg-white hover:text-neutral-900 transition-all"
          >
            <ArrowLeftIcon className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => changeSlide(1)}
            className="p-2.5 sm:p-3 rounded-full border border-white/25 bg-black/20 backdrop-blur-sm hover:bg-white hover:text-neutral-900 transition-all"
          >
            <ArrowRightIcon className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </div>

      {/* 5. MOBILE SEARCH MODAL (Bottom Sheet on Small Screens) */}
      <AnimatePresence>
        {isMobileModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
            onClick={() => setIsMobileModalOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Plan your trip"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-white dark:bg-neutral-900 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between shrink-0">
                <h2 className="text-lg font-bold text-neutral-900 dark:text-white">
                  Plan your trip
                </h2>
                <button
                  type="button"
                  aria-label="Close search"
                  onClick={() => setIsMobileModalOpen(false)}
                  className="p-2 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Body */}
              <form
                onSubmit={handleSubmitSearch}
                className="flex-1 overflow-y-auto p-5 space-y-6"
              >
                {/* Where */}
                <div>
                  <label
                    htmlFor="mobile-hero-where"
                    className="block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-1.5"
                  >
                    Destination
                  </label>
                  <div className="relative">
                    <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-400" />
                    <input
                      id="mobile-hero-where"
                      type="text"
                      value={searchInput}
                      onChange={(e) => handleInputChange(e.target.value)}
                      placeholder="Where do you want to go?"
                      className="w-full pl-11 pr-9 py-3 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-sm text-neutral-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => handleInputChange("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400"
                      >
                        <XMarkIcon className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Quick Suggestions */}
                  {filteredSuggestions.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      <p className="text-[11px] font-semibold text-neutral-400 uppercase">
                        Suggested
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {filteredSuggestions.map((item, idx) => (
                          <button
                            key={`${item.slug}-${idx}`}
                            type="button"
                            onClick={() => handleSelectSuggestion(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 hover:bg-indigo-50 dark:hover:bg-indigo-950"
                          >
                            <MapPinIcon className="w-3.5 h-3.5 text-indigo-500" />
                            {item.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* When & Guests */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="mobile-hero-date"
                      className="block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-1.5"
                    >
                      Date
                    </label>
                    <div className="relative">
                      <CalendarDaysIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-400 pointer-events-none" />
                      <input
                        id="mobile-hero-date"
                        type="date"
                        min={todayISO}
                        value={filters.date || ""}
                        onChange={(e) =>
                          setFilters({
                            ...filters,
                            date: e.target.value || undefined,
                          })
                        }
                        className="w-full pl-11 pr-3 py-3 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-sm text-neutral-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                      Guests
                    </span>
                    <div className="flex items-center justify-between px-3.5 py-2.5 bg-neutral-100 dark:bg-neutral-800 rounded-xl">
                      <span className="text-sm font-medium text-neutral-900 dark:text-white">
                        {filters.guests
                          ? `${filters.guests} ${filters.guests === 1 ? "Guest" : "Guests"}`
                          : "Any"}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label="Decrease guests"
                          disabled={!filters.guests}
                          onClick={() => updateGuests(-1)}
                          className="w-8 h-8 rounded-lg bg-white dark:bg-neutral-700 flex items-center justify-center disabled:opacity-40"
                        >
                          <MinusIcon className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Increase guests"
                          onClick={() => updateGuests(1)}
                          className="w-8 h-8 rounded-lg bg-white dark:bg-neutral-700 flex items-center justify-center"
                        >
                          <PlusIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Travel Style */}
                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">
                    Travel Style
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {rawCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleCategorySelect(cat.id)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition ${filters.category === cat.id
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700"
                          }`}
                      >
                        {cat.displayName}
                      </button>
                    ))}
                  </div>

                  {/* Subcategories */}
                  {selectedCategory?.subcategories &&
                    selectedCategory.subcategories.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {selectedCategory.subcategories.map((sub: any) => {
                          const subKey = sub.slug || sub.id;
                          return (
                            <button
                              key={subKey}
                              type="button"
                              onClick={() => handleSubcategorySelect(subKey)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg transition ${filters.subcategory === subKey
                                  ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200 font-semibold"
                                  : "bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400"
                                }`}
                            >
                              <ChevronRightIcon className="w-3 h-3" />
                              {sub.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                </div>

                {/* Active Filter Summary */}
                {(selectedCategory || selectedSubcategory) && (
                  <div className="p-3.5 bg-indigo-50 dark:bg-indigo-950/50 rounded-xl flex items-center justify-between text-xs">
                    <span className="text-indigo-900 dark:text-indigo-200 font-medium">
                      Style:{" "}
                      <strong>
                        {selectedCategory?.displayName}
                        {selectedSubcategory
                          ? ` / ${selectedSubcategory.name}`
                          : ""}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFilters({
                          ...filters,
                          category: undefined,
                          subcategory: undefined,
                        })
                      }
                      className="text-indigo-600 dark:text-indigo-400 font-semibold"
                    >
                      Clear
                    </button>
                  </div>
                )}

                {/* Footer Actions */}
                <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-4 pb-[env(safe-area-inset-bottom)]">
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-sm font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                  >
                    Clear all
                  </button>
                  <button
                    type="submit"
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-3.5 px-6 rounded-xl font-bold text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.98] transition"
                  >
                    <MagnifyingGlassIcon className="w-4 h-4 stroke-[2.5]" />
                    Search Trips
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}