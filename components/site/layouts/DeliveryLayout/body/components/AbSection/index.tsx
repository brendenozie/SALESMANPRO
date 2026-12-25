'use client';

import React, { useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowUpRightIcon,
  CheckCircleIcon,
  GlobeAltIcon,
  ShieldCheckIcon,
  ClockIcon,
  TruckIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import { EditableElement } from "@/contexts/EditableContentContext";
import { ownText, useThemeContent } from "@/components/site/layouts/DeliveryLayout/logisticsSite";

interface HeroSlide {
  imageUrl?: string;
}

interface StoreFormData {
  name?: string;
  tagline?: string;
  description?: string;
  themeSettings?: {
    primaryColor?: string;
  };
  heroSlides?: HeroSlide[];
  bannerUrl?: string;
  sectionSubtitle?: string;
  sectionDescription?: string;
  sectionTitle?: string;
}

const FEATURES = [
  {
    icon: CheckCircleIcon,
    label: "Prices before you book",
    detail: "See what a delivery costs, or ask us for a price",
  },
  {
    icon: GlobeAltIcon,
    label: "Follow it online",
    detail: "Each step from pickup to handover is recorded",
  },
  {
    icon: ShieldCheckIcon,
    label: "Handover by PIN",
    detail: "Your parcel is released only to the right person",
  },
  {
    icon: ClockIcon,
    label: "Updates as it moves",
    detail: "We message you when something changes",
  },
];

export default function AbSection({ storeFormData }: { storeFormData: StoreFormData }) {
  const {
    name = "",
    description,
    themeSettings,
    heroSlides = [],
    bannerUrl,
  } = storeFormData || {};
  const sectionSubtitle = ownText(storeFormData?.sectionSubtitle);
  const sectionDescription = ownText(storeFormData?.sectionDescription);
  const sectionTitle = ownText(storeFormData?.sectionTitle);

  const primaryColor = themeSettings?.primaryColor || "#f7941d";
  const { isEditor, storeUrl, hasOwn } = useThemeContent();
  // Years in business are the owner's to state.
  const showYears = isEditor || hasOwn("home.about.badgeYears");

  // Logistics-specific fallbacks + distinct indexing so sub1 & sub2 never duplicate
  const images = useMemo(() => {
    const slideImgs = heroSlides.map((s) => s.imageUrl).filter(Boolean) as string[];
    const fallbacks = {
      main: "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1000&q=80",
      sub1: "https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=800&q=80",
      sub2: "https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=800&q=80",
    };

    return {
      main: bannerUrl || slideImgs[0] || fallbacks.main,
      sub1: (bannerUrl ? slideImgs[0] : slideImgs[1]) || fallbacks.sub1,
      sub2: (bannerUrl ? slideImgs[1] : slideImgs[2]) || fallbacks.sub2,
    };
  }, [heroSlides, bannerUrl]);

  return (
    <section
      id="about"
      className="relative overflow-hidden bg-white dark:bg-slate-950 py-16 sm:py-24 lg:py-32"
    >
      {/* Subtle Technical Grid & Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.03]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #0f172a 1px, transparent 1px), linear-gradient(to bottom, #0f172a 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 -z-10 h-full w-1/2 translate-x-1/4 -skew-x-12 bg-slate-50/90 dark:bg-slate-800/60"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 -z-10 h-80 w-80 rounded-full blur-3xl opacity-15"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-12 sm:gap-16 lg:grid-cols-12 lg:gap-14">

          {/* --- LEFT COLUMN: RESPONSIVE LOGISTICS VISUAL COLLAGE --- */}
          <div className="relative lg:col-span-6">
            <div className="relative mx-auto max-w-xl lg:max-w-none">
              {/* Decorative Offset Frame */}
              <div
                aria-hidden="true"
                className="absolute -inset-2 sm:-inset-3 -z-10 translate-x-2 translate-y-2 sm:translate-x-3 sm:translate-y-3 rounded-3xl border-2 transition-transform duration-500"
                style={{ borderColor: `${primaryColor}33` }}
              />

              <div className="grid grid-cols-12 gap-3 sm:gap-4">
                {/* Primary Hero Frame */}
                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.6 }}
                  className="group relative col-span-8 overflow-hidden rounded-2xl sm:rounded-3xl border-4 border-white dark:border-slate-800 bg-slate-100 dark:bg-slate-800 shadow-xl aspect-[4/5]"
                >
                  <EditableElement
                    targetId="home.about.mainImage"
                    field="imageUrl"
                    label="About Main Image"
                    type="image"
                    defaultContent={images.main}
                    className="block h-full w-full"
                  >
                    <Image
                      src={images.main}
                      alt={`${name} supply chain and warehouse operations`}
                      fill
                      sizes="(max-width: 768px) 66vw, 35vw"
                      className="object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  </EditableElement>
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                  <div className="pointer-events-none absolute bottom-3 left-3 sm:bottom-5 sm:left-5 flex items-center gap-2 rounded-full bg-slate-950/80 px-3 py-1.5 backdrop-blur-md">
                    <span
                      className="h-2 w-2 rounded-full animate-pulse"
                      style={{ backgroundColor: primaryColor }}
                    />
                    <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-white">
                      {name || "Our team"}
                    </span>
                  </div>
                </motion.div>

                {/* Stacked Secondary Frames */}
                <div className="col-span-4 flex flex-col justify-between gap-3 sm:gap-4">
                  <motion.div
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.6, delay: 0.15 }}
                    className="group relative flex-1 overflow-hidden rounded-2xl border-4 border-white dark:border-slate-800 bg-slate-100 dark:bg-slate-800 shadow-lg aspect-square"
                  >
                    <EditableElement
                      targetId="home.about.subImage1"
                      field="imageUrl"
                      label="About Sub Image 1"
                      type="image"
                      defaultContent={images.sub1}
                      className="block h-full w-full"
                    >
                      <Image
                        src={images.sub1}
                        alt="Freight transport fleet"
                        fill
                        sizes="(max-width: 768px) 33vw, 18vw"
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    </EditableElement>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.6, delay: 0.3 }}
                    className="group relative flex-1 overflow-hidden rounded-2xl border-4 border-white dark:border-slate-800 bg-slate-100 dark:bg-slate-800 shadow-lg aspect-square"
                  >
                    <EditableElement
                      targetId="home.about.subImage2"
                      field="imageUrl"
                      label="About Sub Image 2"
                      type="image"
                      defaultContent={images.sub2}
                      className="block h-full w-full"
                    >
                      <Image
                        src={images.sub2}
                        alt="Global cargo container logistics"
                        fill
                        sizes="(max-width: 768px) 33vw, 18vw"
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    </EditableElement>
                  </motion.div>
                </div>
              </div>

              {/* Proportional Floating Experience Card */}
              {showYears && <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, delay: 0.35 }}
                className="mt-4 sm:mt-0 sm:absolute sm:-bottom-6 sm:right-4 lg:-right-4 z-20"
              >
                <div className="flex items-center gap-3.5 rounded-2xl border border-slate-800 bg-slate-950 px-5 py-3.5 text-white shadow-2xl">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${primaryColor}22`, color: primaryColor }}
                  >
                    <TruckIcon className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <EditableElement
                        targetId="home.about.badgeYears"
                        field="badgeYears"
                        label="Experience Years"
                        type="text"
                        defaultContent="20+"
                        inline
                      >
                        <span className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                          20+
                        </span>
                      </EditableElement>
                      <span
                        className="text-xs font-extrabold uppercase tracking-wider"
                        style={{ color: primaryColor }}
                      >
                        Years
                      </span>
                    </div>
                    <EditableElement
                      targetId="home.about.badgeLabel"
                      field="badgeLabel"
                      label="Experience Label"
                      type="text"
                      defaultContent="Logistics Mastery"
                      inline
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                        Logistics Mastery
                      </p>
                    </EditableElement>
                  </div>
                </div>
              </motion.div>}
            </div>
          </div>

          {/* --- RIGHT COLUMN: EDITORIAL NARRATIVE & PROOF --- */}
          <div className="space-y-7 sm:space-y-8 lg:col-span-6">
            <div className="space-y-4 sm:space-y-5">
              {/* Eyebrow Pill */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="inline-flex items-center gap-2.5 rounded-full px-4 py-1.5"
                style={{ backgroundColor: `${primaryColor}15`, color: primaryColor }}
              >
                <span className="relative flex h-2 w-2">
                  <span
                    className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
                    style={{ backgroundColor: primaryColor }}
                  />
                  <span
                    className="relative inline-flex h-2 w-2 rounded-full"
                    style={{ backgroundColor: primaryColor }}
                  />
                </span>
                <span className="text-[11px] font-extrabold uppercase tracking-[0.2em]">
                  <EditableElement
                    targetId="home.about.subtitle"
                    field="subtitle"
                    label="About Subtitle"
                    type="text"
                    defaultContent={sectionSubtitle || "About Us"}
                  >
                    {sectionSubtitle || "About Us"}
                  </EditableElement>
                </span>
              </motion.div>

              {/* Proportional Fluid Heading */}
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950 dark:text-white leading-[1.08]">
                <EditableElement
                  targetId="home.about.title"
                  field="title"
                  label="About Title"
                  type="text"
                  defaultContent={sectionTitle || "Moving What Matters"}
                >
                  {sectionTitle ? (
                    sectionTitle
                  ) : (
                    <>
                      Moving Commerce{" "}
                      <span className="block sm:inline" style={{ color: primaryColor }}>
                        Beyond Boundaries
                      </span>
                    </>
                  )}
                </EditableElement>
              </h2>

              {/* Value Proposition Callout */}
              <blockquote
                className="border-l-4 pl-4 sm:pl-5 text-base sm:text-lg font-semibold leading-relaxed text-slate-800 dark:text-white"
                style={{ borderColor: primaryColor }}
              >
                <EditableElement
                  targetId="home.about.quote"
                  field="quote"
                  label="About Quote"
                  type="text"
                  defaultContent={
                    sectionDescription ||
                    "From one parcel to a full load: you see the price first, and follow it all the way."
                  }
                >
                  {sectionDescription ||
                    "From one parcel to a full load: you see the price first, and follow it all the way."}
                </EditableElement>
              </blockquote>

              {/* Supporting Body Copy */}
              <p className="text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                <EditableElement
                  targetId="home.about.description"
                  field="description"
                  label="About Description"
                  type="text"
                  defaultContent={
                    description ||
                    `${name} was built on operational discipline and customer-first execution. From urgent last-mile parcels to scheduled commercial freight, our dispatchers and fleet specialists engineer every route for safety, speed, and accountability.`
                  }
                >
                  {description ||
                    `${name} was built on operational discipline and customer-first execution. From urgent last-mile parcels to scheduled commercial freight, our dispatchers and fleet specialists engineer every route for safety, speed, and accountability.`}
                </EditableElement>
              </p>
            </div>

            {/* Value Pillars Grid (1 col on narrow mobile, 2 cols on sm+) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3.5">
              {FEATURES.map((item, i) => (
                <div
                  key={item.label}
                  className="group flex items-start gap-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-3.5 sm:p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 dark:hover:border-slate-500 hover:bg-white dark:hover:bg-slate-800 hover:shadow-md"
                >
                  <div
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105"
                    style={{ backgroundColor: `${primaryColor}18`, color: primaryColor }}
                  >
                    <item.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <EditableElement
                      targetId={`home.about.features.${i}.label`}
                      field="label"
                      label={`Feature #${i + 1} Label`}
                      type="text"
                      defaultContent={item.label}
                      inline
                    >
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {item.label}
                      </h3>
                    </EditableElement>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-snug">
                      {item.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Action Bar: Primary Story CTA + Secondary Quote/Track Action */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <Link
                href={storeUrl("/logistics/about")}
                className="group inline-flex h-12 sm:h-12 w-full sm:w-auto items-center justify-center gap-2.5 rounded-full bg-slate-950 px-7 text-xs sm:text-sm font-bold uppercase tracking-wider text-white shadow-lg shadow-slate-950/15 transition-all hover:bg-slate-800 active:scale-[0.99]"
              >
                <EditableElement
                  targetId="home.about.ctaText"
                  field="ctaText"
                  label="About CTA Button"
                  type="text"
                  defaultContent="Explore Our Story"
                >
                  <span>Explore Our Story</span>
                </EditableElement>
                <ArrowUpRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>

              <Link
                href={storeUrl("/logistics/services")}
                className="inline-flex h-12 sm:h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 text-xs sm:text-sm font-bold text-slate-800 dark:text-white transition-colors hover:border-slate-300 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <SparklesIcon className="h-4 w-4" style={{ color: primaryColor }} />
                <span>See Services</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}