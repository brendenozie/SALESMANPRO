"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useScroll, useTransform, AnimatePresence } from "framer-motion";
import { EditableElement } from "@/components/site/EditableElement";
import { useStoreContext } from "@/contexts/StoreContext";
import {
  ArrowRightIcon,
  ShieldCheckIcon,
  SparklesIcon,
  BeakerIcon,
  HandRaisedIcon,
  SunIcon,
  CheckBadgeIcon,
  CheckIcon,
} from "@heroicons/react/24/outline";
import { StarIcon } from "@heroicons/react/24/solid";

interface AboutAndBenefitsProps {
  name?: string | null;
  description?: string | null;
  bannerUrl?: string | null;
}

const laundryBenefits = [
  {
    step: "01",
    title: "Molecular Care",
    metric: "pH-Neutral Formula",
    description:
      "We use biodegradable, pH-balanced organic solvents that lift deep-set stains while preserving natural lanolin, silk sheen, and fabric elasticity.",
    Icon: BeakerIcon,
  },
  {
    step: "02",
    title: "Artisan Finish",
    metric: "Hand-Pressed Precision",
    description:
      "Every garment is tension-steamed and hand-finished by master pressers with 15+ years of experience in structured tailoring and couture.",
    Icon: HandRaisedIcon,
  },
  {
    step: "03",
    title: "Closed-Loop Eco-Guard",
    metric: "99.4% Solvent Recovery",
    description:
      "Our closed-loop filtration system recycles 99.4% of cleaning fluids and eliminates toxic perchloroethylene—gentle on skin and planet.",
    Icon: SunIcon,
  },
];

const comparisonModes = {
  ours: {
    label: "Our GreenEarth® Method",
    points: [
      "100% odor-free, dermatologically safe organic solvents",
      "Zero shrinkage, color-fading, or harsh chemical residue",
      "Hand-inspected seams, buttons, and delicate linings",
    ],
  },
  standard: {
    label: "Conventional Cleaners",
    points: [
      "Harsh petrochemical solvents (Perc) that strip natural oils",
      "High-heat machine pressing that flattens delicate weaves",
      "Lingering chemical odor trapped inside garment fibers",
    ],
  },
};

