"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence, useMotionValue, useSpring } from "framer-motion";
import Image from "next/image";
import {
  MapPinIcon,
  ChevronDownIcon,
  BanknotesIcon,
  CpuChipIcon,
  AdjustmentsHorizontalIcon,
  XMarkIcon,
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@heroicons/react/24/outline";
import { MagnifyingGlassIcon, SparklesIcon } from "@heroicons/react/24/solid";
import { IStoreCategory, ISubcategory, StoreForm, HeroSlide } from "@/types/typings";
import { useEditableContent, EditableElement } from "@/contexts/EditableContentContext";

export interface SearchFilters {
  location: string;
  vehicleType: string;
  make: string;
  model: string;
  minPrice: string;
  maxPrice: string;
  isBuy: boolean;
  category?: string;
  subcategory?: string;
}

const defaultSlides: HeroSlide[] = [
  {
    id: "1",
    imageUrl: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?q=80&w=2560",
    headline: "VELOCITY\nWITHOUT BORDERS",
    subline: "The world's most exclusive automotive icons, delivered to your coordinates.",
    badgeText: "Exclusive Inventory Access",
    type: null,
    companyId: "",
    productImageUrl: null,
    ctaText: null,
    ctaLink: null,
    videoLink: null,
    price: null,
    endsAt: null,
    order: 0,
    iconKey: null,
    backgroundColor: null,
    textColor: null,
    stats: null,
  },
];

export default function LuxuryCommandHero({
  store,
  onSearch,
  trendingLocations = [
    { name: "Monaco" },
    { name: "Dubai Marina" },
    { name: "Beverly Hills" },
    { name: "London Mayfair" },
    { name: "Nairobi Westlands" },
  ],
}: {
  store?: StoreForm | null;
  onSearch: (filters: SearchFilters) => void;
  trendingLocations?: { name: string }[];
}) {
  const heroSlides = store?.heroSlides?.length ? store.heroSlides : defaultSlides;
  const categories = (store?.StoreCategory ?? []).filter((c) => c.visible ?? true);

  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Filter States
  const [isBuy, setIsBuy] = useState(true);
  const [location, setLocation] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<IStoreCategory | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<ISubcategory | null>(null);
  const [activeDropdown, setActiveDropdown] = useState<"loc" | "cat" | "sub" | null>(null);

  const consoleRef = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springX = useSpring(mouseX, { stiffness: 45, damping: 28 });
  const springY = useSpring(mouseY, { stiffness: 45, damping: 28 });

  const handleMouseMove = (e: React.MouseEvent) => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) return;
    const { clientX, clientY } = e;
    const { innerWidth, innerHeight } = window;
    mouseX.set((clientX / innerWidth - 0.5) * 28);
    mouseY.set((clientY / innerHeight - 0.5) * 28);
  };

  const { isEditorMode } = useEditableContent();

  const nextSlide = useCallback(
    () => setCurrent((prev) => (prev + 1) % heroSlides.length),
    [heroSlides.length]
  );

  const prevSlide = useCallback(
    () => setCurrent((prev) => (prev - 1 + heroSlides.length) % heroSlides.length),
    [heroSlides.length]
  );

  // Autoplay slides
  useEffect(() => {
    if (isEditorMode || isPaused || heroSlides.length <= 1) return;
    const timer = setInterval(nextSlide, 7500);
    return () => clearInterval(timer);
  }, [nextSlide, isEditorMode, isPaused, heroSlides.length]);

  // Outside click & Escape key handler
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (consoleRef.current && !consoleRef.current.contains(e.target as Node)) {
        setActiveDropdown(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveDropdown(null);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleExecuteSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    setActiveDropdown(null);
    onSearch({
      location: location.trim(),
      minPrice: "",
      maxPrice: maxPrice.trim(),
      category: selectedCategory?.id,
      subcategory: selectedSubcategory?.id,
      vehicleType: selectedCategory?.displayName || "",
      make: "",
      model: selectedSubcategory?.name || "",
      isBuy,
    });
  };

  const activeSlide = heroSlides[current] || defaultSlides[0];
  const activeImageSrc =
    activeSlide.productImageUrl ||
    activeSlide.imageUrl ||
    defaultSlides[0].imageUrl ||
    "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?q=80&w=2560";

  return (
    <section
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      aria-label="Featured Automotive Showcase & Search"
      className="relative min-h-[100svh] w-full bg-slate-50 dark:bg-[#060608] text-slate-900 dark:text-white selection:bg-blue-500/30 flex flex-col justify-between transition-colors duration-500"
    >
      {/* Editor Mode Slide Switcher */}
      {isEditorMode && (
        <div className="fixed top-20 right-4 sm:right-6 z-50 flex items-center gap-1.5 bg-neutral-950/90 backdrop-blur-md p-1.5 rounded-xl border border-rose-500/40 shadow-2xl">
          <span className="text-rose-400 px-2 font-mono font-bold uppercase text-[10px] tracking-wider">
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
              className={`px-2.5 py-1 rounded-lg text-xs font-bold font-mono transition-all ${current === idx
                  ? "bg-rose-600 text-white shadow-sm"
                  : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
                }`}
            >
              #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* 1. KINETIC BACKGROUND STAGE (Clipped cleanly to prevent horizontal overflow) */}
      <div
        className={`absolute inset-0 z-0 overflow-hidden ${isEditorMode ? "pointer-events-auto" : "pointer-events-none"
          }`}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={current}
            style={{ x: springX, y: springY, scale: 1.06 }}
            initial={{ opacity: 0, scale: 1.12 }}
            animate={{ opacity: 1, scale: 1.06 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            <EditableElement
              targetId={`home.hero.LuxuryCommandHero.${current}.imageUrl`}
              componentKey="LuxuryCommandHero"
              elementKey="imageUrl"
              label={`Slide ${current + 1} Background Image`}
              type="image"
              defaultValue={activeImageSrc}
              className="w-full h-full"
            >
              {(val) => (
                <Image
                  decoding="async"
                  src={activeSlide.productImageUrl || val || activeImageSrc}
                  alt={activeSlide.headline?.replace(/\n/g, " ") || "Luxury Vehicle Showcase"}
                  fill
                  sizes="100vw"
                  className="object-cover object-center brightness-[0.62] dark:brightness-[0.42] contrast-[1.06] saturate-[1.12]"
                  priority
                />
              )}
            </EditableElement>
          </motion.div>
        </AnimatePresence>

        {/* Adaptive Light/Dark Scrims for Guaranteed Text Legibility */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/35 to-slate-50 dark:from-black/75 dark:via-black/45 dark:to-[#060608] pointer-events-none" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_15%,rgba(0,0,0,0.55)_100%)] dark:bg-[radial-gradient(circle_at_center,transparent_10%,rgba(0,0,0,0.82)_100%)] pointer-events-none" />
      </div>

      {/* Top Spacer for Fixed Navbars */}
      <div className="h-16 sm:h-20 shrink-0" />

      {/* 2. CENTER EDITORIAL & COMMAND LAYER */}
      <div className="relative z-20 flex flex-col items-center justify-center px-4 sm:px-6 lg:px-10 py-10 sm:py-14 w-full max-w-7xl mx-auto my-auto">
        {/* Eyebrow Pill */}
        <motion.div
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="mb-6 sm:mb-8 inline-flex items-center gap-2.5 rounded-full border border-white/25 bg-black/35 dark:bg-white/10 px-4 py-1.5 sm:px-5 sm:py-2 backdrop-blur-xl shadow-lg"
        >
          <SparklesIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-sky-400 shrink-0" />
          <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.22em] text-white">
            {activeSlide.badgeText || "Exclusive Inventory Access"}
          </span>
        </motion.div>

        {/* Headline & Subline */}
        <div className="mb-8 sm:mb-12 text-center w-full max-w-4xl mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={current}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center gap-4 sm:gap-5"
            >
              <EditableElement
                targetId={`home.hero.LuxuryCommandHero.${current}.headline`}
                componentKey="LuxuryCommandHero"
                elementKey="headline"
                label="Main Headline"
                defaultValue={activeSlide.headline}
              >
                {(val) => (
                  <h1 className="text-4xl sm:text-6xl md:text-7xl lg:text-[5.25rem] font-black leading-[0.96] tracking-tight text-white uppercase drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)] whitespace-pre-line">
                    {val}
                  </h1>
                )}
              </EditableElement>

              <EditableElement
                targetId={`home.hero.LuxuryCommandHero.${current}.subline`}
                componentKey="LuxuryCommandHero"
                elementKey="subline"
                label="Subheadline"
                defaultValue={activeSlide.subline}
              >
                {(val) =>
                  val ? (
                    <p className="text-sm sm:text-base md:text-lg lg:text-xl font-medium text-white/90 max-w-2xl leading-relaxed drop-shadow">
                      {val}
                    </p>
                  ) : null
                }
              </EditableElement>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* 3. COMMAND CONSOLE */}
        <motion.div
          ref={consoleRef}
          initial={{ y: 28, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.25, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-40 w-full max-w-6xl"
        >
          {/* Mode Tabs (Buy vs Charter/Lease) */}
          <div className="flex items-center justify-center sm:justify-start mb-3 px-1">
            <div
              role="tablist"
              aria-label="Acquisition Type"
              className="inline-flex p-1 rounded-full bg-white/85 dark:bg-neutral-900/85 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-md"
            >
              <button
                type="button"
                role="tab"
                aria-selected={isBuy}
                onClick={() => setIsBuy(true)}
                className={`px-4 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider transition-all ${isBuy
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm"
                    : "text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
              >
                Acquire / Buy
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={!isBuy}
                onClick={() => setIsBuy(false)}
                className={`px-4 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider transition-all ${!isBuy
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm"
                    : "text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
              >
                Charter / Lease
              </button>
            </div>
          </div>

          {/* Main Search Bar */}
          <form
            onSubmit={handleExecuteSearch}
            className="flex flex-col lg:flex-row items-stretch gap-2 lg:gap-0 bg-white/90 dark:bg-[#111216]/85 backdrop-blur-2xl p-2.5 lg:p-2 rounded-3xl lg:rounded-full border border-slate-200/90 dark:border-white/15 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.35)] dark:shadow-[0_28px_70px_-15px_rgba(0,0,0,0.75)]"
          >
            {/* 1. Location Field */}
            <CommandField
              label="Coordinates"
              value={location || "Worldwide"}
              hasValue={Boolean(location)}
              onClear={() => setLocation("")}
              icon={<MapPinIcon className="h-5 w-5" />}
              active={activeDropdown === "loc"}
              onClick={() => setActiveDropdown(activeDropdown === "loc" ? null : "loc")}
              isFirst
            >
              <Dropdown isOpen={activeDropdown === "loc"}>
                <div className="p-2 border-b border-slate-200/70 dark:border-white/10 mb-1.5">
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Type city, airport, or region..."
                    autoFocus
                    className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/40 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="px-3 py-1">
                  <span className="text-[10px] font-extrabold text-slate-400 dark:text-white/40 uppercase tracking-widest">
                    Trending Hubs
                  </span>
                </div>
                {trendingLocations.map((loc, i) => (
                  <button
                    type="button"
                    key={i}
                    onClick={() => {
                      setLocation(loc.name);
                      setActiveDropdown(null);
                    }}
                    className="dropdown-item flex items-center justify-between"
                  >
                    <span>{loc.name}</span>
                    {location === loc.name && (
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                    )}
                  </button>
                ))}
              </Dropdown>
            </CommandField>

            {/* 2. Collection / Category */}
            <CommandField
              label="Collection"
              value={selectedCategory?.displayName || "All Classes"}
              hasValue={Boolean(selectedCategory)}
              onClear={() => {
                setSelectedCategory(null);
                setSelectedSubcategory(null);
              }}
              icon={<CpuChipIcon className="h-5 w-5" />}
              active={activeDropdown === "cat"}
              onClick={() => setActiveDropdown(activeDropdown === "cat" ? null : "cat")}
            >
              <Dropdown isOpen={activeDropdown === "cat"}>
                {categories.length > 0 ? (
                  categories.map((cat) => (
                    <button
                      type="button"
                      key={cat.id}
                      onClick={() => {
                        setSelectedCategory(cat);
                        setSelectedSubcategory(null);
                        setActiveDropdown(null);
                      }}
                      className="dropdown-item flex items-center justify-between"
                    >
                      <span>{cat.displayName}</span>
                      {selectedCategory?.id === cat.id && (
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                      )}
                    </button>
                  ))
                ) : (
                  <p className="px-4 py-3 text-xs text-slate-500 dark:text-neutral-400">
                    No vehicle classes configured
                  </p>
                )}
              </Dropdown>
            </CommandField>

            {/* 3. Model Variant / Subcategory */}
            <CommandField
              label="Specification"
              value={selectedSubcategory?.name || "All Variants"}
              hasValue={Boolean(selectedSubcategory)}
              onClear={() => setSelectedSubcategory(null)}
              icon={<AdjustmentsHorizontalIcon className="h-5 w-5" />}
              active={activeDropdown === "sub"}
              disabled={!selectedCategory || !(selectedCategory.subcategories?.length)}
              onClick={() => setActiveDropdown(activeDropdown === "sub" ? null : "sub")}
            >
              <Dropdown isOpen={activeDropdown === "sub"}>
                {(selectedCategory?.subcategories || []).map((sub) => (
                  <button
                    type="button"
                    key={sub.id}
                    onClick={() => {
                      setSelectedSubcategory(sub);
                      setActiveDropdown(null);
                    }}
                    className="dropdown-item flex items-center justify-between"
                  >
                    <span>{sub.name}</span>
                    {selectedSubcategory?.id === sub.id && (
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                    )}
                  </button>
                ))}
              </Dropdown>
            </CommandField>

            {/* 4. Max Budget */}
            <div className="relative flex-1 flex flex-col justify-center px-5 py-3.5 lg:py-3 lg:border-l border-slate-200/80 dark:border-white/10 bg-slate-100/70 lg:bg-transparent dark:bg-white/[0.04] lg:dark:bg-transparent rounded-2xl lg:rounded-none group focus-within:bg-blue-50/70 dark:focus-within:bg-white/[0.06] transition-colors">
              <label
                htmlFor="hero-max-budget"
                className="text-[10px] font-black text-blue-600 dark:text-sky-400 uppercase tracking-widest mb-1"
              >
                {isBuy ? "Max Budget" : "Max / Day"}
              </label>
              <div className="flex items-center gap-2">
                <BanknotesIcon className="h-5 w-5 text-slate-400 dark:text-white/40 group-focus-within:text-blue-600 dark:group-focus-within:text-sky-400 transition-colors shrink-0" />
                <span className="text-sm font-bold text-slate-400 dark:text-white/40">$</span>
                <input
                  id="hero-max-budget"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  placeholder={isBuy ? "250,000" : "2,500"}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="bg-transparent text-sm sm:text-base font-bold tabular-nums text-slate-900 dark:text-white outline-none placeholder:text-slate-400 dark:placeholder:text-white/30 w-full"
                />
                {maxPrice && (
                  <button
                    type="button"
                    aria-label="Clear budget"
                    onClick={() => setMaxPrice("")}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <XMarkIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* 5. Submit CTA */}
            <button
              type="submit"
              className="group/btn relative overflow-hidden rounded-2xl lg:rounded-full bg-slate-900 hover:bg-blue-600 dark:bg-white dark:hover:bg-sky-400 text-white dark:text-slate-950 transition-all duration-300 active:scale-[0.98] shadow-lg lg:ml-2 w-full lg:w-auto shrink-0 cursor-pointer"
            >
              <div className="relative z-10 flex items-center justify-center gap-2.5 py-4 lg:py-0 px-7 h-full">
                <MagnifyingGlassIcon className="h-5 w-5 transition-transform duration-300 group-hover/btn:scale-110" />
                <span className="text-xs sm:text-sm font-black uppercase tracking-widest">
                  Explore
                </span>
                <ArrowRightIcon className="h-4 w-4 opacity-70 transition-transform duration-300 group-hover/btn:translate-x-1" />
              </div>
            </button>
          </form>
        </motion.div>
      </div>

      {/* 4. BOTTOM SLIDE CONTROLS & AMBIENT STATUS BAR */}
      <div className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pb-6 sm:pb-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Live Telemetry / Trust Micro-strip */}
        <div className="flex items-center gap-4 text-[11px] font-semibold uppercase tracking-widest text-slate-600 dark:text-white/60">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Verified Concierge Fleet
          </span>
          <span className="hidden md:inline text-slate-300 dark:text-white/20">•</span>
          <span className="hidden md:inline">Global Door-to-Door Logistics</span>
        </div>

        {/* Slide Pagination (Visible when multiple slides exist) */}
        {heroSlides.length > 1 && (
          <div className="flex items-center gap-3 bg-white/80 dark:bg-white/10 backdrop-blur-xl px-3 py-1.5 rounded-full border border-slate-200/80 dark:border-white/15 shadow-sm">
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Previous slide"
              className="p-1 text-slate-600 dark:text-white/70 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1.5">
              {heroSlides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Go to slide ${idx + 1}`}
                  onClick={() => setCurrent(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${current === idx
                      ? "w-6 bg-slate-900 dark:bg-white"
                      : "w-1.5 bg-slate-400/50 dark:bg-white/30 hover:bg-slate-600 dark:hover:bg-white/60"
                    }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next slide"
              className="p-1 text-slate-600 dark:text-white/70 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <style jsx global>{`
        .dropdown-item {
          @apply w-full text-left px-4 py-2.5 text-xs font-bold 
          text-slate-700 dark:text-white/85 
          hover:text-blue-600 dark:hover:text-white 
          hover:bg-slate-100 dark:hover:bg-white/10 
          transition-colors uppercase tracking-[0.12em] rounded-xl;
          user-select: none;
          -webkit-tap-highlight-color: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar {
          width: 5px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          @apply bg-slate-300 dark:bg-white/20 rounded-full;
        }
        input[type="number"]::-webkit-inner-spin-button,
        input[type="number"]::-webkit-outer-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        input[type="number"] {
          -moz-appearance: textfield;
        }
      `}</style>
    </section>
  );
}

// --- SUB-COMPONENTS ---

interface CommandFieldProps {
  label: string;
  value: string;
  hasValue?: boolean;
  onClear?: () => void;
  icon: React.ReactNode;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  isFirst?: boolean;
}

function CommandField({
  label,
  value,
  hasValue,
  onClear,
  icon,
  active,
  disabled,
  onClick,
  children,
  isFirst,
}: CommandFieldProps) {
  return (
    <div
      className={`relative flex-1 w-full ${!isFirst ? "lg:border-l border-slate-200/80 dark:border-white/10" : ""
        }`}
    >
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        aria-expanded={active}
        onClick={() => !disabled && onClick()}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onClick();
          }
        }}
        className={`w-full h-full flex flex-col justify-center px-5 py-3.5 lg:py-3 rounded-2xl lg:rounded-none transition-colors text-left select-none group
          ${disabled
            ? "opacity-40 cursor-not-allowed bg-slate-100/50 lg:bg-transparent dark:bg-white/[0.02]"
            : "cursor-pointer bg-slate-100/70 lg:bg-transparent dark:bg-white/[0.04] lg:dark:bg-transparent hover:bg-slate-200/60 dark:hover:bg-white/[0.08]"
          }
          ${active ? "bg-blue-50/80 dark:bg-white/[0.08]" : ""}
          ${isFirst ? "lg:rounded-l-full lg:pl-7" : ""}`}
      >
        <span className="text-[10px] font-black text-blue-600 dark:text-sky-400 uppercase tracking-widest mb-1">
          {label}
        </span>
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`shrink-0 transition-colors ${active
                ? "text-blue-600 dark:text-sky-400"
                : "text-slate-400 dark:text-white/40 group-hover:text-slate-600 dark:group-hover:text-white/70"
              }`}
          >
            {icon}
          </span>
          <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
            {value}
          </span>
          <div className="ml-auto flex items-center gap-1 shrink-0">
            {hasValue && onClear && !disabled && (
              <button
                type="button"
                aria-label={`Clear ${label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onClear();
                }}
                className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
            )}
            <ChevronDownIcon
              className={`h-4 w-4 transition-transform duration-200 ${active
                  ? "rotate-180 text-blue-600 dark:text-sky-400"
                  : "text-slate-400 dark:text-white/40"
                }`}
            />
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

function Dropdown({ children, isOpen }: { children: React.ReactNode; isOpen: boolean }) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.98 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="absolute left-0 right-0 top-[calc(100%+8px)] lg:right-auto lg:w-[300px] lg:top-[calc(100%+14px)] z-50 overflow-hidden rounded-2xl bg-white/95 dark:bg-[#16181D]/95 backdrop-blur-2xl border border-slate-200 dark:border-white/15 shadow-2xl p-2"
        >
          <div className="custom-scrollbar flex max-h-[42vh] flex-col gap-0.5 overflow-y-auto pr-1 lg:max-h-[320px]">
            {children}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}