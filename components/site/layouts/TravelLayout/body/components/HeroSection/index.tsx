"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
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
  date?: string; // Check-in date (YYYY-MM-DD)
  checkOutDate?: string; // Check-out date (YYYY-MM-DD)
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

interface DropdownPosition {
  top: number;
  left: number;
  width: number;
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

/* ---------------------------- Helpers ---------------------------------- */
function formatShortDate(iso?: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatDateRangeLabel(checkIn?: string, checkOut?: string): string {
  if (checkIn && checkOut) {
    return `${formatShortDate(checkIn)} – ${formatShortDate(checkOut)}`;
  }
  if (checkIn) {
    return `From ${formatShortDate(checkIn)}`;
  }
  if (checkOut) {
    return `Until ${formatShortDate(checkOut)}`;
  }
  return "Any dates";
}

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
  const [mounted, setMounted] = useState(false);
  const [currentSlide, setCurrentSlide] = useState<number>(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isDesktopDropdownOpen, setIsDesktopDropdownOpen] = useState(false);
  const [isSublineExpanded, setIsSublineExpanded] = useState(false);
  const [dropdownPos, setDropdownPos] = useState<DropdownPosition | null>(null);
  const [searchInput, setSearchInput] = useState(
    filters?.location || filters?.destination || ""
  );

  const slideTimerRef = useRef<number | null>(null);
  const desktopSearchRef = useRef<HTMLDivElement | null>(null);
  const desktopFormRef = useRef<HTMLFormElement | null>(null);
  const desktopDropdownRef = useRef<HTMLDivElement | null>(null);

  const todayISO = useMemo(() => new Date().toISOString().split("T")[0], []);
  const minCheckOutISO = filters.date || todayISO;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setIsSublineExpanded(false);
  }, [currentSlide]);

  useEffect(() => {
    if (!filters.location && !filters.destination) {
      setSearchInput("");
    }
  }, [filters.location, filters.destination]);

  // Anchor portaled dropdown directly under the desktop search pill bar
  const updateDropdownPosition = useCallback(() => {
    const el = desktopFormRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setDropdownPos({
      top: rect.bottom + 10,
      left: rect.left,
      width: rect.width,
    });
  }, []);

  useEffect(() => {
    if (!isDesktopDropdownOpen) return;
    updateDropdownPosition();

    window.addEventListener("resize", updateDropdownPosition);
    window.addEventListener("scroll", updateDropdownPosition, true);
    return () => {
      window.removeEventListener("resize", updateDropdownPosition);
      window.removeEventListener("scroll", updateDropdownPosition, true);
    };
  }, [isDesktopDropdownOpen, updateDropdownPosition]);

  // Close desktop dropdown on outside click (accounts for portaled dropdown)
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inBar = desktopSearchRef.current?.contains(target);
      const inDrop = desktopDropdownRef.current?.contains(target);
      if (!inBar && !inDrop) {
        setIsDesktopDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsSearchModalOpen(false);
        setIsDesktopDropdownOpen(false);
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        isSearchModalOpen ||
        isDesktopDropdownOpen
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        setCurrentSlide((s) => (s - 1 + heroSlides.length) % heroSlides.length);
      } else if (e.key === "ArrowRight") {
        setCurrentSlide((s) => (s + 1) % heroSlides.length);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [heroSlides.length, isSearchModalOpen, isDesktopDropdownOpen]);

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
    if (
      isEditorMode ||
      isPaused ||
      isSearchModalOpen ||
      isDesktopDropdownOpen
    ) {
      return;
    }
    if (slideTimerRef.current) window.clearTimeout(slideTimerRef.current);
    slideTimerRef.current = window.setTimeout(() => {
      setCurrentSlide((s) => (s + 1) % heroSlides.length);
    }, AUTO_ADVANCE_DELAY);
  }, [
    heroSlides.length,
    isEditorMode,
    isPaused,
    isSearchModalOpen,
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

  const handleCheckInChange = (nextCheckIn: string) => {
    const normalized = nextCheckIn || undefined;
    let nextCheckOut = filters.checkOutDate;
    if (normalized && nextCheckOut && nextCheckOut < normalized) {
      nextCheckOut = normalized;
    }
    setFilters({
      ...filters,
      date: normalized,
      checkOutDate: nextCheckOut,
    });
  };

  const handleCheckOutChange = (nextCheckOut: string) => {
    const normalized = nextCheckOut || undefined;
    if (normalized && filters.date && normalized < filters.date) {
      setFilters({
        ...filters,
        date: normalized,
        checkOutDate: normalized,
      });
      return;
    }
    setFilters({
      ...filters,
      checkOutDate: normalized,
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
    setIsSearchModalOpen(false);
    setIsDesktopDropdownOpen(false);
  };

  const activeFilterCount = [
    filters.location || filters.destination || searchInput.trim(),
    filters.date || filters.checkOutDate,
    filters.guests,
    filters.category,
  ].filter(Boolean).length;

  const activeSublineText =
    heroSlides[currentSlide]?.subline ||
    "Discover the world's most breathtaking hidden gems.";
  const isLongSubline = activeSublineText.length > 145;
  const dateRangeLabel = formatDateRangeLabel(
    filters.date,
    filters.checkOutDate
  );

  return (
    <section
      aria-label="Featured travel destinations"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative min-h-[640px] h-[100dvh] w-full overflow-hidden bg-slate-950 flex flex-col justify-between"
    >
      {/* Editor Mode Slide Switcher */}
      {isEditorMode && (
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-30 flex items-center gap-1.5 bg-slate-950/90 backdrop-blur-md p-1.5 rounded-xl border border-slate-800 shadow-xl">
          <span className="text-indigo-400 px-2 font-mono font-bold uppercase text-[10px] tracking-wider">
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
              className={`px-2.5 py-1 rounded-lg text-xs font-bold font-mono transition-colors ${
                currentSlide === idx
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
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
          initial={{ scale: 1.06, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.1, ease: "easeOut" }}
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
              className="h-full w-full object-cover brightness-[0.68]"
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
                heroSlides[currentSlide].productImageUrl ||
                heroSlides[currentSlide].imageUrl ||
                defaultHeroSlides[0].imageUrl!
              }
              className="w-full h-full"
            >
              {(val) => (
                <Image
                  src={
                    val ||
                    heroSlides[currentSlide].productImageUrl ||
                    heroSlides[currentSlide].imageUrl ||
                    defaultHeroSlides[0].imageUrl!
                  }
                  alt={heroSlides[currentSlide]?.headline || "Travel Hero"}
                  fill
                  sizes="100vw"
                  priority={currentSlide === 0}
                  className="object-cover brightness-[0.66]"
                />
              )}
            </EditableElement>
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-slate-950/30 to-slate-950/80" />
        </motion.div>
      </AnimatePresence>

      {/* Top Spacer for Navbars */}
      <div className="h-16 sm:h-20 shrink-0" />

      {/* 2. HERO CONTENT & SEARCH */}
      <div className="relative z-20 flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 text-center my-auto w-full max-w-6xl mx-auto">
        <motion.div
          key={`text-${currentSlide}`}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="max-w-4xl mx-auto"
        >
          {/* Eyebrow Pill */}
          <div className="inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-full bg-slate-950/70 backdrop-blur-md border border-white/20 mb-5">
            <SparklesIcon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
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
                <span className="text-white uppercase tracking-[0.2em] text-[11px] sm:text-xs font-semibold line-clamp-1">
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
              <h1
                className={`text-4xl sm:text-6xl md:text-7xl lg:text-[5.25rem] font-serif text-white mb-4 sm:mb-5 leading-[1.08] tracking-tight ${
                  isEditorMode ? "" : "line-clamp-2"
                }`}
              >
                {val}
              </h1>
            )}
          </EditableElement>

          {/* Subline */}
          <div className="max-w-2xl mx-auto mb-7 sm:mb-9">
            <EditableElement
              targetId={
                currentSlide === 0
                  ? "travel.home.hero.subline"
                  : `travel.home.hero.slide${currentSlide}.subline`
              }
              componentKey="TravelHero"
              elementKey="subline"
              label="Subline"
              defaultValue={activeSublineText}
            >
              {(val) => (
                <p
                  className={`text-sm sm:text-base md:text-lg text-slate-100/95 font-normal leading-relaxed ${
                    isEditorMode || isSublineExpanded ? "" : "line-clamp-3"
                  }`}
                >
                  {val}
                </p>
              )}
            </EditableElement>
            {!isEditorMode && isLongSubline && (
              <button
                type="button"
                onClick={() => setIsSublineExpanded((prev) => !prev)}
                className="mt-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200 underline underline-offset-4 cursor-pointer"
              >
                {isSublineExpanded ? "Show less" : "Read more"}
              </button>
            )}
          </div>
        </motion.div>

        {/* 3A. COMPACT PILL TRIGGER (Mobile & Tablet < lg) */}
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.4 }}
          onClick={() => setIsSearchModalOpen(true)}
          className="lg:hidden w-full max-w-xl bg-white dark:bg-slate-900 text-left rounded-full p-2 pl-4 flex items-center justify-between gap-3 shadow-2xl border border-slate-200 dark:border-slate-700 active:scale-[0.99] transition-transform cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <MapPinIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {searchInput || filters?.destination || "Where are you going?"}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {[
                  dateRangeLabel,
                  filters?.guests
                    ? `${filters.guests} ${filters.guests === 1 ? "guest" : "guests"}`
                    : "Add guests",
                  selectedCategory?.displayName,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeFilterCount > 0 && (
              <span className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                {activeFilterCount}
              </span>
            )}
            <span className="h-10 w-10 rounded-full bg-indigo-600 text-white flex items-center justify-center">
              <MagnifyingGlassIcon className="w-4 h-4 stroke-[2.5]" />
            </span>
          </div>
        </motion.button>

        {/* 3B. FULL INLINE BOOKING PILL BAR (Desktop >= lg) */}
        <motion.div
          ref={desktopSearchRef}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.45 }}
          className="hidden lg:block w-full max-w-5xl"
        >
          <form
            ref={desktopFormRef}
            onSubmit={handleSubmitSearch}
            className="bg-white dark:bg-slate-900 rounded-full p-2 pl-6 shadow-2xl border border-slate-200 dark:border-slate-800 flex items-center divide-x divide-slate-200 dark:divide-slate-800"
          >
            {/* Destination */}
            <div
              onClick={() => {
                updateDropdownPosition();
                setIsDesktopDropdownOpen(true);
              }}
              className="flex-[1.3] flex items-center gap-3 pr-4 py-1.5 cursor-text text-left min-w-0"
            >
              <MapPinIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="hero-where"
                  className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Destination
                </label>
                <input
                  id="hero-where"
                  type="text"
                  value={searchInput}
                  onFocus={() => {
                    updateDropdownPosition();
                    setIsDesktopDropdownOpen(true);
                  }}
                  onChange={(e) => {
                    handleInputChange(e.target.value);
                    updateDropdownPosition();
                    setIsDesktopDropdownOpen(true);
                  }}
                  placeholder="City, park, or coast..."
                  className="w-full bg-transparent text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none truncate"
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
                  className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <XMarkIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Check-in Date */}
            <div className="flex-[0.95] flex items-center gap-2.5 px-3.5 py-1.5 text-left min-w-0">
              <CalendarDaysIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="hero-checkin"
                  className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Check-in
                </label>
                <input
                  id="hero-checkin"
                  type="date"
                  min={todayISO}
                  value={filters.date || ""}
                  onChange={(e) => handleCheckInChange(e.target.value)}
                  className="w-full bg-transparent text-xs font-medium text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
            </div>

            {/* Check-out Date */}
            <div className="flex-[0.95] flex items-center gap-2.5 px-3.5 py-1.5 text-left min-w-0">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="hero-checkout"
                  className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Check-out
                </label>
                <input
                  id="hero-checkout"
                  type="date"
                  min={minCheckOutISO}
                  value={filters.checkOutDate || ""}
                  onChange={(e) => handleCheckOutChange(e.target.value)}
                  className="w-full bg-transparent text-xs font-medium text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
            </div>

            {/* Guests */}
            <div className="flex-[1.05] flex items-center justify-between gap-2 pl-3.5 pr-3 py-1.5 text-left">
              <div className="flex items-center gap-2 min-w-0">
                <UserGroupIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Travelers
                  </span>
                  <span className="text-xs font-medium text-slate-900 dark:text-white truncate block">
                    {filters.guests
                      ? `${filters.guests} ${filters.guests === 1 ? "Guest" : "Guests"}`
                      : "Any guests"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="Decrease guests"
                  disabled={!filters.guests}
                  onClick={() => updateGuests(-1)}
                  className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition cursor-pointer"
                >
                  <MinusIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Increase guests"
                  onClick={() => updateGuests(1)}
                  className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Search Button */}
            <div className="pl-3 border-l-0 shrink-0">
              <button
                type="submit"
                className="h-12 px-6 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <MagnifyingGlassIcon className="w-4 h-4 stroke-[2.5]" />
                <span>Search</span>
              </button>
            </div>
          </form>

          {/* Refined Category Pills Row */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {rawCategories.map((cat) => {
              const isSelected = filters.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategorySelect(cat.id)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-indigo-600 text-white border-indigo-600 font-semibold"
                      : "bg-slate-950/65 text-white/90 border-white/20 hover:bg-slate-950/85 hover:border-white/40"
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
                className="px-3 py-1.5 rounded-full text-xs font-medium text-indigo-300 hover:text-indigo-200 transition-colors cursor-pointer"
              >
                Reset ({activeFilterCount})
              </button>
            )}
          </div>
        </motion.div>
      </div>

      {/* 4. SLIDER CONTROLS (Bottom) */}
      <div className="relative z-20 w-full px-4 sm:px-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex items-center justify-between max-w-7xl mx-auto text-white">
        <div
          className="flex items-center gap-2"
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
              className="relative h-1.5 rounded-full bg-white/30 overflow-hidden transition-all duration-300 cursor-pointer"
              style={{ width: currentSlide === idx ? "2.75rem" : "0.75rem" }}
            >
              {currentSlide === idx && (
                <motion.div
                  key={`progress-${currentSlide}-${isPaused}`}
                  className="absolute inset-0 bg-indigo-400"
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

        <div className="flex items-center gap-2.5">
          <span className="hidden sm:inline text-xs font-mono text-white/75 mr-1">
            {String(currentSlide + 1).padStart(2, "0")} /{" "}
            {String(heroSlides.length).padStart(2, "0")}
          </span>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => changeSlide(-1)}
            className="p-2.5 rounded-full border border-white/25 bg-slate-950/40 hover:bg-indigo-600 hover:border-indigo-600 transition-colors cursor-pointer"
          >
            <ArrowLeftIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => changeSlide(1)}
            className="p-2.5 rounded-full border border-white/25 bg-slate-950/40 hover:bg-indigo-600 hover:border-indigo-600 transition-colors cursor-pointer"
          >
            <ArrowRightIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 5. PORTALED DESKTOP AUTOCOMPLETE DROPDOWN */}
      {mounted &&
        dropdownPos &&
        createPortal(
          <AnimatePresence>
            {isDesktopDropdownOpen && (
              <motion.div
                ref={desktopDropdownRef}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                style={{
                  top: `${dropdownPos.top}px`,
                  left: `${dropdownPos.left}px`,
                  width: `${dropdownPos.width}px`,
                }}
                className="fixed z-[9990] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 text-left grid grid-cols-12 gap-6 max-h-[65vh] overflow-y-auto"
              >
                <div className="col-span-7 border-r border-slate-100 dark:border-slate-800 pr-5">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {searchInput ? "Matching Places" : "Trending Destinations"}
                    </p>
                    <button
                      type="button"
                      aria-label="Close suggestions"
                      onClick={() => setIsDesktopDropdownOpen(false)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <XMarkIcon className="w-4 h-4" />
                    </button>
                  </div>

                  {filteredSuggestions.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2">
                      {filteredSuggestions.map((item, idx) => (
                        <button
                          key={`${item.slug}-${idx}`}
                          type="button"
                          onClick={() => handleSelectSuggestion(item)}
                          className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                            {item.type === "location" ? (
                              <MapPinIcon className="w-4 h-4" />
                            ) : (
                              <GlobeAmericasIcon className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-slate-500 capitalize">
                              {item.type}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500 py-4">
                      Press Search to look up &ldquo;{searchInput}&rdquo;
                    </p>
                  )}
                </div>

                <div className="col-span-5 flex flex-col justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">
                      Travel Style
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {rawCategories.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleCategorySelect(cat.id)}
                          className={`px-3.5 py-1.5 text-xs font-medium rounded-full border transition cursor-pointer ${
                            filters.category === cat.id
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                          }`}
                        >
                          {cat.displayName}
                        </button>
                      ))}
                    </div>

                    {selectedCategory?.subcategories &&
                      selectedCategory.subcategories.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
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
                                  className={`px-3 py-1 text-xs rounded-full transition cursor-pointer ${
                                    filters.subcategory === subKey
                                      ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 font-semibold"
                                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900"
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

                  <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Clear filters
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSubmitSearch()}
                      className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      Apply & Search
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* 6. PORTALED SEARCH MODAL */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {isSearchModalOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm"
                onClick={() => setIsSearchModalOpen(false)}
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Plan your trip"
                  initial={{ y: "100%", opacity: 0.9 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: "100%", opacity: 0.9 }}
                  transition={{ type: "spring", damping: 28, stiffness: 300 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90dvh]"
                >
                  {/* Header */}
                  <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      Plan your trip
                    </h2>
                    <button
                      type="button"
                      aria-label="Close search"
                      onClick={() => setIsSearchModalOpen(false)}
                      className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <XMarkIcon className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Body */}
                  <form
                    onSubmit={handleSubmitSearch}
                    className="flex-1 overflow-y-auto p-5 space-y-6"
                  >
                    {/* Where */}
                    <div>
                      <label
                        htmlFor="modal-hero-where"
                        className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                      >
                        Destination
                      </label>
                      <div className="relative">
                        <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                        <input
                          id="modal-hero-where"
                          type="text"
                          value={searchInput}
                          onChange={(e) => handleInputChange(e.target.value)}
                          placeholder="Where do you want to go?"
                          className="w-full pl-11 pr-9 py-3 bg-slate-100 dark:bg-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-600 outline-none"
                        />
                        {searchInput && (
                          <button
                            type="button"
                            onClick={() => handleInputChange("")}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                          >
                            <XMarkIcon className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {filteredSuggestions.length > 0 && (
                        <div className="mt-3">
                          <p className="text-[11px] font-semibold text-slate-400 uppercase mb-2">
                            Suggested Places
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {filteredSuggestions.map((item, idx) => (
                              <button
                                key={`${item.slug}-${idx}`}
                                type="button"
                                onClick={() => handleSelectSuggestion(item)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-950 transition cursor-pointer"
                              >
                                <MapPinIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                {item.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Check-in & Check-out Range */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="modal-hero-checkin"
                          className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                        >
                          Check-in
                        </label>
                        <div className="relative">
                          <CalendarDaysIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
                          <input
                            id="modal-hero-checkin"
                            type="date"
                            min={todayISO}
                            value={filters.date || ""}
                            onChange={(e) => handleCheckInChange(e.target.value)}
                            className="w-full pl-11 pr-3 py-3 bg-slate-100 dark:bg-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-600 outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="modal-hero-checkout"
                          className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                        >
                          Check-out
                        </label>
                        <div className="relative">
                          <CalendarDaysIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
                          <input
                            id="modal-hero-checkout"
                            type="date"
                            min={minCheckOutISO}
                            value={filters.checkOutDate || ""}
                            onChange={(e) =>
                              handleCheckOutChange(e.target.value)
                            }
                            className="w-full pl-11 pr-3 py-3 bg-slate-100 dark:bg-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-600 outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Travelers Stepper */}
                    <div>
                      <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Travelers
                      </span>
                      <div className="flex items-center justify-between px-4 py-3 bg-slate-100 dark:bg-slate-800 rounded-xl">
                        <span className="text-sm font-medium text-slate-900 dark:text-white">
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
                            className="w-8 h-8 rounded-full bg-white dark:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-slate-100 disabled:opacity-40 cursor-pointer"
                          >
                            <MinusIcon className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Increase guests"
                            onClick={() => updateGuests(1)}
                            className="w-8 h-8 rounded-full bg-white dark:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-slate-100 cursor-pointer"
                          >
                            <PlusIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Travel Style */}
                    <div>
                      <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Travel Style
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {rawCategories.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => handleCategorySelect(cat.id)}
                            className={`px-4 py-2 text-xs font-semibold rounded-full border transition cursor-pointer ${
                              filters.category === cat.id
                                ? "bg-indigo-600 text-white border-indigo-600"
                                : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            {cat.displayName}
                          </button>
                        ))}
                      </div>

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
                                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-full transition cursor-pointer ${
                                    filters.subcategory === subKey
                                      ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 font-semibold"
                                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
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

                    {/* Footer */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 pb-[env(safe-area-inset-bottom)]">
                      <button
                        type="button"
                        onClick={handleClearAll}
                        className="text-sm font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        Clear all
                      </button>
                      <button
                        type="submit"
                        className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-3.5 px-6 rounded-full font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
                      >
                        <MagnifyingGlassIcon className="w-4 h-4 stroke-[2.5]" />
                        Search Trips
                      </button>
                    </div>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </section>
  );
}