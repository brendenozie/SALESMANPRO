"use client";

import React, { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { resolveProductMedia } from "@/lib/product-media-resolver";
import { motion, AnimatePresence } from "framer-motion";
import { EditableElement } from "@/components/site/EditableElement";
import { useStoreContext } from "@/contexts/StoreContext";
import {
  ArrowUpRightIcon,
  XMarkIcon,
  AdjustmentsHorizontalIcon,
  SparklesIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";

const CATEGORIES = ["ALL", "COUTURE", "BEDDING", "LEATHER", "EVERYDAY"] as const;
type CategoryType = (typeof CATEGORIES)[number];

interface GalleryItem {
  id: number;
  src: string;
  title: string;
  subtitle: string;
  category: Exclude<CategoryType, "ALL">;
  size: "tall" | "wide" | "square";
  careNote: string;
}

const galleryImages: GalleryItem[] = [
  {
    id: 1,
    src: "https://images.unsplash.com/photo-1545173168-9f1947eebb9f",
    title: "Silk Gown Restoration",
    subtitle: "Delicate organic solvent bath & steam finish",
    category: "COUTURE",
    size: "tall",
    careNote: "Zero-tension hand steaming preserves natural drape and sheen.",
  },
  {
    id: 2,
    src: "https://images.unsplash.com/photo-1521572267360-ee0c2909d518",
    title: "Egyptian Cotton Refresh",
    subtitle: "Crisp botanical wash & ozone sanitization",
    category: "BEDDING",
    size: "square",
    careNote: "Hypoallergenic botanical detergents for breathable sleep.",
  },
  {
    id: 3,
    src: "https://images.unsplash.com/photo-1591195853828-11db59a44f6b",
    title: "Heritage Leather Care",
    subtitle: "Conditioning balm & supple grain restoration",
    category: "LEATHER",
    size: "square",
    careNote: "Replenishes natural oils to prevent cracking and stiffness.",
  },
  {
    id: 4,
    src: "https://images.unsplash.com/photo-1489743342057-3448cc7c3bb9",
    title: "Premium Denim Wash",
    subtitle: "Color-lock cold wash & structured press",
    category: "EVERYDAY",
    size: "square",
    careNote: "Protects indigo depth while lifting everyday urban wear.",
  },
  {
    id: 5,
    src: "https://images.unsplash.com/photo-1517677208171-0bc6725a3e60",
    title: "Evening Wear Finish",
    subtitle: "Precision spot treatment & bespoke pressing",
    category: "COUTURE",
    size: "square",
    careNote: "Individually inspected seams, beading, and delicate linings.",
  },
];

export default function FabricGallery() {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#00A880";

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [activeFilter, setActiveFilter] = useState<CategoryType>("ALL");

  const filteredImages =
    activeFilter === "ALL"
      ? galleryImages
      : galleryImages.filter((img) => img.category === activeFilter);

  const selectedImage =
    selectedIndex !== null && filteredImages[selectedIndex]
      ? filteredImages[selectedIndex]
      : null;

  const handleNext = useCallback(() => {
    if (selectedIndex === null || filteredImages.length === 0) return;
    setSelectedIndex((prev) =>
      prev === null ? 0 : (prev + 1) % filteredImages.length
    );
  }, [selectedIndex, filteredImages.length]);

  const handlePrev = useCallback(() => {
    if (selectedIndex === null || filteredImages.length === 0) return;
    setSelectedIndex((prev) =>
      prev === null
        ? 0
        : (prev - 1 + filteredImages.length) % filteredImages.length
    );
  }, [selectedIndex, filteredImages.length]);

  useEffect(() => {
    if (selectedIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedIndex(null);
      if (e.key === "ArrowRight") handleNext();
      if (e.key === "ArrowLeft") handlePrev();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIndex, handleNext, handlePrev]);

  return (
    <section
      id="gallery"
      className="relative py-20 sm:py-28 lg:py-36 px-4 sm:px-6 lg:px-10 bg-white dark:bg-[#070a12] transition-colors duration-500 overflow-hidden"
    >
      {/* Subtle Ambient Background Accent */}
      <div
        className="pointer-events-none absolute top-16 right-0 w-[440px] h-[440px] rounded-full opacity-[0.06] dark:opacity-[0.11] blur-[120px]"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1380px] mx-auto relative z-10">
        {/* --- HEADER & CATEGORY FILTERS --- */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-12 sm:mb-16 gap-8 lg:gap-10">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45 }}
              className="flex items-center gap-3 mb-4"
            >
              <SparklesIcon
                className="h-4 w-4 shrink-0"
                style={{ color: primaryColor }}
              />
              <EditableElement
                targetId="drycleaning.home.gallery.badge"
                label="Badge Text"
              >
                <span
                  className="text-xs font-extrabold uppercase tracking-[0.25em]"
                  style={{ color: primaryColor }}
                >
                  The Finish Line
                </span>
              </EditableElement>
              <div className="h-[1px] w-16 sm:w-24 bg-slate-200 dark:bg-slate-800" />
            </motion.div>

            <EditableElement
              targetId="drycleaning.home.gallery.title"
              label="Section Title"
            >
              <h2 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-[0.98] uppercase">
                Fabric{" "}
                <span
                  className="font-serif italic font-normal lowercase tracking-normal gallery-outline-text"
                  style={{ color: "transparent" }}
                >
                  excellence
                </span>
              </h2>
            </EditableElement>
          </div>

          {/* FILTER PILLS */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
              <AdjustmentsHorizontalIcon className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Filter:</span>
            </span>

            {CATEGORIES.map((cat) => {
              const isActive = activeFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setActiveFilter(cat);
                    setSelectedIndex(null);
                  }}
                  className={`text-xs font-bold tracking-wider uppercase px-4 py-2.5 rounded-xl border transition-all duration-200 cursor-pointer ${isActive
                      ? "text-white border-transparent shadow-md"
                      : "bg-slate-50 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  style={
                    isActive
                      ? {
                        backgroundColor: primaryColor,
                        boxShadow: `0 10px 24px -8px ${primaryColor}80`,
                      }
                      : undefined
                  }
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* --- PROPORTIONAL BENTO GALLERY GRID --- */}
        <motion.div
          layout
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-7 auto-rows-[280px] sm:auto-rows-[300px]"
        >
          <AnimatePresence mode="popLayout">
            {filteredImages.map((image, idx) => {
              const media = resolveProductMedia({ imageUrl: image.src });
              const displaySrc =
                media.thumbnailUrl || media.originalUrl || image.src;
              const isTallOnDesktop =
                activeFilter === "ALL" && image.size === "tall";

              return (
                <motion.article
                  layout
                  key={image.id}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  onClick={() => setSelectedIndex(idx)}
                  className={`group relative cursor-pointer overflow-hidden rounded-3xl bg-slate-100 dark:bg-[#0e1420] border border-slate-200/80 dark:border-slate-800/80 shadow-sm hover:shadow-xl dark:hover:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)] transition-all duration-500 ${isTallOnDesktop ? "sm:row-span-2" : ""
                    }`}
                >
                  <Image
                    decoding="async"
                    src={displaySrc}
                    placeholder={media.blurDataUrl ? "blur" : "empty"}
                    blurDataURL={media.blurDataUrl || undefined}
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    alt={image.title}
                    fill
                    unoptimized
                    className="object-cover object-center transition-transform duration-700 group-hover:scale-105"
                  />

                  {/* Always-Balanced Bottom Scrim for Crisp Readability */}
                  <div
                    className="absolute inset-0 transition-opacity duration-300"
                    style={{
                      background:
                        "linear-gradient(180deg, rgba(6,9,17,0.08) 0%, rgba(6,9,17,0.22) 48%, rgba(6,9,17,0.88) 100%)",
                    }}
                  />

                  {/* Top Row: Category Badge + Expand Action */}
                  <div className="relative z-10 p-5 sm:p-6 flex items-center justify-between">
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-white/90 dark:bg-slate-950/75 text-slate-900 dark:text-white backdrop-blur-md shadow-xs">
                      {image.category}
                    </span>

                    <span className="h-9 w-9 rounded-full flex items-center justify-center bg-white/90 dark:bg-slate-950/75 text-slate-900 dark:text-white backdrop-blur-md shadow-xs group-hover:scale-105 transition-transform">
                      <ArrowUpRightIcon className="h-4 w-4" />
                    </span>
                  </div>

                  {/* Bottom Row: Title & Subtitle */}
                  <div className="absolute inset-x-0 bottom-0 z-10 p-5 sm:p-7">
                    <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight leading-snug">
                      {image.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-200/90 mt-1 line-clamp-1">
                      {image.subtitle}
                    </p>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>

        {/* --- LIGHTBOX MODAL --- */}
        <AnimatePresence>
          {selectedImage && selectedIndex !== null && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedIndex(null)}
              className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xl flex flex-col justify-between p-4 sm:p-6 lg:p-8"
            >
              {/* Lightbox Top Bar */}
              <div
                className="flex items-center justify-between gap-4 max-w-6xl w-full mx-auto text-white"
                onClick={(e) => e.stopPropagation()}
              >
                <div>
                  <span
                    className="text-[11px] font-extrabold uppercase tracking-[0.25em]"
                    style={{ color: primaryColor }}
                  >
                    Macro Inspection • {selectedImage.category}
                  </span>
                  <p className="text-xs text-slate-400 mt-0.5 font-mono">
                    Batch #PRST-00{selectedImage.id} ({selectedIndex + 1} of{" "}
                    {filteredImages.length})
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {filteredImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={handlePrev}
                        aria-label="Previous garment"
                        className="h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition cursor-pointer"
                      >
                        <ChevronLeftIcon className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        aria-label="Next garment"
                        className="h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition cursor-pointer"
                      >
                        <ChevronRightIcon className="w-5 h-5" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedIndex(null)}
                    aria-label="Close lightbox"
                    className="h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition cursor-pointer"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Lightbox Center Frame */}
              <motion.div
                key={selectedImage.id}
                initial={{ scale: 0.96, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.96, opacity: 0 }}
                transition={{ duration: 0.25 }}
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-3xl w-full h-[54vh] sm:h-[62vh] mx-auto my-4 rounded-3xl overflow-hidden shadow-2xl border border-white/10 bg-slate-900"
              >
                <Image
                  decoding="async"
                  src={selectedImage.src}
                  alt={selectedImage.title}
                  fill
                  unoptimized
                  className="object-cover"
                />
              </motion.div>

              {/* Lightbox Bottom Caption */}
              <div
                className="max-w-3xl w-full mx-auto text-center text-white"
                onClick={(e) => e.stopPropagation()}
              >
                <h4 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {selectedImage.title}
                </h4>
                <p className="mt-1.5 inline-flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-300">
                  <CheckCircleIcon
                    className="h-4 w-4 shrink-0"
                    style={{ color: primaryColor }}
                  />
                  <span>{selectedImage.careNote}</span>
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* --- NEXT STEP CALL-TO-ACTION BANNER --- */}
        <div className="mt-20 sm:mt-28 rounded-3xl bg-slate-50 dark:bg-[#0e1420] border border-slate-200/80 dark:border-slate-800/80 p-7 sm:p-10 lg:p-12 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="text-center md:text-left max-w-xl">
            <span
              className="text-xs font-extrabold uppercase tracking-[0.22em]"
              style={{ color: primaryColor }}
            >
              Ready When You Are
            </span>
            <h3 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-1">
              Give your wardrobe the finish it deserves.
            </h3>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-2">
              Schedule a doorstep pickup in under a minute with transparent
              pricing and 24-hour express options.
            </p>
          </div>

          <Link
            href="/order"
            className="inline-flex items-center gap-3 px-7 py-4 rounded-2xl text-white font-bold text-sm tracking-wide shadow-lg hover:brightness-110 transition-all active:scale-[0.98] shrink-0"
            style={{ backgroundColor: primaryColor }}
          >
            <span>Start Your Order</span>
            <ArrowUpRightIcon className="w-4 h-4 stroke-[2.5]" />
          </Link>
        </div>
      </div>

      {/* Theme-Aware Outline Text Styling */}
      <style jsx global>{`
        .gallery-outline-text {
          -webkit-text-stroke: 1.25px #94a3b8;
        }
        .dark .gallery-outline-text {
          -webkit-text-stroke: 1.25px rgba(255, 255, 255, 0.28);
        }
      `}</style>
    </section>
  );
}