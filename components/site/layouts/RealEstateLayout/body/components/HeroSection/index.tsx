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

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLocationDropdownOpen(false);
    setIsCategoryDropdownOpen(false);
    setIsSubcategoryDropdownOpen(false);

    onSearch({
      location: location.trim(),
      minPrice: minPrice ? String(minPrice) : "",
      maxPrice: maxPrice ? String(maxPrice) : "",
      categoryId: selectedCategory?.categoryId ?? "",
      category: selectedCategory?.displayName ?? undefined,
      subcategory: selectedSubcategory?.name ?? undefined,
      subcategoryId: selectedSubcategory?.id ?? undefined,
    });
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
    if (isEditorMode || heroSlides.length <= 1) return;
    timeoutRef.current = setTimeout(nextSlide, 8000);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [current, nextSlide, isEditorMode, heroSlides.length]);

  const currentImageSrc =
    activeSlide.productImageUrl ||
    activeSlide.imageUrl ||
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=2070";

  return (
    <section className="relative min-h-[88dvh] md:min-h-[84vh] w-full flex flex-col justify-between bg-gray-950 text-white overflow-visible">
      {/* Editor Mode Slide Switcher */}
      {isEditorMode && (
        <div className="absolute top-4 right-4 sm:right-6 z-40 flex items-center gap-1.5 bg-gray-950/95 backdrop-blur-md p-1.5 rounded-xl border border-emerald-500/40 shadow-xl">
          <span className="text-emerald-400 px-2 font-mono font-bold uppercase text-[10px] tracking-wider">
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
                  : "bg-gray-800 text-gray-300 hover:bg-gray-700"
              }`}
            >
              #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* Background Photography */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <AnimatePresence initial={false} mode="sync">
          <motion.div
            key={current}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: "easeInOut" }}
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
                  className="object-cover brightness-[0.62] saturate-[1.05]"
                  priority
                />
              )}
            </EditableElement>
          </motion.div>
        </AnimatePresence>

        {/* Legibility Overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-gray-950/55 via-gray-950/35 to-gray-950/85" />
      </div>

      {/* Main Content Container */}
      <div className="relative z-20 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-8 md:py-16 my-auto flex flex-col items-center text-center gap-8 md:gap-11">
        {/* Eyebrow Badge */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gray-950/75 backdrop-blur-md border border-white/15 text-xs font-medium tracking-wide text-emerald-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>Verified Listings &amp; Direct Viewings</span>
        </div>

        {/* Headline & Subline */}
        <div className="space-y-4 max-w-4xl mx-auto">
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
                transition={{ duration: 0.65, ease: "easeOut" }}
                className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight leading-[1.08] text-white"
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
                transition={{ delay: 0.15, duration: 0.65 }}
                className="text-base sm:text-lg md:text-xl text-gray-200 max-w-2xl mx-auto font-normal leading-relaxed"
              >
                {val ?? activeSlide.subline}
              </motion.p>
            )}
          </EditableElement>
        </div>

        {/* Property Search Bar */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.65 }}
          className="w-full max-w-6xl mx-auto relative z-30"
        >
          <form
            onSubmit={handleSearchSubmit}
            className="bg-gray-950/85 dark:bg-gray-900/90 backdrop-blur-2xl p-3 sm:p-3.5 rounded-2xl lg:rounded-full border border-white/15 shadow-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 lg:gap-2 items-stretch"
          >
            {/* Location Input + Suggestions */}
            <div
              className={`sm:col-span-2 lg:col-span-3 relative ${
                isLocationDropdownOpen ? "z-50" : "z-20"
              }`}
              ref={locationRef}
            >
              <div className="relative flex items-center h-12 lg:h-13 bg-white/8 hover:bg-white/12 focus-within:bg-white/12 rounded-xl lg:rounded-full border border-white/10 focus-within:border-emerald-400 transition-colors">
                <MapPinIcon className="w-5 h-5 text-emerald-400 ml-4 shrink-0" />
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
                  className="w-full h-full bg-transparent text-white text-sm px-3 pr-4 outline-none placeholder:text-gray-400"
                />
              </div>

              <AnimatePresence>
                {isLocationDropdownOpen && filteredTrendingLocations.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.16 }}
                    className="absolute top-[calc(100%+8px)] left-0 w-full bg-gray-900 border border-white/15 rounded-2xl overflow-y-auto max-h-60 shadow-2xl py-1.5 z-50 text-left"
                  >
                    <div className="px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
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
                        className="w-full text-left px-3.5 py-2.5 text-sm text-gray-100 hover:bg-emerald-500 hover:text-gray-950 font-medium transition-colors"
                      >
                        {loc.name}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Category Selector */}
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
                className="w-full h-12 lg:h-13 bg-white/8 hover:bg-white/12 rounded-xl lg:rounded-full border border-white/10 focus:border-emerald-400 px-3.5 flex items-center justify-between gap-2 text-sm transition-colors outline-none"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <BuildingOffice2Icon className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate text-gray-100">
                    {selectedCategory?.displayName || "Category"}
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
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.16 }}
                    className="absolute top-[calc(100%+8px)] left-0 w-full min-w-[190px] bg-gray-900 border border-white/15 rounded-2xl overflow-y-auto max-h-60 shadow-2xl py-1.5 z-50 text-left"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(null);
                        setSelectedSubcategory(null);
                        setIsCategoryDropdownOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-sm text-gray-400 hover:bg-white/10 hover:text-white transition-colors"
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
                        className="w-full text-left px-3.5 py-2.5 text-sm text-gray-100 hover:bg-emerald-500 hover:text-gray-950 font-medium transition-colors"
                      >
                        {cat.displayName}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Subcategory / Property Type Selector */}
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
                className={`w-full h-12 lg:h-13 bg-white/8 rounded-xl lg:rounded-full border border-white/10 px-3.5 flex items-center justify-between gap-2 text-sm transition-colors outline-none ${
                  !selectedCategory || filteredSubcategories.length === 0
                    ? "opacity-45 cursor-not-allowed"
                    : "hover:bg-white/12 focus:border-emerald-400"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <HomeModernIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate text-gray-100">
                    {selectedSubcategory?.name || "Property Type"}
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
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.16 }}
                    className="absolute top-[calc(100%+8px)] left-0 w-full min-w-[190px] bg-gray-900 border border-white/15 rounded-2xl overflow-y-auto max-h-60 shadow-2xl py-1.5 z-50 text-left"
                  >
                    {filteredSubcategories.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setSelectedSubcategory(sub);
                          setIsSubcategoryDropdownOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2.5 text-sm text-gray-100 hover:bg-emerald-500 hover:text-gray-950 font-medium transition-colors"
                      >
                        {sub.name}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Min / Max Budget */}
            <div className="sm:col-span-2 lg:col-span-3 flex items-center h-12 lg:h-13 bg-white/8 focus-within:bg-white/12 rounded-xl lg:rounded-full border border-white/10 focus-within:border-emerald-400 px-3.5 transition-colors">
              <BanknotesIcon className="w-5 h-5 text-emerald-400 shrink-0 mr-2" />
              <input
                type="number"
                min={0}
                placeholder="Min price"
                aria-label="Minimum price"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="w-1/2 min-w-0 bg-transparent text-white text-sm px-1.5 outline-none placeholder:text-gray-400"
              />
              <span className="text-white/20 px-1.5 select-none">|</span>
              <input
                type="number"
                min={0}
                placeholder="Max price"
                aria-label="Maximum price"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="w-1/2 min-w-0 bg-transparent text-white text-sm px-1.5 outline-none placeholder:text-gray-400"
              />
            </div>

            {/* Search Submit */}
            <div className="sm:col-span-2 lg:col-span-2">
              <button
                type="submit"
                className="w-full h-12 lg:h-13 bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-gray-950 font-bold text-sm rounded-xl lg:rounded-full flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <MagnifyingGlassIcon className="w-4 h-4" />
                <span>Search</span>
              </button>
            </div>
          </form>

          {/* Quick Location Chips */}
          {trendingLocations.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-gray-300 font-medium">Trending:</span>
              {trendingLocations.slice(0, 5).map((loc) => (
                <button
                  key={loc.name}
                  type="button"
                  onClick={() => {
                    setLocation(loc.name);
                    onSearch({
                      location: loc.name,
                      minPrice: minPrice ? String(minPrice) : "",
                      maxPrice: maxPrice ? String(maxPrice) : "",
                      categoryId: selectedCategory?.categoryId ?? "",
                      category: selectedCategory?.displayName ?? undefined,
                      subcategory: selectedSubcategory?.name ?? undefined,
                      subcategoryId: selectedSubcategory?.id ?? undefined,
                    });
                  }}
                  className="px-3 py-1 rounded-full bg-gray-900/75 hover:bg-emerald-500 text-gray-200 hover:text-gray-950 border border-white/15 transition-colors font-medium"
                >
                  {loc.name}
                </button>
              ))}
            </div>
          )}
        </motion.div>
      </div>

      {/* Bottom Slide Controls & Progress Bars */}
      {heroSlides.length > 1 && (
        <div className="relative z-20 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2" role="tablist" aria-label="Hero slides">
            {heroSlides.map((slide, idx) => (
              <button
                key={slide.id || idx}
                type="button"
                role="tab"
                aria-selected={idx === current}
                aria-label={`Show slide ${idx + 1}`}
                onClick={() => setCurrent(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === current
                    ? "w-9 bg-emerald-400"
                    : "w-2.5 bg-white/35 hover:bg-white/65"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Previous slide"
              className="p-2.5 rounded-full bg-gray-900/80 hover:bg-white/20 text-white border border-white/15 backdrop-blur-md transition-colors active:scale-95"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next slide"
              className="p-2.5 rounded-full bg-gray-900/80 hover:bg-white/20 text-white border border-white/15 backdrop-blur-md transition-colors active:scale-95"
            >
              <ChevronRightIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}