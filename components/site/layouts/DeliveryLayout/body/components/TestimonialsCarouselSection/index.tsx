"use client";

import React, { useState, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import {
  StarIcon,
  CheckBadgeIcon,
  ChevronRightIcon,
  ChevronLeftIcon,
  TruckIcon,
} from "@heroicons/react/24/solid";
import { Testimonial } from "@/types/typings";
import { useThemeContent } from "@/components/site/layouts/DeliveryLayout/logisticsSite";
import {
  EditableElement,
  useEditableContent,
} from "@/contexts/EditableContentContext";

interface Props {
  testimonials: Testimonial[];
  storeFormData?: {
    name?: string;
    themeSettings?: {
      primaryColor?: string;
    };
  };
  config?: {
    badge?: string;
    title?: string;
    statValue?: string;
    statLabel?: string;
    visualImage?: string;
  };
}

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 40 : -40,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: {
      x: { type: "spring", stiffness: 320, damping: 30 },
      opacity: { duration: 0.25 },
    },
  },
  exit: (direction: number) => ({
    x: direction < 0 ? 40 : -40,
    opacity: 0,
    transition: {
      x: { type: "spring", stiffness: 320, damping: 30 },
      opacity: { duration: 0.2 },
    },
  }),
};

const DEFAULT_VISUAL =
  "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1000&q=80";

const DEFAULT_AVATAR =
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&q=80";

/** Reviews that came with the first version of this theme or its starting data. Nobody wrote them. */
const isExample = (t: any) => /^(Kimani Ndegwa|Timothy Kimathi)$/.test(String(t?.authorName || t?.author || "")) || !(t?.quote || t?.content);

