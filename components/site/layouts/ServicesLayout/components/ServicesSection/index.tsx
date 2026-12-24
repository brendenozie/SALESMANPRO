"use client";

import React, { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUpRightIcon,
  XMarkIcon,
  SparklesIcon,
  ClockIcon,
  CheckCircleIcon,
  CalendarDaysIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import { useStoreUrl } from "@/components/site/services/useServiceBooking";
import { useStoreContext } from "@/contexts/StoreContext";
import BookingFormModal from "../BookingFormModal";
import { MarketListingForm } from "@/types/typings";
import { EditableElement } from "@/contexts/EditableContentContext";

interface ServicesSectionProps {
  marketplaceListings: MarketListingForm[];
  themeSettings: any;
  slug: string;
}

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&w=1200&q=80";

export default function ServicesSpotlightDeck({
  marketplaceListings,
  themeSettings,
  slug,
}: ServicesSectionProps) {
  const [selectedService, setSelectedService] = useState<MarketListingForm | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [activeImageIdx, setActiveImageIdx] = useState<number>(0);
  const [mobileTab, setMobileTab] = useState<"book" | "details">("book");

  const primaryColor = themeSettings?.primaryColor ?? "#10b981";
  const storeUrl = useStoreUrl();
  const { storeFormData } = useStoreContext();
  const currency = `${storeFormData?.currency || "KES"} `;

  // Extract unique categories for interactive filter bar
  const categories = useMemo(() => {
    if (!marketplaceListings) return ["All"];
    const unique = Array.from(
      new Set(
        marketplaceListings
          .map((item) => item.category?.trim())
          .filter((c): c is string => Boolean(c))
      )
    );
    return unique.length > 1 ? ["All", ...unique] : [];
  }, [marketplaceListings]);

  const filteredListings = useMemo(() => {
    if (!marketplaceListings) return [];
    if (activeCategory === "All") return marketplaceListings;
    return marketplaceListings.filter(
      (item) => item.category?.trim() === activeCategory
    );
  }, [marketplaceListings, activeCategory]);

  // Lock body scroll & handle Escape key when drawer is open
  useEffect(() => {
    if (!selectedService) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedService(null);
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedService]);

  const openServiceDrawer = (
    service: MarketListingForm,
    initialTab: "book" | "details" = "book"
  ) => {
    setSelectedService(service);
    setActiveImageIdx(0);
    setMobileTab(initialTab);
  };

  if (!marketplaceListings || marketplaceListings.length === 0) return null;

  const serviceImages =
    selectedService?.images && selectedService.images.length > 0
      ? selectedService.images
      : [FALLBACK_IMAGE];

  return (
    <section id="services" className="relative w-full py-20 sm:py-28 bg-white dark:bg-gray-950 text-gray-950 dark:text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Editorial Header & Interactive Category Filter */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-12 sm:mb-16">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-100 dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 text-[11px] font-bold uppercase tracking-widest text-gray-600 dark:text-gray-300 mb-5">
              <SparklesIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
              <EditableElement
                targetId="services.home.services.badge"
                componentKey="ServicesSection"
                elementKey="badge"
                label="Badge"
                defaultValue="Bespoke Offerings"
                inline
              >
                {(val) => <span>{val}</span>}
              </EditableElement>
            </div>

            <EditableElement
              targetId="services.home.services.title"
              componentKey="ServicesSection"
              elementKey="title"
              label="Title"
              defaultValue="Curated Experiences."
            >
              {(val) => {
                const text = typeof val === "string" ? val : "Curated Experiences.";
                const firstPart = text.split(" ")[0] || "Curated";
                const restPart = text.split(" ").slice(1).join(" ") || "Experiences.";
                return (
                  <h2 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-gray-900 dark:text-white leading-[1.02]">
                    {firstPart}{" "}
                    <span className="font-light italic text-gray-400 dark:text-gray-500">
                      {restPart}
                    </span>
                  </h2>
                );
              }}
            </EditableElement>
          </div>

          <EditableElement
            targetId="services.home.services.description"
            componentKey="ServicesSection"
            elementKey="description"
            label="Description"
            defaultValue="Select a service below to explore deliverables, check real-time availability, and lock in your preferred appointment slot."
          >
            {(val) => (
              <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 max-w-md leading-relaxed">
                {val}
              </p>
            )}
          </EditableElement>
        </div>

        {/* Interactive Category Pills */}
        {categories.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-8 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            <Squares2X2Icon className="w-4 h-4 text-gray-400 shrink-0 mr-1" />
            {categories.map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  style={
                    isActive
                      ? { backgroundColor: primaryColor, borderColor: primaryColor }
                      : undefined
                  }
                  className={`shrink-0 px-4 py-2 rounded-full text-xs font-bold tracking-wide border transition-all duration-200 ${
                    isActive
                      ? "text-white shadow-sm"
                      : "bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300 hover:border-gray-400 dark:hover:border-gray-600"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        {/* Responsive Asymmetric Bento Grid */}
        <motion.div
          layout
          className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-stretch"
        >
          {filteredListings.map((service, index) => {
            const isFeatured = index % 3 === 0 && filteredListings.length > 2;
            const colSpan = isFeatured ? "md:col-span-7 lg:col-span-8" : "md:col-span-5 lg:col-span-4";
            const price = service.finalPrice || service.sellingPrice || 0;

            return (
              <motion.article
                layout
                key={service.id}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.45, delay: Math.min(index * 0.05, 0.25) }}
                onClick={() => openServiceDrawer(service, "details")}
                className={`group relative ${colSpan} rounded-3xl overflow-hidden cursor-pointer bg-gray-50 dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 flex flex-col justify-between transition-all duration-300 hover:border-gray-400 dark:hover:border-gray-600 hover:shadow-xl`}
              >
                {/* Top Media Container */}
                <div
                  className={`relative w-full overflow-hidden bg-gray-200 dark:bg-gray-800 ${
                    isFeatured ? "h-64 sm:h-80 lg:h-96" : "h-56 sm:h-64"
                  }`}
                >
                  <Image
                    decoding="async"
                    src={service.images?.[0] || FALLBACK_IMAGE}
                    alt={service.name}
                    fill
                    sizes={isFeatured ? "(max-width: 768px) 100vw, 66vw" : "(max-width: 768px) 100vw, 33vw"}
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />

                  {/* Top Badges */}
                  <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2 z-10">
                    <span className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-white/95 dark:bg-gray-950/90 text-gray-900 dark:text-white border border-gray-200/50 dark:border-gray-800 shadow-sm">
                      {service.category || "Service"}
                    </span>

                  </div>
                </div>

                {/* Bottom Structured Card Body */}
                <div className="flex-1 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-white dark:bg-gray-900">
                  <div className="space-y-2.5">
                    {(service as any).duration && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-600 dark:text-gray-400">
                        <ClockIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
                        {(service as any).duration}
                      </span>
                    )}

                    <h3
                      className={`font-extrabold tracking-tight text-gray-900 dark:text-white leading-snug group-hover:opacity-80 transition-opacity ${
                        isFeatured ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl"
                      }`}
                    >
                      {service.name}
                    </h3>

                    {service.description && (
                      <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2 leading-relaxed">
                        {service.description}
                      </p>
                    )}
                  </div>

                  {/* Card Footer: Price + Dual Action */}
                  <div className="pt-4 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-4">
                    <div>
                      {(service.pricingTiers?.length ?? 0) > 0 && (
                        <span className="block text-xs text-gray-600 dark:text-gray-400">From</span>
                      )}
                      <span className="text-2xl font-black text-gray-900 dark:text-white">
                        {currency}
                        {Number(price).toLocaleString()}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {service.isAvailable === false ? (
                        <span className="text-xs font-medium text-gray-600 dark:text-gray-400">Not taking bookings</span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openServiceDrawer(service, "book");
                          }}
                          style={{ backgroundColor: primaryColor }}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-90 active:scale-[0.98] transition-all"
                        >
                          <CalendarDaysIcon className="w-4 h-4" />
                          <span>Book Slot</span>
                        </button>
                      )}

                      <button
                        type="button"
                        aria-label={`View details for ${service.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openServiceDrawer(service, "details");
                        }}
                        className="h-10 w-10 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-200 flex items-center justify-center hover:bg-gray-900 hover:text-white dark:hover:bg-white dark:hover:text-gray-900 transition-colors"
                      >
                        <ArrowUpRightIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </motion.div>

        <div className="mt-10 text-center">
          <Link
            href={storeUrl("/service-provider/products")}
            className="inline-block rounded-xl border border-gray-300 dark:border-gray-700 px-6 py-3 text-sm font-semibold text-gray-900 dark:text-white"
          >
            <EditableElement
              targetId="services.home.services.viewAllText"
              componentKey="ServicesSection"
              elementKey="viewAllText"
              label="View All Button"
              defaultValue="See all services"
              inline
            >
              {(val) => <span>{val}</span>}
            </EditableElement>
          </Link>
        </div>
      </div>

      {/* Responsive Modal / Drawer: Bottom Sheet on Mobile, Split Drawer on Desktop */}
      <AnimatePresence>
        {selectedService && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedService(null)}
              className="fixed inset-0 bg-gray-950/60 backdrop-blur-sm z-[100]"
            />

            {/* Container */}
            <motion.div
              initial={{ y: "100%", x: 0 }}
              animate={{ y: 0, x: 0 }}
              exit={{ y: "100%", x: 0 }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
              className="fixed inset-x-0 bottom-0 md:inset-y-0 md:left-auto md:right-0 h-[92dvh] md:h-full w-full md:max-w-5xl bg-white dark:bg-gray-900 rounded-t-3xl md:rounded-none z-[101] shadow-2xl flex flex-col md:flex-row overflow-hidden border-t md:border-t-0 md:border-l border-gray-200 dark:border-gray-800"
            >
              {/* Mobile Drag Pill & Top Bar */}
              <div className="md:hidden flex items-center justify-between px-5 pt-3 pb-2 border-b border-gray-100 dark:border-gray-800 shrink-0">
                <div className="w-10" />
                <div className="w-10 h-1.5 rounded-full bg-gray-300 dark:bg-gray-700" />
                <button
                  type="button"
                  onClick={() => setSelectedService(null)}
                  aria-label="Close booking panel"
                  className="p-2 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              {/* Left Column (Desktop) / Collapsible Header (Mobile): Visual Gallery & Service Summary */}
              <div className="w-full md:w-5/12 bg-gray-50 dark:bg-gray-950 border-b md:border-b-0 md:border-r border-gray-200/80 dark:border-gray-800 flex flex-col shrink-0 md:overflow-y-auto">
                {/* Main Image */}
                <div className="relative w-full h-44 sm:h-56 md:h-72 bg-gray-200 dark:bg-gray-900 shrink-0">
                  <Image
                    decoding="async"
                    src={serviceImages[activeImageIdx] || FALLBACK_IMAGE}
                    alt={selectedService.name}
                    fill
                    className="object-cover"
                  />

                  {/* Desktop Close Button */}
                  <button
                    type="button"
                    onClick={() => setSelectedService(null)}
                    aria-label="Close service drawer"
                    className="hidden md:flex absolute top-5 left-5 z-20 p-2.5 rounded-full bg-white/95 dark:bg-gray-900/95 shadow-md text-gray-700 dark:text-gray-200 hover:scale-105 transition-transform"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>

                  {/* Image Thumbnails if > 1 image */}
                  {serviceImages.length > 1 && (
                    <div className="absolute bottom-3 left-3 right-3 flex gap-2 overflow-x-auto">
                      {serviceImages.map((img, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveImageIdx(idx)}
                          className={`relative w-12 h-12 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                            activeImageIdx === idx
                              ? "border-white scale-105 shadow-md"
                              : "border-transparent opacity-70 hover:opacity-100"
                          }`}
                        >
                          <Image src={img} alt="" fill className="object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Service Metadata Summary */}
                <div className="p-5 sm:p-7 space-y-5 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span
                        className="text-[11px] font-bold uppercase tracking-widest"
                        style={{ color: primaryColor }}
                      >
                        {selectedService.category || "Service"}
                      </span>
                      <h3 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white leading-tight mt-1">
                        {selectedService.name}
                      </h3>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                        Rate
                      </span>
                      <span className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white">
                        {currency}
                        {Number(
                          selectedService.finalPrice || selectedService.sellingPrice || 0
                        ).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Mobile Switcher Tabs: Book Now vs. Service Details */}
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-gray-200/70 dark:bg-gray-800 md:hidden">
                    <button
                      type="button"
                      onClick={() => setMobileTab("book")}
                      className={`py-2 rounded-lg text-xs font-bold transition-all ${
                        mobileTab === "book"
                          ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-sm"
                          : "text-gray-600 dark:text-gray-400"
                      }`}
                    >
                      Schedule & Book
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileTab("details")}
                      className={`py-2 rounded-lg text-xs font-bold transition-all ${
                        mobileTab === "details"
                          ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-sm"
                          : "text-gray-600 dark:text-gray-400"
                      }`}
                    >
                      What&apos;s Included
                    </button>
                  </div>

                  {/* Details Content (Always visible on desktop, toggled on mobile) */}
                  <div
                    className={`space-y-5 ${
                      mobileTab === "details" ? "block" : "hidden md:block"
                    }`}
                  >
                    {selectedService.description && (
                      <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{selectedService.description}</p>
                    )}
                    <Link
                      href={storeUrl(`/service-provider/products/${selectedService.id}`)}
                      className="inline-block text-sm font-semibold underline text-gray-900 dark:text-white"
                    >
                      Full details and reviews
                    </Link>

                    {/* What each package includes, from the service itself */}
                    {((selectedService.pricingTiers || []) as any[]).map((tier) =>
                      tier?.features?.length ? (
                        <div key={tier.name} className="space-y-2">
                          <h4 className="text-sm font-bold text-gray-900 dark:text-white">{tier.name}</h4>
                          {tier.features.filter(Boolean).map((item: string) => (
                            <div key={item} className="flex items-center gap-2.5 text-sm text-gray-700 dark:text-gray-300">
                              <CheckCircleIcon className="w-4 h-4 shrink-0" style={{ color: primaryColor }} />
                              <span>{item}</span>
                            </div>
                          ))}
                        </div>
                      ) : null
                    )}

                    {/* 4-Step Process Strip */}
                    <div className="p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800">
                      <h4 className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-3">
                        How It Works
                      </h4>
                      <div className="grid grid-cols-4 gap-2 text-center">
                        {["Select Slot", "Confirm", "Execute", "Review"].map((step, idx) => (
                          <div key={step} className="space-y-1">
                            <span
                              className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-bold text-white"
                              style={{ backgroundColor: primaryColor }}
                            >
                              {idx + 1}
                            </span>
                            <p className="text-[11px] font-semibold text-gray-700 dark:text-gray-300">
                              {step}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Interactive Booking Configurator */}
              <div
                className={`w-full md:w-7/12 flex-1 overflow-y-auto p-5 sm:p-8 lg:p-10 bg-white dark:bg-gray-900 ${
                  mobileTab === "book" ? "block" : "hidden md:block"
                }`}
              >
                <div className="max-w-xl mx-auto">
                  <div className="hidden md:flex items-center justify-between pb-6 mb-6 border-b border-gray-100 dark:border-gray-800">
                    <div>
                      <h4 className="text-lg font-extrabold text-gray-900 dark:text-white">
                        Configure Your Appointment
                      </h4>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Choose a date and time slot that fits your schedule.
                      </p>
                    </div>
                  </div>

                  <BookingFormModal
                    service={{ ...selectedService, currency }}
                    primaryColor={primaryColor}
                    embedded
                  />
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </section>
  );
}