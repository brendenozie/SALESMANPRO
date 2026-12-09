"use client";

import React, { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/components/site/EditableElement";
import {
  XMarkIcon,
  MagnifyingGlassIcon,
  CalendarDaysIcon,
  ClockIcon,
  ArrowRightIcon,
  SparklesIcon,
  CheckBadgeIcon,
  InboxStackIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1545173153-936277f9f80a?q=80&w=2070&auto=format&fit=crop";

const TIME_SLOTS = [
  { label: "Morning", range: "08:00 AM - 11:00 AM" },
  { label: "Midday", range: "11:00 AM - 02:00 PM" },
  { label: "Afternoon", range: "02:00 PM - 05:00 PM" },
  { label: "Evening", range: "05:00 PM - 08:00 PM" },
];

const defaultListings = [
  {
    id: "default-1",
    name: "Two-Piece Suit & Formal Wear",
    category: "Dry Cleaning",
    finalPrice: 24.0,
    duration: "24h Turnaround",
    description:
      "Precision eco-solvent cleaning, lapel roll restoration, and hand-steamed finishing on contoured hangers.",
    images: [
      "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?q=80&w=1600&auto=format&fit=crop",
    ],
  },
  {
    id: "default-2",
    name: "Wash, Dry & Fold Bundle",
    category: "Everyday Laundry",
    finalPrice: 18.5,
    duration: "24h Turnaround",
    description:
      "Hypoallergenic botanical wash, gentle low-heat tumble, and crisp boutique folding sorted by garment type.",
    images: [
      "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?q=80&w=1600&auto=format&fit=crop",
    ],
  },
  {
    id: "default-3",
    name: "Silk, Cashmere & Couture Care",
    category: "Delicates",
    finalPrice: 32.0,
    duration: "48h Artisanal",
    description:
      "Individual fiber testing, pH-neutral immersion bath, and zero-tension hand pressing for delicate heirlooms.",
    images: [
      "https://images.unsplash.com/photo-1545173168-9f1947eebb9f?q=80&w=1600&auto=format&fit=crop",
    ],
  },
];

interface BookingFormProps {
  service: any;
  primaryColor: string;
}

const BookingForm = ({ service, primaryColor }: BookingFormProps) => {
  const router = useRouter();

  const todayISO = useMemo(() => new Date().toISOString().split("T")[0], []);
  const tomorrowISO = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split("T")[0];
  }, []);

  const [date, setDate] = useState(todayISO);
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[0].range);
  const [loading, setLoading] = useState(false);

  const displayPrice = Number(
    service.finalPrice ?? service.sellingPrice ?? 0
  ).toFixed(2);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !timeSlot) return;

    setLoading(true);
    const params = new URLSearchParams({
      listingId: String(service.id),
      name: service.name ?? "",
      price: String(service.finalPrice ?? service.sellingPrice ?? 0),
      date,
      timeSlot,
    });
    router.push(`/bookings/checkout?${params.toString()}`);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Pickup Date with Quick Pills */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label
            htmlFor="drawer-pickup-date"
            className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
          >
            1. Pickup Date
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDate(todayISO)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                date === todayISO
                  ? "text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
              style={
                date === todayISO
                  ? { backgroundColor: primaryColor }
                  : undefined
              }
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDate(tomorrowISO)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                date === tomorrowISO
                  ? "text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
              style={
                date === tomorrowISO
                  ? { backgroundColor: primaryColor }
                  : undefined
              }
            >
              Tomorrow
            </button>
          </div>
        </div>

        <div className="relative">
          <CalendarDaysIcon
            className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 pointer-events-none"
            style={{ color: primaryColor }}
          />
          <input
            id="drawer-pickup-date"
            type="date"
            required
            min={todayISO}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full pl-11 pr-4 py-3.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-slate-400 dark:focus:border-slate-600 rounded-xl transition-all outline-none text-sm font-medium text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Arrival Window Pills */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
          2. Preferred Arrival Window
        </label>
        <div className="grid grid-cols-2 gap-2">
          {TIME_SLOTS.map((slot) => {
            const isSelected = timeSlot === slot.range;
            return (
              <button
                key={slot.range}
                type="button"
                onClick={() => setTimeSlot(slot.range)}
                className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
                  isSelected
                    ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs"
                    : "bg-slate-50 dark:bg-slate-900/80 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wider opacity-75">
                    {slot.label}
                  </span>
                  <span className="block text-xs font-semibold truncate mt-0.5">
                    {slot.range.split(" - ")[0]} – {slot.range.split(" - ")[1]}
                  </span>
                </div>
                {isSelected ? (
                  <CheckCircleIcon
                    className="h-4 w-4 shrink-0"
                    style={{ color: primaryColor }}
                  />
                ) : (
                  <ClockIcon className="h-4 w-4 shrink-0 text-slate-400" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Submit CTA */}
      <button
        type="submit"
        disabled={loading}
        className="w-full py-4 px-6 rounded-2xl text-white font-bold uppercase tracking-wider text-xs sm:text-sm transition-all active:scale-[0.985] hover:brightness-110 shadow-lg flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
        style={{
          backgroundColor: primaryColor,
          boxShadow: `0 12px 28px -8px ${primaryColor}66`,
        }}
      >
        {loading ? (
          <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
        ) : (
          <>
            <span>Schedule Pickup • ${displayPrice}</span>
            <ArrowRightIcon className="w-4 h-4 stroke-[2.5]" />
          </>
        )}
      </button>
    </form>
  );
};

export default function ServicesSection({ marketplaceListings }: any) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#00A880";

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selected, setSelected] = useState<any | null>(null);

  const activeListings = useMemo(() => {
    return marketplaceListings && marketplaceListings.length > 0
      ? marketplaceListings
      : defaultListings;
  }, [marketplaceListings]);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    activeListings.forEach((item: any) => {
      if (item.category) unique.add(String(item.category));
    });
    return ["ALL", ...Array.from(unique)];
  }, [activeListings]);

  const filteredListings = useMemo(() => {
    return activeListings.filter((item: any) => {
      const matchesSearch =
        !search.trim() ||
        item.name?.toLowerCase().includes(search.toLowerCase()) ||
        item.description?.toLowerCase().includes(search.toLowerCase());
      const matchesCategory =
        selectedCategory === "ALL" ||
        String(item.category) === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [activeListings, search, selectedCategory]);

  // Close drawer on Escape
  useEffect(() => {
    if (!selected) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selected]);

  return (
    <section
      id="services"
      className="relative bg-slate-50/70 dark:bg-[#070a12] py-20 sm:py-28 lg:py-36 px-4 sm:px-6 lg:px-10 transition-colors duration-500 overflow-hidden"
    >
      {/* Subtle Ambient Brand Glow */}
      <div
        className="pointer-events-none absolute -top-24 -left-24 w-[480px] h-[480px] rounded-full opacity-[0.07] dark:opacity-[0.12] blur-[130px]"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1380px] mx-auto relative z-10">
        {/* --- 1. EDITORIAL HEADER & SEARCH --- */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-10 sm:mb-14 gap-8">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, x: -14 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45 }}
              className="flex items-center gap-3 mb-4"
            >
              <span
                className="h-[2px] w-8 rounded-full"
                style={{ backgroundColor: primaryColor }}
              />
              <EditableElement
                targetId="drycleaning.home.services.badge"
                label="Badge Text"
              >
                <span
                  className="text-xs font-extrabold uppercase tracking-[0.25em]"
                  style={{ color: primaryColor }}
                >
                  The Service Menu
                </span>
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="drycleaning.home.services.title"
              label="Section Title"
            >
              <motion.h2
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.55 }}
                className="text-4xl sm:text-6xl lg:text-[4.25rem] font-extrabold tracking-tight leading-[1.02] text-slate-900 dark:text-white"
              >
                Impeccable{" "}
                <span
                  className="font-serif italic font-normal"
                  style={{ color: primaryColor }}
                >
                  Solutions.
                </span>
              </motion.h2>
            </EditableElement>
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-[380px]">
            <MagnifyingGlassIcon className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search suits, dresses, bedding, wash..."
              className="w-full bg-white dark:bg-[#0e1420] border border-slate-200/90 dark:border-slate-800 rounded-2xl py-3.5 sm:py-4 pl-12 pr-10 focus:border-slate-400 dark:focus:border-slate-600 outline-none text-sm transition-all shadow-xs placeholder:text-slate-400 text-slate-900 dark:text-white"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white transition"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Pills (Rendered when multiple categories exist) */}
        {categories.length > 2 && (
          <div className="flex flex-wrap items-center gap-2 mb-10 sm:mb-12">
            {categories.map((cat) => {
              const isActive = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all cursor-pointer ${
                    isActive
                      ? "text-white border-transparent shadow-sm"
                      : "bg-white dark:bg-[#0e1420] border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                  style={
                    isActive ? { backgroundColor: primaryColor } : undefined
                  }
                >
                  {cat === "ALL" ? "All Services" : cat}
                </button>
              );
            })}
          </div>
        )}

        {/* --- 2. SERVICES GRID --- */}
        {filteredListings.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#0e1420] border border-slate-200/80 dark:border-slate-800/80 p-12 text-center max-w-lg mx-auto">
            <p className="text-base font-bold text-slate-900 dark:text-white">
              No matching services found
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-5">
              Try adjusting your search term or resetting the category filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSelectedCategory("ALL");
              }}
              className="px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
              style={{ backgroundColor: primaryColor }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <motion.div
            layout
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8"
          >
            <AnimatePresence mode="popLayout">
              {filteredListings.map((item: any) => {
                const price = Number(
                  item.finalPrice ?? item.sellingPrice ?? 0
                ).toFixed(2);
                const imgSrc = item.images?.[0] || FALLBACK_IMAGE;

                return (
                  <motion.article
                    layout
                    key={item.id}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    onClick={() => setSelected(item)}
                    className="group cursor-pointer bg-white dark:bg-[#0e1420] rounded-3xl border border-slate-200/80 dark:border-slate-800/80 p-3.5 sm:p-4 transition-all duration-300 hover:shadow-xl dark:hover:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)] hover:-translate-y-1 flex flex-col justify-between"
                  >
                    <div>
                      {/* Service Image */}
                      <div className="relative aspect-[16/11] overflow-hidden rounded-2xl mb-5 bg-slate-100 dark:bg-slate-900">
                        <Image
                          decoding="async"
                          src={imgSrc}
                          alt={item.name}
                          fill
                          unoptimized
                          className="object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/45 via-transparent to-transparent" />

                        {/* Price Badge */}
                        <div className="absolute top-3.5 right-3.5">
                          <span
                            className="inline-flex items-center px-3.5 py-1.5 rounded-full text-xs font-extrabold text-white shadow-md backdrop-blur-md"
                            style={{ backgroundColor: primaryColor }}
                          >
                            ${price}
                          </span>
                        </div>

                        {/* Category Tag */}
                        {item.category && (
                          <div className="absolute bottom-3.5 left-3.5">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-white/90 dark:bg-slate-950/80 text-slate-900 dark:text-white backdrop-blur-md">
                              {item.category}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Title & Description */}
                      <div className="px-2">
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <SparklesIcon
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: primaryColor }}
                          />
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            Eco-Certified Care
                          </span>
                        </div>

                        <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-snug">
                          {item.name}
                        </h3>

                        {item.description && (
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div className="px-2 pt-5 mt-5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <ClockIcon className="w-4 h-4 shrink-0" />
                        {item.duration || "24h Turnaround"}
                      </span>

                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white group-hover:opacity-80 transition">
                        Book
                        <span
                          className="w-7 h-7 rounded-full flex items-center justify-center text-white transition-transform group-hover:translate-x-0.5"
                          style={{ backgroundColor: primaryColor }}
                        >
                          <ArrowRightIcon className="w-3.5 h-3.5 stroke-[2.5]" />
                        </span>
                      </span>
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      {/* --- 3. QUICK-BOOKING SLIDE-OVER DRAWER --- */}
      <AnimatePresence>
        {selected && (
          <div className="fixed inset-0 z-50 flex items-center justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelected(null)}
              className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm"
            />

            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 260 }}
              className="relative z-10 w-full max-w-lg h-[100dvh] bg-white dark:bg-[#0b101b] border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl overflow-hidden"
            >
              {/* Drawer Hero Banner */}
              <div className="relative h-52 sm:h-64 w-full shrink-0 bg-slate-900">
                <Image
                  decoding="async"
                  src={selected.images?.[0] || FALLBACK_IMAGE}
                  alt={selected.name}
                  fill
                  unoptimized
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-white dark:from-[#0b101b] via-slate-950/20 to-slate-950/30" />

                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Close booking drawer"
                  className="absolute top-4 right-4 sm:top-6 sm:right-6 p-2.5 bg-white/90 dark:bg-slate-900/90 text-slate-900 dark:text-white hover:opacity-80 transition rounded-full shadow-lg cursor-pointer"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Content Body */}
              <div className="flex-1 px-6 sm:px-8 pb-8 overflow-y-auto">
                <div className="flex items-center gap-2 mb-2">
                  <CheckBadgeIcon
                    className="w-5 h-5 shrink-0"
                    style={{ color: primaryColor }}
                  />
                  <span
                    className="text-xs font-extrabold uppercase tracking-[0.2em]"
                    style={{ color: primaryColor }}
                  >
                    Quality Guaranteed
                  </span>
                </div>

                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight mb-2.5">
                  {selected.name}
                </h2>

                <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-6">
                  {selected.description ||
                    "Our professional treatment ensures your garment is returned in pristine condition, using eco-friendly solvents and artisanal hand-pressing."}
                </p>

                {/* Key Metrics Cards */}
                <div className="grid grid-cols-2 gap-3 mb-7">
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider block mb-1">
                      Service Rate
                    </span>
                    <span
                      className="text-2xl sm:text-3xl font-extrabold"
                      style={{ color: primaryColor }}
                    >
                      $
                      {Number(
                        selected.finalPrice ?? selected.sellingPrice ?? 0
                      ).toFixed(2)}
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider block mb-1">
                      Turnaround
                    </span>
                    <span className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white uppercase tracking-tight">
                      {selected.duration || "24 Hours"}
                    </span>
                  </div>
                </div>

                {/* Instant Pickup Form */}
                <BookingForm
                  service={selected}
                  primaryColor={primaryColor}
                />

                {/* Garment Insurance Note */}
                <div className="mt-7 flex items-start gap-3.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                  <InboxStackIcon
                    className="w-5 h-5 shrink-0 mt-0.5"
                    style={{ color: primaryColor }}
                  />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                      Garment Protection Protocol
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      Every order is tracked individually and insured up to 10×
                      the service value from doorstep pickup to delivery.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}