export default function Testimonials({
  testimonials,
  storeFormData,
  config,
}: Props) {
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const { isEditorMode, isPreviewMode } = useEditableContent();
  const isLiveEditor = isEditorMode && !isPreviewMode;

  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#f7941d";

  const { hasOwn } = useThemeContent();
  const real = (testimonials || []).filter((t) => !isExample(t));
  const data: any[] =
    real.length > 0
      ? real
      : [
          {
            id: "1",
            quote:
              "The precision in their dispatch and cold-chain logistics is unmatched. They don't just deliver freight—they give our supply chain total predictability.",
            authorName: "Kimani Ndegwa",
            authorTitle: "Head of Supply Chain • East Africa FMCG",
            rating: 5,
          },
          {
            id: "2",
            quote:
              "Outstanding execution! Their fleet team consistently hits tight commercial delivery windows with live milestone updates at every checkpoint.",
            authorName: "Timothy Kimathi",
            authorTitle: "Operations Director • Retail Distribution",
            rating: 5,
          },
        ];

  const safeIndex = current >= data.length ? 0 : current;
  const activeItem = data[safeIndex];

  const paginate = (newDirection: number) => {
    setDirection(newDirection);
    setCurrent((prev) => (prev + newDirection + data.length) % data.length);
  };

  // Gentle auto-advance when not hovered/focused and not in visual editor
  useEffect(() => {
    if (isLiveEditor || isPaused || data.length <= 1) return;
    const timer = setInterval(() => {
      setDirection(1);
      setCurrent((prev) => (prev + 1) % data.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [isLiveEditor, isPaused, data.length]);

  const badgeText = config?.badge || "Client Proof & Performance";
  const titleText = config?.title || "Trusted Across Every Mile";
  const statValue = config?.statValue || "Add a figure";
  const statLabel = config?.statLabel || "What it measures";
  const showStat = isEditorMode || Boolean(config?.statValue) || hasOwn("testimonials.statValue");
  const visualImage = config?.visualImage || DEFAULT_VISUAL;

  if (!isEditorMode && real.length === 0) return null;

  return (
    <section
      id="testimonials"
      aria-label="Client testimonials"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative overflow-hidden bg-slate-50/80 dark:bg-slate-800/60 py-16 sm:py-24 lg:py-32"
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
        className="pointer-events-none absolute top-0 right-0 -z-10 h-full w-1/2 translate-x-1/4 -skew-x-12 bg-white dark:bg-slate-900"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 -z-10 h-80 w-80 rounded-full blur-3xl opacity-15"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="container relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        {/* Live Editor Slide Switcher Toolbar */}
        {isLiveEditor && (
          <div className="mb-8 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-slate-950 p-3 text-xs text-white shadow-lg">
            <span
              className="px-1 text-[10px] font-extrabold uppercase tracking-wider"
              style={{ color: primaryColor }}
            >
              Edit Slide:
            </span>
            {data.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setDirection(idx > safeIndex ? 1 : -1);
                  setCurrent(idx);
                }}
                className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold transition-all ${
                  safeIndex === idx
                    ? "text-white shadow-md"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
                style={
                  safeIndex === idx ? { backgroundColor: primaryColor } : undefined
                }
              >
                #{idx + 1}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 items-center gap-12 sm:gap-16 lg:grid-cols-12 lg:gap-14">
          
          {/* --- LEFT COLUMN: LOGISTICS OPERATIONS VISUAL & SLA METRIC --- */}
          <div className="lg:col-span-5">
            <div className="relative mx-auto max-w-md lg:max-w-none">
              {/* Decorative Offset Frame */}
              <div
                aria-hidden="true"
                className="absolute -inset-2 sm:-inset-3 -z-10 translate-x-2 translate-y-2 sm:translate-x-3 sm:translate-y-3 rounded-3xl border-2"
                style={{ borderColor: `${primaryColor}33` }}
              />

              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.6 }}
                className="relative aspect-[4/5] overflow-hidden rounded-2xl sm:rounded-3xl border-4 border-white dark:border-slate-800 bg-slate-200 dark:bg-slate-700 shadow-2xl"
              >
                <EditableElement
                  targetId="delivery.home.testimonials.visualImage"
                  componentKey="TestimonialsCarouselSection"
                  elementKey="visualImage"
                  label="Impact Visual Image"
                  defaultValue={visualImage}
                  type="image"
                >
                  {(val) => (
                    <Image
                      src={val || visualImage}
                      alt="Commercial freight and warehouse fulfillment operations"
                      fill
                      sizes="(max-width: 768px) 92vw, (max-width: 1024px) 60vw, 38vw"
                      className="object-cover"
                    />
                  )}
                </EditableElement>

                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/10 to-transparent" />

                {/* Top-Left Verified Partners Pill */}
                <div className="pointer-events-none absolute top-4 left-4 sm:top-5 sm:left-5 inline-flex items-center gap-2 rounded-full bg-slate-950/80 px-3.5 py-1.5 backdrop-blur-md">
                  <TruckIcon
                    className="h-4 w-4"
                    style={{ color: primaryColor }}
                  />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-white">
                    Enterprise Fleet Partners
                  </span>
                </div>
              </motion.div>

              {/* Overflow-Safe Floating Performance Card */}
              {showStat && (
              <motion.div
                initial={{ opacity: 0, scale: 0.92 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: 0.2, duration: 0.5 }}
                className="mt-4 sm:mt-0 sm:absolute sm:-bottom-6 sm:right-4 lg:-right-4 z-20"
              >
                <div className="flex items-center gap-4 rounded-2xl border border-slate-800 bg-slate-950 px-5 py-4 text-white shadow-2xl">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: `${primaryColor}22`,
                      color: primaryColor,
                    }}
                  >
                    <CheckBadgeIcon className="h-6 w-6" />
                  </div>
                  <div>
                    <EditableElement
                      targetId="delivery.home.testimonials.statValue"
                      componentKey="TestimonialsCarouselSection"
                      elementKey="statValue"
                      label="Stat Value"
                      defaultValue={statValue}
                      type="text"
                    >
                      {(val) => (
                        <p
                          className="text-2xl sm:text-3xl font-black leading-none tabular-nums"
                          style={{ color: primaryColor }}
                        >
                          {val || statValue}
                        </p>
                      )}
                    </EditableElement>
                    <EditableElement
                      targetId="delivery.home.testimonials.statLabel"
                      componentKey="TestimonialsCarouselSection"
                      elementKey="statLabel"
                      label="Stat Label"
                      defaultValue={statLabel}
                      type="text"
                    >
                      {(val) => (
                        <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                          {val || statLabel}
                        </p>
                      )}
                    </EditableElement>
                  </div>
                </div>
              </motion.div>
              )}
            </div>
          </div>

          {/* --- RIGHT COLUMN: SECTION HEADER & TESTIMONIAL CAROUSEL --- */}
          <div className="space-y-7 sm:space-y-9 lg:col-span-7">
            <div className="space-y-4">
              {/* Eyebrow Pill */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="inline-flex items-center gap-2 rounded-full px-4 py-1.5"
                style={{
                  backgroundColor: `${primaryColor}15`,
                  color: primaryColor,
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: primaryColor }}
                />
                <EditableElement
                  targetId="delivery.home.testimonials.badge"
                  componentKey="TestimonialsCarouselSection"
                  elementKey="badge"
                  label="Badge Text"
                  defaultValue={badgeText}
                  type="text"
                >
                  {(val) => (
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.2em]">
                      {val || badgeText}
                    </span>
                  )}
                </EditableElement>
              </motion.div>

              {/* Fluid Proportional Title */}
              <EditableElement
                targetId="delivery.home.testimonials.title"
                componentKey="TestimonialsCarouselSection"
                elementKey="title"
                label="Section Title"
                defaultValue={titleText}
                type="text"
              >
                {(val) => (
                  <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950 dark:text-white leading-[1.08]">
                    {val ? (
                      val
                    ) : (
                      <>
                        Trusted Across{" "}
                        <span style={{ color: primaryColor }}>Every Mile</span>
                      </>
                    )}
                  </h2>
                )}
              </EditableElement>
            </div>

            {/* Carousel Stage */}
            <div className="relative">
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={safeIndex}
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="w-full"
                >
                  <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 sm:p-8 lg:p-10 shadow-sm">
                    {/* Decorative Quote Glyph */}
                    <svg
                      aria-hidden="true"
                      className="mb-4 h-8 w-8 opacity-35"
                      style={{ color: primaryColor }}
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h3.983v10h-9.983z" />
                    </svg>

                    {/* Rating & Verified Shipment Tag */}
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div
                        className="flex items-center gap-1"
                        aria-label={`${activeItem.rating || 5} out of 5 stars`}
                      >
                        {[...Array(5)].map((_, i) => (
                          <StarIcon
                            key={i}
                            className={`h-4 w-4 sm:h-5 sm:w-5 ${
                              i < (activeItem.rating || 5)
                                ? ""
                                : "text-slate-200"
                            }`}
                            style={
                              i < (activeItem.rating || 5)
                                ? { color: primaryColor }
                                : undefined
                            }
                          />
                        ))}
                      </div>

                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                        <CheckBadgeIcon className="h-3.5 w-3.5 text-emerald-600" />
                        Verified Logistics Client
                      </span>
                    </div>

                    {/* Client Testimonial Copy */}
                    <EditableElement
                      targetId={`delivery.home.testimonials.items.${safeIndex}.quote`}
                      componentKey="TestimonialsCarouselSection"
                      elementKey={`items.${safeIndex}.quote`}
                      label="Client Quote"
                      defaultValue={activeItem.quote}
                      type="textarea"
                    >
                      {(val) => (
                        <blockquote className="text-base sm:text-lg lg:text-xl font-medium leading-relaxed text-slate-800 dark:text-white">
                          &ldquo;{val || activeItem.quote}&rdquo;
                        </blockquote>
                      )}
                    </EditableElement>

                    {/* Author Footer */}
                    <div className="mt-6 flex items-center gap-4 border-t border-slate-100 dark:border-slate-800 pt-5">
                      <div
                        className="relative h-12 w-12 sm:h-14 sm:w-14 shrink-0 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ring-2 ring-offset-2"
                        style={{ ["--tw-ring-color" as string]: primaryColor }}
                      >
                        <EditableElement
                          targetId={`delivery.home.testimonials.items.${safeIndex}.avatarUrl`}
                          componentKey="TestimonialsCarouselSection"
                          elementKey={`items.${safeIndex}.avatarUrl`}
                          label="Client Avatar"
                          defaultValue={activeItem.avatarUrl || DEFAULT_AVATAR}
                          type="image"
                        >
                          {(val) => (
                            <Image
                              src={val || activeItem.avatarUrl || DEFAULT_AVATAR}
                              alt={activeItem.authorName || "Client Avatar"}
                              fill
                              sizes="56px"
                              className="object-cover"
                            />
                          )}
                        </EditableElement>
                      </div>

                      <div className="min-w-0">
                        <EditableElement
                          targetId={`delivery.home.testimonials.items.${safeIndex}.authorName`}
                          componentKey="TestimonialsCarouselSection"
                          elementKey={`items.${safeIndex}.authorName`}
                          label="Author Name"
                          defaultValue={activeItem.authorName}
                          type="text"
                        >
                          {(val) => (
                            <h3 className="truncate text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
                              {val || activeItem.authorName}
                            </h3>
                          )}
                        </EditableElement>

                        <EditableElement
                          targetId={`delivery.home.testimonials.items.${safeIndex}.authorTitle`}
                          componentKey="TestimonialsCarouselSection"
                          elementKey={`items.${safeIndex}.authorTitle`}
                          label="Author Title"
                          defaultValue={activeItem.authorTitle}
                          type="text"
                        >
                          {(val) => (
                            <p
                              className="mt-0.5 truncate text-xs font-bold uppercase tracking-wider"
                              style={{ color: primaryColor }}
                            >
                              {val || activeItem.authorTitle}
                            </p>
                          )}
                        </EditableElement>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Carousel Controls & Interactive Pagination */}
            <div className="flex items-center justify-between gap-4 pt-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => paginate(-1)}
                  aria-label="Previous testimonial"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm transition-all hover:border-slate-950 hover:bg-slate-950 hover:text-white active:scale-95"
                >
                  <ChevronLeftIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => paginate(1)}
                  aria-label="Next testimonial"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-950 text-white shadow-sm transition-all hover:opacity-90 active:scale-95"
                >
                  <ChevronRightIcon className="h-5 w-5" />
                </button>
                <span className="ml-1 text-xs font-bold tabular-nums text-slate-400">
                  {String(safeIndex + 1).padStart(2, "0")} /{" "}
                  {String(data.length).padStart(2, "0")}
                </span>
              </div>

              {/* Clickable Progress Dots */}
              <div
                className="flex items-center gap-2"
                role="tablist"
                aria-label="Choose testimonial slide"
              >
                {data.map((item, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={item.id || idx}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`View testimonial ${idx + 1}`}
                      onClick={() => {
                        setDirection(idx > safeIndex ? 1 : -1);
                        setCurrent(idx);
                      }}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        isActive ? "w-8" : "w-2 bg-slate-300 hover:bg-slate-400"
                      }`}
                      style={
                        isActive ? { backgroundColor: primaryColor } : undefined
                      }
                    />
                  );
                })}
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}