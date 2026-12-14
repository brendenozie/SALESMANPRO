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
} from "@heroicons/react/24/outline";
import { MagnifyingGlassIcon } from "@heroicons/react/24/solid";
import Image from "next/image";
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
    ctaText: null,
    ctaLink: null,
    videoLink: null,
    badgeText: null,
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
    order: 0,
    ctaText: null,
    ctaLink: null,
    videoLink: null,
    badgeText: null,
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

const SLIDE_DURATION_MS = 8000;

export default function HeroSection({
  store,
  onSearch,
  trendingLocations = defaultTrendingLocations,
}: HeroSectionProps) {
  const heroSlides = store?.heroSlides?.length ? store.heroSlides : defaultHeroSlides;
  const categories = (store?.StoreCategory ?? [])
    .filter((c) => c.visible ?? true)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const [current, setCurrent] = useState(0);
  const [location, setLocation] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<IStoreCategory | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<ISubcategory | null>(null);

  const [isLocationDropdownOpen, setIsLocationDropdownOpen] = useState(false);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [isSubcategoryDropdownOpen, setIsSubcategoryDropdownOpen] = useState(false);

  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const locationRef = useRef<HTMLDivElement>(null);
  const categoryRef = useRef<HTMLDivElement>(null);
  const subcategoryRef = useRef<HTMLDivElement>(null);

  const { isEditorMode } = useEditableContent();
  const activeSlide = heroSlides[current] || heroSlides[0];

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
    setIsLocationDropdownOpen(false);
    setIsCategoryDropdownOpen(false);
    setIsSubcategoryDropdownOpen(false);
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

  useEffect(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (isEditorMode || heroSlides.length <= 1) return;
    timeoutRef.current = setTimeout(nextSlide, SLIDE_DURATION_MS);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [current, nextSlide, isEditorMode, heroSlides.length]);

  const currentImageSrc =
    activeSlide.productImageUrl ||
    activeSlide.imageUrl ||
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=2070";

  return (
    <section className="relative min-h-[100dvh] lg:h-[100dvh] lg:min-h-[760px] w-full flex flex-col justify-between bg-gray-100 dark:bg-gray-950 text-white overflow-visible transition-colors">
      {/* Editor Mode Slide Switcher */}
      {isEditorMode && (
        <div className="absolute top-24 right-4 sm:right-6 z-40 flex items-center gap-1.5 bg-white/95 dark:bg-gray-950/95 backdrop-blur-md p-1.5 rounded-xl border border-emerald-500/40 shadow-xl">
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
              className={`px-3 py-1 rounded-lg text-xs font-bold font-mono transition-colors ${
                current === idx
                  ? "bg-emerald-500 text-gray-950"
                  : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
              }`}
            >
              #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* Cinematic Architectural Backdrop */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <AnimatePresence initial={false} mode="sync">
          <motion.div
            key={current}
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.35, ease: [0.22, 1, 0.36, 1] }}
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
                  className="object-cover brightness-[0.68] dark:brightness-[0.60] contrast-[1.04] saturate-[1.06]"
                  priority
                />
              )}
            </EditableElement>
          </motion.div>
        </AnimatePresence>

        {/* Directional Vignette & Depth Overlays */}
        <div className="absolute inset-0 bg-gradient-to-b from-gray-950/60 via-gray-950/30 to-gray-950/85 dark:from-gray-950/75 dark:via-gray-950/40 dark:to-gray-950/95" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_20%,rgba(3,7,18,0.62)_100%)]" />
      </div>

      {/* Main Content Stage */}
      <div className="relative z-20 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-28 lg:pt-32 pb-6 my-auto flex flex-col items-center text-center gap-6 sm:gap-8 lg:gap-9">
        {/* Trust Eyebrow Pill */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/95 dark:bg-gray-950/80 backdrop-blur-xl border border-gray-200/80 dark:border-white/15 shadow-lg text-xs font-semibold tracking-wide text-gray-800 dark:text-gray-200"
        >
          <ShieldCheckIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Verified Title Deeds &amp; Direct Owner Viewings</span>
        </motion.div>

        {/* Headline & Subline */}
        <div className="space-y-3 sm:space-y-4 max-w-4xl mx-auto">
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
                transition={{ duration: 0.6, ease: "easeOut" }}
                className="text-4xl sm:text-5xl md:text-6xl lg:text-[4.25rem] font-black tracking-tight leading-[1.06] text-white"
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
                transition={{ delay: 0.12, duration: 0.6 }}
                className="text-base sm:text-lg md:text-xl text-gray-100 max-w-2xl mx-auto font-normal leading-relaxed"
              >
                {val ?? activeSlide.subline}
              </motion.p>
            )}
          </EditableElement>
        </div>

        {/* Light & Dark Mode Architectural Search Dock */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.6 }}
          className="w-full max-w-6xl mx-auto relative z-30"
        >
          {/* Quick Category Pills */}
          {categories.length > 0 && (
            <div className="flex justify-center mb-3 overflow-x-auto max-w-full pb-1">
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/95 dark:bg-gray-950/85 backdrop-blur-xl border border-gray-200/80 dark:border-white/15 shadow-md shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(null);
                    setSelectedSubcategory(null);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    !selectedCategory
                      ? "bg-emerald-500 text-gray-950 font-bold shadow-xs"
                      : "text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white"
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
                      className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? "bg-emerald-500 text-gray-950 font-bold shadow-xs"
                          : "text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white"
                      }`}
                    >
                      {cat.displayName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Main Frosted Search Form (Light + Dark Mode Aware) */}
          <form
            onSubmit={handleSearchSubmit}
            className="bg-white/95 dark:bg-gray-950/88 backdrop-blur-2xl p-3 sm:p-3.5 rounded-2xl lg:rounded-full border border-gray-200/90 dark:border-white/15 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.45)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.8)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 lg:gap-2 items-stretch text-gray-900 dark:text-white transition-colors"
          >
            {/* 1. Location Field */}
            <div
              className={`sm:col-span-2 lg:col-span-3 relative ${
                isLocationDropdownOpen ? "z-50" : "z-20"
              }`}
              ref={locationRef}
            >
              <div className="relative flex items-center h-12 lg:h-14 bg-gray-100/90 dark:bg-white/[0.07] hover:bg-gray-100 dark:hover:bg-white/[0.11] focus-within:bg-white dark:focus-within:bg-white/[0.12] rounded-xl lg:rounded-full border border-gray-200 dark:border-white/10 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 transition-colors">
                <MapPinIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 ml-4 shrink-0" />
                <div className="flex flex-col flex-1 min-w-0 text-left px-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 leading-none pt-1">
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
                    onFocus={() => setIsLocationDropdownOpen(true)}
                    className="w-full bg-transparent text-gray-900 dark:text-white text-sm font-medium outline-none placeholder:text-gray-400 dark:placeholder:text-gray-500 pt-0.5"
                  />
                </div>
                {location && (
                  <button
                    type="button"
                    aria-label="Clear location"
                    onClick={() => setLocation("")}
                    className="mr-3 p-1 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-200 dark:hover:bg-white/10 transition-colors"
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
                    className="absolute top-[calc(100%+10px)] left-0 w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-white/15 rounded-2xl overflow-y-auto max-h-64 shadow-2xl py-2 z-50 text-left"
                  >
                    <div className="px-4 py-1 text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-gray-500">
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
                        className="w-full text-left px-4 py-2.5 text-sm text-gray-800 dark:text-gray-100 hover:bg-emerald-500 hover:text-gray-950 font-medium flex items-center justify-between transition-colors"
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
              className={`sm:col-span-1 lg:col-span-2 relative ${
                isCategoryDropdownOpen ? "z-50" : "z-10"
              }`}
              ref={categoryRef}
            >
              <button
                type="button"
                aria-expanded={isCategoryDropdownOpen}
                onClick={() => {
                  setIsCategoryDropdownOpen((prev) => !prev);
                  setIsSubcategoryDropdownOpen(false);
                  setIsLocationDropdownOpen(false);
                }}
                className="w-full h-12 lg:h-14 bg-gray-100/90 dark:bg-white/[0.07] hover:bg-gray-100 dark:hover:bg-white/[0.11] rounded-xl lg:rounded-full border border-gray-200 dark:border-white/10 focus:border-emerald-500 dark:focus:border-emerald-400 px-4 flex items-center justify-between gap-2 text-sm transition-colors outline-none"
              >
                <span className="flex items-center gap-2.5 min-w-0 text-left">
                  <BuildingOffice2Icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 leading-none">
                      Listing
                    </span>
                    <span className="truncate text-gray-900 dark:text-gray-100 font-medium pt-0.5">
                      {selectedCategory?.displayName || "All Categories"}
                    </span>
                  </span>
                </span>
                <ChevronDownIcon
                  className={`w-4 h-4 text-gray-400 shrink-0 transition-transform duration-200 ${
                    isCategoryDropdownOpen ? "rotate-180" : ""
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
                    className="absolute top-[calc(100%+10px)] left-0 w-full min-w-[200px] bg-white dark:bg-gray-900 border border-gray-200 dark:border-white/15 rounded-2xl overflow-y-auto max-h-64 shadow-2xl py-2 z-50 text-left"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(null);
                        setSelectedSubcategory(null);
                        setIsCategoryDropdownOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10 hover:text-gray-900 dark:hover:text-white transition-colors"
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
                        className="w-full text-left px-4 py-2.5 text-sm text-gray-800 dark:text-gray-100 hover:bg-emerald-500 hover:text-gray-950 font-medium transition-colors"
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
              className={`sm:col-span-1 lg:col-span-2 relative ${
                isSubcategoryDropdownOpen ? "z-50" : "z-10"
              }`}
              ref={subcategoryRef}
            >
              <button
                type="button"
                disabled={!selectedCategory || filteredSubcategories.length === 0}
                aria-expanded={isSubcategoryDropdownOpen}
                onClick={() => {
                  setIsSubcategoryDropdownOpen((prev) => !prev);
                  setIsCategoryDropdownOpen(false);
                  setIsLocationDropdownOpen(false);
                }}
                className={`w-full h-12 lg:h-14 bg-gray-100/90 dark:bg-white/[0.07] rounded-xl lg:rounded-full border border-gray-200 dark:border-white/10 px-4 flex items-center justify-between gap-2 text-sm transition-colors outline-none ${
                  !selectedCategory || filteredSubcategories.length === 0
                    ? "opacity-50 cursor-not-allowed"
                    : "hover:bg-gray-100 dark:hover:bg-white/[0.11] focus:border-emerald-500 dark:focus:border-emerald-400"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 text-left">
                  <HomeModernIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="flex flex-col min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 leading-none">
                      Type
                    </span>
                    <span className="truncate text-gray-900 dark:text-gray-100 font-medium pt-0.5">
                      {selectedSubcategory?.name || "Property Type"}
                    </span>
                  </span>
                </span>
                <ChevronDownIcon
                  className={`w-4 h-4 text-gray-400 shrink-0 transition-transform duration-200 ${
                    isSubcategoryDropdownOpen ? "rotate-180" : ""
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
                    className="absolute top-[calc(100%+10px)] left-0 w-full min-w-[200px] bg-white dark:bg-gray-900 border border-gray-200 dark:border-white/15 rounded-2xl overflow-y-auto max-h-64 shadow-2xl py-2 z-50 text-left"
                  >
                    {filteredSubcategories.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setSelectedSubcategory(sub);
                          setIsSubcategoryDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm text-gray-800 dark:text-gray-100 hover:bg-emerald-500 hover:text-gray-950 font-medium transition-colors"
                      >
                        {sub.name}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 4. Budget Range */}
            <div className="sm:col-span-2 lg:col-span-3 flex items-center h-12 lg:h-14 bg-gray-100/90 dark:bg-white/[0.07] focus-within:bg-white dark:focus-within:bg-white/[0.12] rounded-xl lg:rounded-full border border-gray-200 dark:border-white/10 focus-within:border-emerald-500 dark:focus-within:border-emerald-400 px-4 transition-colors">
              <BanknotesIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mr-2.5" />
              <div className="flex items-center flex-1 min-w-0">
                <div className="w-1/2 min-w-0 text-left">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 leading-none">
                    Min Budget
                  </span>
                  <input
                    type="number"
                    min={0}
                    placeholder="Any"
                    aria-label="Minimum price"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    className="w-full bg-transparent text-gray-900 dark:text-white text-sm font-medium outline-none placeholder:text-gray-400 dark:placeholder:text-gray-500 pt-0.5"
                  />
                </div>
                <span className="text-gray-300 dark:text-white/15 px-2 select-none text-lg font-light">
                  |
                </span>
                <div className="w-1/2 min-w-0 text-left">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 leading-none">
                    Max Budget
                  </span>
                  <input
                    type="number"
                    min={0}
                    placeholder="Any"
                    aria-label="Maximum price"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    className="w-full bg-transparent text-gray-900 dark:text-white text-sm font-medium outline-none placeholder:text-gray-400 dark:placeholder:text-gray-500 pt-0.5"
                  />
                </div>
              </div>
            </div>

            {/* 5. Submit CTA */}
            <div className="sm:col-span-2 lg:col-span-2">
              <button
                type="submit"
                className="w-full h-12 lg:h-14 bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-gray-950 font-extrabold text-sm rounded-xl lg:rounded-full flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition-all cursor-pointer"
              >
                <MagnifyingGlassIcon className="w-4 h-4" />
                <span>Explore</span>
              </button>
            </div>
          </form>

          {/* Trending Neighborhoods Bar */}
          {trendingLocations.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-gray-100 font-semibold mr-1">Popular Areas:</span>
              {trendingLocations.slice(0, 6).map((loc) => (
                <button
                  key={loc.name}
                  type="button"
                  onClick={() => {
                    setLocation(loc.name);
                    setIsLocationDropdownOpen(false);
                    onSearch(buildFilters(loc.name));
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-gray-950/75 hover:bg-emerald-500 dark:hover:bg-emerald-500 text-gray-800 dark:text-gray-200 hover:text-gray-950 dark:hover:text-gray-950 border border-gray-200/80 dark:border-white/15 hover:border-emerald-400 backdrop-blur-md transition-all font-semibold cursor-pointer"
                >
                  {loc.name}
                </button>
              ))}
            </div>
          )}
        </motion.div>
      </div>

      {/* Bottom Architectural Slide Controls */}
      {heroSlides.length > 1 && (
        <div className="relative z-20 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold text-gray-200 tracking-wider">
              {String(current + 1).padStart(2, "0")}{" "}
              <span className="text-gray-400">/ {String(heroSlides.length).padStart(2, "0")}</span>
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
                    className={`relative h-1.5 rounded-full overflow-hidden transition-all duration-300 ${
                      isActive ? "w-12 bg-white/30" : "w-3 bg-white/35 hover:bg-white/65"
                    }`}
                  >
                    {isActive && !isEditorMode && (
                      <motion.span
                        key={`progress-${current}`}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: SLIDE_DURATION_MS / 1000, ease: "linear" }}
                        style={{ transformOrigin: "left" }}
                        className="absolute inset-0 bg-emerald-400"
                      />
                    )}
                    {isActive && isEditorMode && (
                      <span className="absolute inset-0 bg-emerald-400" />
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
              className="p-2.5 rounded-full bg-white/90 dark:bg-gray-950/80 hover:bg-emerald-500 dark:hover:bg-emerald-500 text-gray-900 dark:text-white hover:text-gray-950 dark:hover:text-gray-950 border border-gray-200/80 dark:border-white/15 hover:border-emerald-400 backdrop-blur-md transition-all active:scale-95"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next slide"
              className="p-2.5 rounded-full bg-white/90 dark:bg-gray-950/80 hover:bg-emerald-500 dark:hover:bg-emerald-500 text-gray-900 dark:text-white hover:text-gray-950 dark:hover:text-gray-950 border border-gray-200/80 dark:border-white/15 hover:border-emerald-400 backdrop-blur-md transition-all active:scale-95"
            >
              <ChevronRightIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}