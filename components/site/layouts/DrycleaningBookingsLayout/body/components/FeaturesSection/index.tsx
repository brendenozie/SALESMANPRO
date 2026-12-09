"use client";

import React, { useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { EditableElement } from "@/components/site/EditableElement";
import { useStoreContext } from "@/contexts/StoreContext";
import {
  SparklesIcon,
  ShieldCheckIcon,
  TruckIcon,
  ArrowPathIcon,
  StarIcon,
  ArrowRightIcon,
  CloudIcon,
  CheckBadgeIcon,
  XMarkIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";
import { StarIcon as SolidStarIcon } from "@heroicons/react/24/solid";

const IconMap: { [key: string]: React.ElementType } = {
  SparklesIcon,
  ShieldCheckIcon,
  TruckIcon,
  ArrowPathIcon,
  StarIcon,
  CloudIcon,
};

interface FeatureItem {
  icon?: string;
  title: string;
  highlight?: string;
  description: string;
  imageUrl?: string;
  metric?: string;
  details?: string[];
}

interface FeaturesSectionProps {
  name?: string | null;
  description?: string | null;
  CoreValues?: FeatureItem[] | null;
}

const defaultFeatures: FeatureItem[] = [
  {
    icon: "SparklesIcon",
    title: "Organic Solvent Care",
    highlight: "100% Non-Toxic",
    metric: "Zero Harsh Chemicals",
    description:
      "We use biodegradable, dermatologically safe wet-and-dry cleaning solvents that lift deep stains while preserving natural fiber luster.",
    imageUrl:
      "https://images.unsplash.com/photo-1545173153-936277f9f80a?q=80&w=2070&auto=format&fit=crop",
    details: [
      "Odor-free, hypoallergenic biodegradable formulas",
      "Safe for silk, cashmere, wool, and structured tailoring",
      "Closed-loop water & solvent filtration system",
    ],
  },
  {
    icon: "TruckIcon",
    title: "24-Hour Express Doorstep",
    highlight: "On-Time Guarantee",
    metric: "Same-Day & 24H",
    description:
      "Scheduled contactless pickups and next-day return delivery with live SMS status updates from collection to hanger.",
    imageUrl:
      "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?q=80&w=2070&auto=format&fit=crop",
    details: [
      "Flexible 3-hour morning, midday & evening windows",
      "Complimentary reusable breathable garment bags",
      "Real-time SMS alerts at every processing stage",
    ],
  },
  {
    icon: "ShieldCheckIcon",
    title: "Artisanal Hand Finishing",
    highlight: "7-Point Inspection",
    metric: "100% Care Insured",
    description:
      "Every garment undergoes individual stain pre-treatment, tension-controlled steam pressing, and a 7-point quality check.",
    imageUrl:
      "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?q=80&w=2070&auto=format&fit=crop",
    details: [
      "Hand-finished lapels, cuffs, and delicate pleats",
      "Complimentary minor button tightening & seam check",
      "Returned on contoured cedar-finish hangers",
    ],
  },
];

export default function FeaturesSection({
  name,
  description,
  CoreValues,
}: FeaturesSectionProps) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#00A880";

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [selectedFeature, setSelectedFeature] = useState<FeatureItem | null>(
    null
  );

  const features: FeatureItem[] = CoreValues?.length
    ? CoreValues
    : defaultFeatures;

  return (
    <section className="relative py-20 sm:py-28 lg:py-32 px-4 sm:px-6 lg:px-10 bg-white dark:bg-[#070a12] transition-colors duration-500 overflow-hidden">
      {/* Ambient Brand Glows */}
      <div
        className="pointer-events-none absolute -top-32 right-0 w-[420px] h-[420px] rounded-full opacity-[0.07] dark:opacity-[0.12] blur-[120px]"
        style={{ backgroundColor: primaryColor }}
      />
      <div className="pointer-events-none absolute bottom-0 left-0 w-[360px] h-[360px] bg-sky-200/30 dark:bg-sky-900/10 blur-[110px] rounded-full" />

      <div className="max-w-[1380px] mx-auto relative z-10">
        {/* 1. EDITORIAL HEADER */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-14 sm:mb-20 gap-8 lg:gap-12">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="flex items-center gap-2.5 mb-4"
            >
              <span
                className="h-[2px] w-8 rounded-full"
                style={{ backgroundColor: primaryColor }}
              />
              <EditableElement
                targetId="drycleaning.home.features.badge"
                label="Badge Text"
              >
                <span
                  className="text-xs font-extrabold uppercase tracking-[0.25em]"
                  style={{ color: primaryColor }}
                >
                  The Gold Standard
                </span>
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="drycleaning.home.features.title"
              label="Section Title"
            >
              <h2 className="text-3xl sm:text-5xl lg:text-[3.5rem] font-extrabold text-slate-900 dark:text-white leading-[1.1] tracking-tight">
                Elevating the{" "}
                <span
                  className="italic font-serif font-normal"
                  style={{ color: primaryColor }}
                >
                  Science
                </span>{" "}
                of {name || "Garment Care"}.
              </h2>
            </EditableElement>
          </div>

          <EditableElement
            targetId="drycleaning.home.features.description"
            label="Section Description"
            type="textarea"
          >
            <p
              className="text-slate-600 dark:text-slate-400 text-base sm:text-lg max-w-md font-normal leading-relaxed border-l-2 pl-5 sm:pl-6"
              style={{ borderColor: `${primaryColor}55` }}
            >
              {description ||
                "Redefining wardrobe care through eco-safe cleaning technology, artisanal hand finishing, and effortless doorstep logistics."}
            </p>
          </EditableElement>
        </div>

        {/* 2. INTERACTIVE BENTO FEATURE GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {features.map((feature, idx) => {
            const Icon =
              (feature.icon && IconMap[feature.icon]) || SparklesIcon;
            const isHovered = hoveredIndex === idx;
            const fallbackImg =
              defaultFeatures[idx % defaultFeatures.length].imageUrl!;

            return (
              <motion.article
                key={idx}
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
                onClick={() => setSelectedFeature(feature)}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{
                  delay: idx * 0.1,
                  duration: 0.6,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="group relative min-h-[430px] sm:min-h-[490px] rounded-3xl overflow-hidden cursor-pointer bg-slate-50 dark:bg-[#0e1420] border border-slate-200/80 dark:border-slate-800/80 shadow-sm hover:shadow-xl dark:hover:shadow-[0_20px_50px_-15px_rgba(0,0,0,0.7)] transition-all duration-500 flex flex-col justify-between"
              >
                {/* Background Photo + Theme-Aware Gradient Veil */}
                <div className="absolute inset-0 z-0 overflow-hidden">
                  <Image
                    decoding="async"
                    src={feature.imageUrl || fallbackImg}
                    alt={feature.title}
                    fill
                    unoptimized
                    className="object-cover object-center opacity-20 dark:opacity-25 group-hover:opacity-35 dark:group-hover:opacity-40 group-hover:scale-105 transition-all duration-700"
                  />
                  {/* Light Mode Veil */}
                  <div
                    className="absolute inset-0 dark:hidden"
                    style={{
                      background:
                        "linear-gradient(180deg, rgba(248,250,252,0.55) 0%, rgba(248,250,252,0.92) 52%, rgba(248,250,252,0.99) 100%)",
                    }}
                  />
                  {/* Dark Mode Veil */}
                  <div
                    className="absolute inset-0 hidden dark:block"
                    style={{
                      background:
                        "linear-gradient(180deg, rgba(14,20,32,0.45) 0%, rgba(14,20,32,0.90) 52%, rgba(14,20,32,0.99) 100%)",
                    }}
                  />
                </div>

                {/* Top Animated Brand Accent Line */}
                <motion.div
                  className="absolute top-0 left-0 h-1 z-20"
                  style={{ backgroundColor: primaryColor }}
                  initial={{ width: "0%" }}
                  animate={{ width: isHovered ? "100%" : "0%" }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                />

                {/* Top Row: Icon + Number / Metric Pill */}
                <div className="relative z-10 p-7 sm:p-9 flex items-start justify-between gap-4">
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700/70 shadow-md group-hover:scale-105 transition-transform duration-300"
                    style={
                      isHovered
                        ? {
                            backgroundColor: primaryColor,
                            borderColor: primaryColor,
                          }
                        : undefined
                    }
                  >
                    <Icon
                      className={`w-7 h-7 transition-colors duration-300 ${
                        isHovered ? "text-white" : ""
                      }`}
                      style={!isHovered ? { color: primaryColor } : undefined}
                    />
                  </div>

                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-white/90 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 backdrop-blur-md">
                    <span className="text-slate-400 dark:text-slate-500 font-mono">
                      0{idx + 1}
                    </span>
                    {feature.metric && (
                      <>
                        <span className="text-slate-300 dark:text-slate-600">
                          •
                        </span>
                        <span>{feature.metric}</span>
                      </>
                    )}
                  </span>
                </div>

                {/* Bottom Row: Title, Highlight, Always-Readable Description & CTA */}
                <div className="relative z-10 p-7 sm:p-9 pt-4">
                  <p
                    className="font-serif italic text-base sm:text-lg mb-1.5 font-medium"
                    style={{ color: primaryColor }}
                  >
                    {feature.highlight || "Impeccable"} Standards
                  </p>

                  <EditableElement
                    targetId={`drycleaning.home.features.items.${idx}.title`}
                    label={`Feature ${idx + 1} Title`}
                  >
                    <h3 className="text-2xl sm:text-[1.7rem] font-extrabold text-slate-900 dark:text-white mb-3 tracking-tight leading-snug">
                      {feature.title}
                    </h3>
                  </EditableElement>

                  <EditableElement
                    targetId={`drycleaning.home.features.items.${idx}.description`}
                    label={`Feature ${idx + 1} Description`}
                    type="textarea"
                  >
                    <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-[15px] leading-relaxed mb-6">
                      {feature.description}
                    </p>
                  </EditableElement>

                  <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white group-hover:opacity-80 transition">
                      Inspect Process
                      <ArrowRightIcon
                        className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1.5"
                        style={{ color: primaryColor }}
                      />
                    </span>

                    <span
                      className="h-2 w-2 rounded-full opacity-60 group-hover:opacity-100 transition-opacity"
                      style={{ backgroundColor: primaryColor }}
                    />
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* 3. SOCIAL PROOF & TRUST BAR */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mt-16 sm:mt-24 pt-8 sm:pt-10 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col lg:flex-row items-center justify-between gap-8"
        >
          {/* Customer Avatars + Rating */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4">
            <div className="flex -space-x-2.5">
              {[11, 12, 13, 14].map((imgId) => (
                <div
                  key={imgId}
                  className="w-10 h-10 rounded-full border-2 border-white dark:border-[#070a12] bg-slate-200 dark:bg-slate-800 overflow-hidden shadow-xs"
                >
                  <Image
                    decoding="async"
                    src={`https://i.pravatar.cc/100?img=${imgId}`}
                    alt="Verified customer"
                    width={40}
                    height={40}
                    unoptimized
                    className="object-cover"
                  />
                </div>
              ))}
            </div>

            <div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <SolidStarIcon
                    key={s}
                    className="w-4 h-4 text-amber-400"
                  />
                ))}
                <span className="ml-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                  4.9 / 5.0
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                Trusted by 2,400+ busy households & executives
              </p>
            </div>
          </div>

          {/* Quality Guarantees & Editorial Mentions */}
          <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-8 text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <CheckBadgeIcon
                className="w-5 h-5 shrink-0"
                style={{ color: primaryColor }}
              />
              <span>100% Satisfaction Re-Clean Guarantee</span>
            </div>
            <div className="hidden sm:block h-4 w-[1px] bg-slate-200 dark:bg-slate-800" />
            <div className="flex items-center gap-2">
              <ClockIcon
                className="w-5 h-5 shrink-0"
                style={{ color: primaryColor }}
              />
              <span>24-Hour Express Available</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* 4. INTERACTIVE CARE STANDARD MODAL */}
      <AnimatePresence>
        {selectedFeature && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedFeature(null)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-lg rounded-3xl bg-white dark:bg-[#0f1623] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setSelectedFeature(null)}
                aria-label="Close modal"
                className="absolute top-5 right-5 p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>

              <span
                className="inline-block text-xs font-bold uppercase tracking-widest mb-2"
                style={{ color: primaryColor }}
              >
                {selectedFeature.highlight || "Care Standard"}
              </span>

              <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mb-3">
                {selectedFeature.title}
              </h3>

              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
                {selectedFeature.description}
              </p>

              <div className="space-y-3 mb-7">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  What&apos;s Included
                </p>
                {(
                  selectedFeature.details || [
                    "Individual fabric & care-label inspection",
                    "Eco-friendly, gentle cleaning treatment",
                    "Crisp hand-finishing & protective packaging",
                  ]
                ).map((point, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200"
                  >
                    <CheckBadgeIcon
                      className="w-5 h-5 shrink-0 mt-0.5"
                      style={{ color: primaryColor }}
                    />
                    <span>{point}</span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setSelectedFeature(null)}
                className="w-full py-3.5 rounded-xl text-white font-bold text-sm tracking-wide shadow-md hover:brightness-110 transition"
                style={{ backgroundColor: primaryColor }}
              >
                Got It
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}