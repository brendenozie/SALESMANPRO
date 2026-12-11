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
  onRequestManagementQuote?: (propertyDetails: { location: string; propertyType: string }) => void;
  trendingLocations?: { name: string }[];
}

const defaultHeroSlides: HeroSlide[] = [
  {
    imageUrl: "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?q=80&w=2670&auto=format&fit=crop",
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
    imageUrl: "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?q=80&w=2670&auto=format&fit=crop",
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

export default function HeroSection({
  store,
  onSearch,
  onRequestManagementQuote,
  trendingLocations = defaultTrendingLocations,
}: HeroSectionProps) {
  const { isEditorMode, isPreviewMode } = useEditableContent();

  // --- Data Initialization ---
  const heroSlides = store?.heroSlides?.length ? store.heroSlides : defaultHeroSlides;
  const categories = (store?.StoreCategory ?? [])
    .filter((c) => c.visible ?? true)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const allSubcategories = categories.flatMap((cat) => cat.subcategories || []);

  // --- States ---
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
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
    if (isEditorMode && !isPreviewMode) return;
    timeoutRef.current = setTimeout(nextSlide, 7000);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [current, nextSlide, isEditorMode, isPreviewMode]);

  const intentTabs: { id: ListingIntent; label: string; subtitle: string }[] = [
    { id: "rent", label: "Rent a Property", subtitle: "Verified leases" },
    { id: "buy", label: "Buy Property", subtitle: "Managed estates" },
    { id: "manage", label: "List With Us", subtitle: "For landlords" },
  ];

  return (
    <section className="relative min-h-[92vh] w-full overflow-hidden bg-gray-950 flex flex-col justify-between pt-28 pb-10">
      {/* EDITOR SLIDE SWITCHER */}
      {isEditorMode && !isPreviewMode && heroSlides.length > 1 && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-stone-900/95 text-white px-3.5 py-1.5 rounded-full text-xs font-mono shadow-2xl border border-stone-700">
          <span className="text-stone-400">Edit Slide:</span>
          {heroSlides.map((_, idx) => (
            <button
              key={idx}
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

      {/* ANIMATED ARCHITECTURAL BACKGROUND */}
      <AnimatePresence initial={false} custom={direction}>
        <motion.div
          key={current}
          initial={{ opacity: 0, scale: 1.07 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.1, ease: "easeOut" }}
          className="absolute inset-0"
        >
          <EditableElement
            targetId={`home.hero-slider.slides.${current}.imageUrl`}
            componentKey="HeroSlider"
            elementKey="imageUrl"
            label="Slide Image"
            type="image"
            defaultValue={
              heroSlides[current].productImageUrl ||
              heroSlides[current].imageUrl ||
              "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?q=80&w=2670"
            }
          >
            {(resolvedSrc) => (
              <Image
                decoding="async"
                src={
                  resolvedSrc ||
                  heroSlides[current].productImageUrl ||
                  heroSlides[current].imageUrl ||
                  "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?q=80&w=2670"
                }
                alt="Managed Property Showcase"
                fill
                className="object-cover brightness-[0.52] saturate-[1.08]"
                priority
              />
            )}
          </EditableElement>
        </motion.div>
      </AnimatePresence>

      {/* LAYERED CINEMATIC VIGNETTE */}
      <div className="absolute inset-0 bg-gradient-to-r from-gray-950/90 via-gray-950/60 to-gray-950/30 z-10 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-gray-950 via-transparent to-gray-950/40 z-10 pointer-events-none" />

      {/* MAIN HERO CONTAINER */}
      <div className="relative z-20 max-w-7xl mx-auto w-full px-4 sm:px-6 my-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* LEFT COLUMN: VALUE PROPOSITION & HEADLINE */}
          <div className="lg:col-span-8 space-y-6 text-left">
            {/* CREDIBILITY PILL */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-xs font-semibold text-emerald-300"
            >
              <CheckBadgeIcon className="w-4 h-4 text-emerald-400" />
              <span>
                {heroSlides[current].badgeText ||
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
              defaultValue={heroSlides[current].headline || ""}
            >
              {(val) => (
                <motion.h1
                  key={`h1-${current}`}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6 }}
                  className="text-4xl sm:text-6xl lg:text-7xl font-black text-white leading-[1.06] tracking-tight"
                >
                  {(val || heroSlides[current].headline)
                    ?.split("\n")
                    .map((line: string, i: number) => (
                      <span
                        key={i}
                        className={`block ${i === 1
                            ? "text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 via-emerald-400 to-teal-200"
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
              defaultValue={heroSlides[current].subline || ""}
            >
              <motion.p
                key={`sub-${current}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="text-base sm:text-lg text-gray-300 max-w-2xl leading-relaxed font-normal"
              >
                {heroSlides[current].subline}
              </motion.p>
            </EditableElement>
          </div>

          {/* RIGHT COLUMN: FLOATING MANAGEMENT TRUST CARD (DESKTOP) */}
          <motion.div
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.35 }}
            className="hidden lg:block lg:col-span-4"
          >
            <div className="p-6 rounded-3xl bg-white/[0.07] border border-white/15 backdrop-blur-2xl shadow-2xl space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Managed Portfolio Live
                </span>
                <span className="flex items-center gap-1.5 text-xs text-gray-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Active Leasing
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-black/30 border border-white/10">
                  <p className="text-2xl font-black text-white">98.4%</p>
                  <p className="text-xs text-gray-400 mt-0.5">Occupancy Rate</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-black/30 border border-white/10">
                  <p className="text-2xl font-black text-emerald-400">&lt; 2 hrs</p>
                  <p className="text-xs text-gray-400 mt-0.5">Maintenance SLA</p>
                </div>
              </div>

              <div className="space-y-2.5 pt-1 text-xs text-gray-300">
                <div className="flex items-center gap-2.5">
                  <ShieldCheckIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Verified landlords & digital lease agreements</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <WrenchScrewdriverIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>In-house facility inspection & 24/7 dispatch</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveIntent("manage")}
                className="w-full py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold flex items-center justify-between transition-colors"
              >
                <span>Own property? Get a management proposal</span>
                <ArrowUpRightIcon className="w-4 h-4 text-emerald-400" />
              </button>
            </div>
          </motion.div>
        </div>

        {/* INTENT-SWITCHING PROPERTY SEARCH CONSOLE */}
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="mt-10 w-full"
        >
          {/* INTENT TABS */}
          <div className="inline-flex p-1.5 rounded-t-2xl bg-gray-950/80 backdrop-blur-xl border-t border-x border-white/15 gap-1">
            {intentTabs.map((tab) => {
              const isActive = activeIntent === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveIntent(tab.id)}
                  className={`px-4 sm:px-6 py-2.5 rounded-xl text-left transition-all ${isActive
                      ? "bg-emerald-500 text-gray-950 shadow-lg"
                      : "text-gray-300 hover:text-white hover:bg-white/5"
                    }`}
                >
                  <span className="block text-xs sm:text-sm font-extrabold leading-tight">
                    {tab.label}
                  </span>
                  <span
                    className={`hidden sm:block text-[11px] font-medium ${isActive ? "text-gray-900/80" : "text-gray-400"
                      }`}
                  >
                    {tab.subtitle}
                  </span>
                </button>
              );
            })}
          </div>

          {/* SEARCH BAR BODY */}
          <form
            onSubmit={handleSearchSubmit}
            className="bg-gray-950/85 backdrop-blur-2xl p-3 rounded-b-3xl rounded-tr-3xl border border-white/15 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.85)] grid grid-cols-1 md:grid-cols-12 gap-2.5"
          >
            {/* LOCATION INPUT */}
            <div className="md:col-span-3 relative" ref={locationRef}>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 px-3.5 pt-1.5">
                Neighborhood / Area
              </label>
              <div className="relative flex items-center">
                <MapPinIcon className="w-4 h-4 text-emerald-400 ml-3.5 shrink-0" />
                <input
                  type="text"
                  placeholder="e.g. Westlands, Kilimani..."
                  className="w-full bg-transparent text-white text-sm font-medium px-2.5 pb-2 pt-0.5 outline-none placeholder:text-gray-500"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    setIsLocationDropdownOpen(true);
                  }}
                  onFocus={() => setIsLocationDropdownOpen(true)}
                />
              </div>

              <AnimatePresence>
                {isLocationDropdownOpen && filteredTrendingLocations.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="absolute top-full left-0 w-full mt-2 bg-gray-900 border border-white/15 rounded-2xl overflow-hidden shadow-2xl z-50 py-1"
                  >
                    <p className="px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500">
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
                        className="w-full text-left px-3.5 py-2.5 text-sm text-gray-200 hover:bg-emerald-500 hover:text-gray-950 font-medium flex items-center gap-2 transition-colors"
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
              className="md:col-span-2 relative md:border-l md:border-white/10"
              ref={categoryRef}
            >
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 px-3.5 pt-1.5">
                Property Sector
              </label>
              <button
                type="button"
                onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
                className="w-full px-3.5 pb-2 pt-0.5 text-left flex items-center justify-between text-sm font-medium text-white"
              >
                <span className="truncate flex items-center gap-2">
                  <BuildingOffice2Icon className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{selectedCategory?.displayName || "All Sectors"}</span>
                </span>
                <ChevronDownIcon className="w-4 h-4 text-gray-400 shrink-0" />
              </button>

              <AnimatePresence>
                {isCategoryDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="absolute top-full left-0 w-56 mt-2 bg-gray-900 border border-white/15 rounded-2xl overflow-hidden shadow-2xl z-50 py-1"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(null);
                        setSelectedSubcategory(null);
                        setIsCategoryDropdownOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-gray-300 hover:bg-emerald-500 hover:text-gray-950 font-medium"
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
                        className="w-full text-left px-4 py-2.5 text-sm text-gray-200 hover:bg-emerald-500 hover:text-gray-950 font-medium"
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
              className="md:col-span-2 relative md:border-l md:border-white/10"
              ref={subcategoryRef}
            >
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 px-3.5 pt-1.5">
                Unit Type
              </label>
              <button
                type="button"
                disabled={!selectedCategory && filteredSubcategories.length === 0}
                onClick={() => setIsSubcategoryDropdownOpen(!isSubcategoryDropdownOpen)}
                className={`w-full px-3.5 pb-2 pt-0.5 text-left flex items-center justify-between text-sm font-medium text-white ${!selectedCategory && filteredSubcategories.length === 0 ? "opacity-50" : ""
                  }`}
              >
                <span className="truncate flex items-center gap-2">
                  <HomeModernIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{selectedSubcategory?.name || "Any Type"}</span>
                </span>
                <ChevronDownIcon className="w-4 h-4 text-gray-400 shrink-0" />
              </button>

              <AnimatePresence>
                {isSubcategoryDropdownOpen && filteredSubcategories.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="absolute top-full left-0 w-56 mt-2 bg-gray-900 border border-white/15 rounded-2xl overflow-hidden shadow-2xl z-50 py-1 max-h-64 overflow-y-auto"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubcategory(null);
                        setIsSubcategoryDropdownOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-gray-300 hover:bg-emerald-500 hover:text-gray-950 font-medium"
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
                        className="w-full text-left px-4 py-2.5 text-sm text-gray-200 hover:bg-emerald-500 hover:text-gray-950 font-medium"
                      >
                        {sub.name}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* BUDGET RANGE (OR UNIT COUNT FOR LANDLORDS) */}
            <div className="md:col-span-3 md:border-l md:border-white/10">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 px-3.5 pt-1.5">
                {activeIntent === "manage"
                  ? "Portfolio Size (Units)"
                  : activeIntent === "rent"
                    ? "Monthly Budget"
                    : "Price Range"}
              </label>
              <div className="flex items-center px-3.5 pb-2 pt-0.5">
                <CurrencyDollarIcon className="w-4 h-4 text-emerald-400 mr-2 shrink-0" />
                <input
                  type="number"
                  placeholder={activeIntent === "manage" ? "Min units" : "Min"}
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="w-full bg-transparent text-white outline-none text-sm font-medium placeholder:text-gray-500"
                />
                <span className="text-gray-600 mx-2">–</span>
                <input
                  type="number"
                  placeholder={activeIntent === "manage" ? "Max units" : "Max"}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-full bg-transparent text-white outline-none text-sm font-medium placeholder:text-gray-500"
                />
              </div>
            </div>

            {/* SUBMIT BUTTON */}
            <div className="md:col-span-2 flex items-stretch">
              <button
                type="submit"
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-gray-950 font-extrabold text-sm py-3.5 px-5 rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition-all cursor-pointer"
              >
                {activeIntent === "manage" ? (
                  <>
                    <SparklesIcon className="w-4 h-4" />
                    <span>Get Proposal</span>
                  </>
                ) : (
                  <>
                    <MagnifyingGlassIcon className="w-4 h-4" />
                    <span>Find Spaces</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* QUICK LOCATION CHIPS */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-gray-400 font-medium">Popular searches:</span>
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
                className="px-3 py-1 rounded-full bg-white/5 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/40 text-gray-300 hover:text-emerald-300 transition-colors"
              >
                {loc.name}
              </button>
            ))}
          </div>
        </motion.div>
      </div>

      {/* BOTTOM SLIDE CONTROLS & INDICATORS */}
      <div className="relative z-20 max-w-7xl mx-auto w-full px-4 sm:px-6 pt-8 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {heroSlides.map((_, i) => (
            <button
              key={i}
              aria-label={`Go to slide ${i + 1}`}
              onClick={() => {
                setDirection(i > current ? 1 : -1);
                setCurrent(i);
              }}
              className={`h-1.5 rounded-full transition-all duration-500 ${i === current ? "w-10 bg-emerald-400" : "w-2.5 bg-white/30 hover:bg-white/50"
                }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={prevSlide}
            aria-label="Previous Slide"
            className="p-2.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 text-white backdrop-blur-md transition-all"
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={nextSlide}
            aria-label="Next Slide"
            className="p-2.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 text-white backdrop-blur-md transition-all"
          >
            <ChevronRightIcon className="w-5 h-5" />
          </button>
        </div>
      </div>
    </section>
  );
}