export default function AboutAndBenefitsSection({
  name,
  description,
  bannerUrl,
}: AboutAndBenefitsProps) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#00A880";

  const [activeTab, setActiveTab] = useState<"ours" | "standard">("ours");
  const sectionRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  });

  const imgScale = useTransform(scrollYProgress, [0, 1], [1, 1.1]);
  const textY = useTransform(scrollYProgress, [0, 1], [16, -24]);

  return (
    <section
      ref={sectionRef}
      className="relative py-20 sm:py-28 lg:py-36 px-4 sm:px-6 lg:px-10 bg-slate-50/70 dark:bg-[#070a12] transition-colors duration-500 overflow-hidden text-slate-900 dark:text-white"
    >
      {/* Subtle Ambient Brand Glow */}
      <div
        className="pointer-events-none absolute top-1/4 -left-32 w-[460px] h-[460px] rounded-full opacity-[0.07] dark:opacity-[0.12] blur-[130px]"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1380px] mx-auto relative z-10">
        {/* --- 1. EDITORIAL HEADER --- */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 lg:gap-12 mb-16 sm:mb-24">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45 }}
              className="flex items-center gap-3 mb-4"
            >
              <span
                className="h-[2px] w-10 rounded-full"
                style={{ backgroundColor: primaryColor }}
              />
              <EditableElement
                targetId="drycleaning.home.benefits.badge"
                label="Badge Text"
              >
                <span
                  className="text-xs font-extrabold uppercase tracking-[0.25em]"
                  style={{ color: primaryColor }}
                >
                  The Fabric Philosophy
                </span>
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="drycleaning.home.benefits.title"
              label="Section Title"
            >
              <motion.h2
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.55 }}
                className="text-4xl sm:text-6xl lg:text-[4.25rem] font-extrabold tracking-tight leading-[1.02]"
              >
                Reviving the{" "}
                <span
                  className="font-serif italic font-normal"
                  style={{ color: primaryColor }}
                >
                  Soul of Cloth.
                </span>
              </motion.h2>
            </EditableElement>
          </div>

          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:max-w-md"
          >
            <EditableElement
              targetId="drycleaning.home.benefits.description"
              label="Section Description"
              type="textarea"
            >
              <p
                className="text-slate-600 dark:text-slate-400 text-base sm:text-lg font-normal leading-relaxed border-l-2 pl-5 sm:pl-6"
                style={{ borderColor: `${primaryColor}55` }}
              >
                {description ||
                  `At ${
                    name || "Pristine"
                  }, we treat every garment as an investment piece. Our process goes beyond surface cleaning—restoring drape, softness, and longevity.`}
              </p>
            </EditableElement>
          </motion.div>
        </div>

        {/* --- 2. SPOTLIGHT VISUAL + INTERACTIVE COMMITMENT --- */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center mb-20 sm:mb-28 lg:mb-32">
          {/* Left Column: Parallax Spotlight Canvas */}
          <div className="lg:col-span-7 relative group">
            <div className="relative aspect-[4/3] sm:aspect-[16/11] rounded-3xl sm:rounded-[2.25rem] overflow-hidden bg-slate-200 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-xl dark:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.75)]">
              <motion.div style={{ scale: imgScale }} className="h-full w-full">
                <EditableElement
                  targetId="drycleaning.home.benefits.image"
                  label="Benefits Spotlight Image"
                  type="image"
                >
                  <Image
                    decoding="async"
                    src={
                      bannerUrl ||
                      "https://images.unsplash.com/photo-1545173168-9f1947eebb9f?q=80&w=2070&auto=format&fit=crop"
                    }
                    alt="Artisanal Textile Care"
                    fill
                    unoptimized
                    className="object-cover object-center transition-transform duration-700 group-hover:scale-105"
                  />
                </EditableElement>
              </motion.div>

              {/* Balanced Theme Scrim */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(6,9,17,0.18) 0%, rgba(6,9,17,0.05) 50%, rgba(6,9,17,0.55) 100%)",
                }}
              />

              {/* Top-Left Eco-Certified Pill (Theme Aware) */}
              <div className="absolute top-5 left-5 sm:top-7 sm:left-7 px-4 py-3 sm:px-5 sm:py-3.5 bg-white/90 dark:bg-[#0e1420]/90 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/70 rounded-2xl shadow-lg">
                <span
                  className="block text-[10px] font-extrabold tracking-[0.2em] uppercase"
                  style={{ color: primaryColor }}
                >
                  Eco-Certified Solvent
                </span>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <p className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    GreenEarth®
                  </p>
                  <CheckBadgeIcon
                    className="w-5 h-5 shrink-0"
                    style={{ color: primaryColor }}
                  />
                </div>
              </div>
            </div>

            {/* Floating Satisfaction Card (Responsive & Dark-Mode Ready) */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              whileInView={{ y: 0, opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="mt-4 sm:mt-0 sm:absolute sm:-bottom-7 sm:right-6 bg-white/95 dark:bg-[#0f1623]/95 backdrop-blur-xl px-5 py-4 sm:px-6 sm:py-5 rounded-2xl sm:rounded-3xl shadow-xl border border-slate-200/90 dark:border-slate-800/90"
            >
              <div className="flex items-center gap-4">
                <div className="flex -space-x-2.5 shrink-0">
                  {[11, 12, 13].map((i) => (
                    <div
                      key={i}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 border-white dark:border-[#0f1623] bg-slate-200 dark:bg-slate-800 overflow-hidden shadow-xs"
                    >
                      <Image
                        decoding="async"
                        src={`https://i.pravatar.cc/100?img=${i}`}
                        alt="Verified client"
                        width={40}
                        height={40}
                        unoptimized
                        className="object-cover"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <div className="flex items-center gap-0.5 mb-0.5">
                    {[...Array(5)].map((_, i) => (
                      <StarIcon
                        key={i}
                        className="w-3.5 h-3.5 text-amber-400"
                      />
                    ))}
                  </div>
                  <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider leading-none">
                    Trusted With
                  </p>
                  <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                    12,000+ Garments
                  </p>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Right Column: Fiber-First Technology & Interactive Comparison */}
          <motion.div
            className="lg:col-span-5 space-y-7 pt-2 lg:pt-0"
            style={{ y: textY }}
          >
            <div className="space-y-4">
              <span
                className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.2em]"
                style={{ color: primaryColor }}
              >
                <SparklesIcon className="w-4 h-4" />
                Why Our Process Matters
              </span>

              <h3 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.12] text-slate-900 dark:text-white">
                Uncompromising{" "}
                <span style={{ color: primaryColor }}>Fiber-First</span>{" "}
                Technology.
              </h3>

              <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-sm sm:text-base">
                We replaced harsh petrochemical solvents with pure liquid
                silicone and botanical detergents—protecting delicate silk,
                cashmere, wool, and tailored suits from wear and fading.
              </p>
            </div>

            {/* Interactive Comparison Switcher */}
            <div className="rounded-2xl bg-white dark:bg-[#0e1420] border border-slate-200/80 dark:border-slate-800/80 p-4 sm:p-5 shadow-xs">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 mb-4">
                <button
                  type="button"
                  onClick={() => setActiveTab("ours")}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "ours"
                      ? "text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                  style={
                    activeTab === "ours"
                      ? { backgroundColor: primaryColor }
                      : undefined
                  }
                >
                  {comparisonModes.ours.label}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("standard")}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "standard"
                      ? "bg-slate-800 dark:bg-slate-700 text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {comparisonModes.standard.label}
                </button>
              </div>

              <AnimatePresence mode="wait">
                <motion.ul
                  key={activeTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-2.5"
                >
                  {comparisonModes[activeTab].points.map((point, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300"
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                          activeTab === "ours"
                            ? "text-white"
                            : "bg-slate-200 dark:bg-slate-800 text-slate-500"
                        }`}
                        style={
                          activeTab === "ours"
                            ? { backgroundColor: primaryColor }
                            : undefined
                        }
                      >
                        <CheckIcon className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </motion.ul>
              </AnimatePresence>
            </div>

            {/* Trust Badges Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { icon: ShieldCheckIcon, label: "100% Care Insured" },
                { icon: SparklesIcon, label: "White-Glove Finish" },
                { icon: CheckBadgeIcon, label: "Hypoallergenic" },
              ].map((badge, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0e1420] border border-slate-200/80 dark:border-slate-800/80"
                >
                  <badge.icon
                    className="w-4 h-4 shrink-0"
                    style={{ color: primaryColor }}
                  />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {badge.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Primary Action Button */}
            <div className="pt-1">
              <Link
                href="/bookings"
                className="group inline-flex items-center justify-center gap-3 w-full sm:w-auto py-4 px-8 rounded-2xl font-bold text-sm text-white shadow-lg hover:brightness-110 transition-all active:scale-[0.98]"
                style={{
                  backgroundColor: primaryColor,
                  boxShadow: `0 12px 28px -8px ${primaryColor}66`,
                }}
              >
                <span>Schedule a Pickup</span>
                <ArrowRightIcon className="w-4 h-4 stroke-[2.5] group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          </motion.div>
        </div>

        {/* --- 3. THREE-PILLAR BENEFITS BENTO --- */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          {laundryBenefits.map((benefit, i) => (
            <motion.article
              key={i}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ delay: i * 0.1, duration: 0.55 }}
              className="group p-7 sm:p-9 lg:p-10 rounded-3xl bg-white dark:bg-[#0e1420] border border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs hover:shadow-xl dark:hover:shadow-[0_20px_50px_-15px_rgba(0,0,0,0.7)] transition-all duration-300 relative overflow-hidden flex flex-col justify-between"
            >
              <div>
                {/* Top Icon + Step Number */}
                <div className="flex items-center justify-between gap-4 mb-7">
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center transition-transform duration-300 group-hover:scale-105"
                    style={{ backgroundColor: `${primaryColor}15` }}
                  >
                    <benefit.Icon
                      className="w-7 h-7"
                      style={{ color: primaryColor }}
                    />
                  </div>

                  <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400">
                    {benefit.step} • {benefit.metric}
                  </span>
                </div>

                <EditableElement
                  targetId={`drycleaning.home.benefits.items.${i}.title`}
                  label={`Benefit ${i + 1} Title`}
                >
                  <h4 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-3">
                    {benefit.title}
                  </h4>
                </EditableElement>

                <EditableElement
                  targetId={`drycleaning.home.benefits.items.${i}.description`}
                  label={`Benefit ${i + 1} Description`}
                  type="textarea"
                >
                  <p className="text-slate-600 dark:text-slate-400 text-sm sm:text-[15px] leading-relaxed">
                    {benefit.description}
                  </p>
                </EditableElement>
              </div>

              {/* Animated Bottom Progress Rule */}
              <div className="mt-8 pt-4">
                <div className="h-[2px] w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full w-12 group-hover:w-full transition-all duration-500 rounded-full"
                    style={{ backgroundColor: primaryColor }}
                  />
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}