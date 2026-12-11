"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeftIcon, ChevronRightIcon, ArrowRightIcon } from "@heroicons/react/24/outline";
import {
  ThemeTokens,
  SectionStyle,
  ContentDestination,
  HeroVisualConfig,
} from "@/types/website-builder";
import { useEditableContent } from "@/contexts/EditableContentContext";
import { resolveContentDestination } from "@/lib/website-builder/destination-registry";
import { normalizeHeroVisualConfig } from "@/lib/website-builder/hero-visual-config";

interface HeroSlide {
  id: string;
  eyebrow?: string;
  title: string;
  description?: string;
  primaryButtonText?: string;
  ctaText?: string;
  primaryButtonUrl?: string;
  ctaLink?: string;
  destination?: ContentDestination | null;
  secondaryButtonText?: string;
  secondaryButtonUrl?: string;
  imageUrl: string;
  backgroundImageUrl?: string;
  heroVisualConfig?: HeroVisualConfig;
  productImageUrl?: string;
  secondaryImageUrl?: string;
  productImagePosition?: string;
  secondaryImagePosition?: string;
  imagePosition?: string;
  productImageFit?: "cover" | "contain";
  secondaryImageFit?: "cover" | "contain";
  productImageSize?: "small" | "medium" | "large";
  secondaryImageSize?: "small" | "medium" | "large";
  showProductImage?: boolean;
  showSecondaryImage?: boolean;
  listingTitle?: string;
  listingDescription?: string;
  listingPrice?: number | null;
  titleMode?: "listing" | "custom";
  descriptionMode?: "listing" | "custom";
  badgeText?: string;
  headline?: string;
  subline?: string;
}

const ROLE_SIZE_WIDTH: Record<"small" | "medium" | "large", string> = {
  small: "24%",
  medium: "34%",
  large: "44%",
};

const SUPPORTING_PLACEMENT: Record<string, React.CSSProperties> = {
  "top-left": { top: "6%", left: "6%" },
  "top-center": { top: "6%", left: "50%", transform: "translateX(-50%)" },
  "top-right": { top: "6%", right: "6%" },
  "center-left": { top: "50%", left: "6%", transform: "translateY(-50%)" },
  center: { top: "50%", left: "50%", transform: "translate(-50%, -50%)" },
  "center-right": { top: "50%", right: "6%", transform: "translateY(-50%)" },
  "bottom-left": { bottom: "6%", left: "6%" },
  "bottom-center": { bottom: "6%", left: "50%", transform: "translateX(-50%)" },
  "bottom-right": { bottom: "6%", right: "6%" },
};

interface HeroSectionProps {
  content: {
    variant?: "slider" | "split" | "centered" | "minimal" | "banner";
    slides?: HeroSlide[];
    autoplay?: boolean;
    autoplayIntervalMs?: number;
  };
  styles?: SectionStyle;
  theme: ThemeTokens;
  isEditorPreview?: boolean;
}

export default function HeroSection({
  content,
  styles = {},
  theme,
  isEditorPreview = false,
}: HeroSectionProps) {
  const { buildUrl, tenantSlug } = useEditableContent();
  const slides = content.slides?.length ? content.slides : [];
  const variant = content.variant || "slider";
  const [currentSlide, setCurrentSlide] = useState(0);

  const nextSlide = useCallback(() => {
    if (slides.length > 1) {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    if (slides.length > 1) {
      setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);
    }
  }, [slides.length]);

  useEffect(() => {
    if (isEditorPreview || variant !== "slider" || slides.length <= 1 || content.autoplay === false) return;
    const timer = setInterval(nextSlide, content.autoplayIntervalMs || 5000);
    return () => clearInterval(timer);
  }, [isEditorPreview, variant, slides.length, content.autoplay, content.autoplayIntervalMs, nextSlide]);

  if (!slides.length) {
    return (
      <div className="py-20 text-center bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
        No hero slides configured.
      </div>
    );
  }

  const activeSlide = slides[currentSlide] || slides[0];
  const visual = normalizeHeroVisualConfig(activeSlide.heroVisualConfig, {
    showProductImage: activeSlide.showProductImage,
    showSecondaryImage: activeSlide.showSecondaryImage,
    imagePosition: activeSlide.imagePosition,
    productImagePosition: activeSlide.productImagePosition,
    secondaryImagePosition: activeSlide.secondaryImagePosition,
    productImageFit: activeSlide.productImageFit,
    secondaryImageFit: activeSlide.secondaryImageFit,
  });
  const displayTitle =
    activeSlide.titleMode === "listing"
      ? activeSlide.listingTitle || activeSlide.destination?.entityTitle || activeSlide.title || activeSlide.headline
      : activeSlide.title || activeSlide.headline;
  const displayDescription =
    activeSlide.descriptionMode === "listing"
      ? activeSlide.listingDescription || activeSlide.description || activeSlide.subline || ""
      : activeSlide.description || activeSlide.subline || "";
  const primaryButtonText = activeSlide.primaryButtonText || activeSlide.ctaText;
  const configuredBackground =
    activeSlide.backgroundImageUrl || activeSlide.imageUrl || "";
  const primaryImage =
    activeSlide.productImageUrl || activeSlide.destination?.entityImage || "";
  const backgroundImage = visual.background.visible
    ? configuredBackground || (!activeSlide.heroVisualConfig ? primaryImage : "")
    : "";
  const supportingImage = activeSlide.secondaryImageUrl || "";
  const showProductImage = visual.product.visible !== false;
  const showSecondaryImage = visual.supporting.visible !== false;
  const supportingSize = ROLE_SIZE_WIDTH[visual.supporting.size || "small"];
  const supportPlacement =
    activeSlide.heroVisualConfig?.supporting?.placement;
  const supportPlacementStyle = supportPlacement
    ? SUPPORTING_PLACEMENT[supportPlacement]
    : undefined;
  const productSize =
    activeSlide.heroVisualConfig?.product?.size
      ? ROLE_SIZE_WIDTH[visual.product.size || "medium"]
      : undefined;
  const supportingSizeOverride =
    activeSlide.heroVisualConfig?.supporting?.size
      ? supportingSize
      : undefined;
  const splitImage = showProductImage
    ? primaryImage || backgroundImage
    : backgroundImage;
  const minimalImage =
    showProductImage && primaryImage ? primaryImage : backgroundImage;
  const resolvedPrimary = resolveContentDestination({
    destination: activeSlide.destination,
    legacyCtaLink: activeSlide.primaryButtonUrl || activeSlide.ctaLink,
    tenantSlug,
  });
  const primaryHref = resolvedPrimary.url || buildUrl(resolvedPrimary.relativePath);
  const secondaryHref = buildUrl(activeSlide.secondaryButtonUrl || "/about");

  // 1. SPLIT VARIANT
  if (variant === "split") {
    return (
      <section className="relative overflow-hidden py-12 lg:py-20 bg-white dark:bg-zinc-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6 text-left">
            {activeSlide.eyebrow && (
              <span
                className="inline-block text-xs uppercase tracking-widest font-bold px-3 py-1 rounded-full"
                style={{
                  backgroundColor: `${theme.primaryColor}1A`,
                  color: theme.primaryColor,
                }}
              >
                {activeSlide.eyebrow}
              </span>
            )}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-zinc-900 dark:text-white leading-[1.1]">
              {displayTitle}
            </h1>
            {displayDescription && (
              <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-300 max-w-xl leading-relaxed">
                {displayDescription}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-4 pt-2">
              {primaryButtonText && (
                <Link
                  href={primaryHref}
                  target={resolvedPrimary.openInNewTab ? "_blank" : undefined}
                  rel={resolvedPrimary.openInNewTab ? "noopener noreferrer" : undefined}
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold text-white shadow-lg transition-transform hover:-translate-y-0.5"
                  style={{
                    backgroundColor: theme.primaryColor,
                    borderRadius: theme.buttonRadius === "full" ? "9999px" : theme.buttonRadius === "lg" ? "12px" : "6px",
                  }}
                >
                  <span>{primaryButtonText}</span>
                  <ArrowRightIcon className="w-4 h-4" />
                </Link>
              )}
              {activeSlide.secondaryButtonText && (
                <Link
                  href={secondaryHref}
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold text-zinc-800 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition"
                  style={{
                    borderRadius: theme.buttonRadius === "full" ? "9999px" : theme.buttonRadius === "lg" ? "12px" : "6px",
                  }}
                >
                  {activeSlide.secondaryButtonText}
                </Link>
              )}
            </div>
          </div>
          <div className="relative aspect-4/3 sm:aspect-16/10 rounded-2xl overflow-hidden shadow-2xl">
            {splitImage && (
              <img
                src={splitImage}
                alt={displayTitle}
                className={`w-full h-full ${visual.product.fit === "contain" ? "object-contain" : "object-cover"}`}
                style={{ objectPosition: visual.product.position || "center", opacity: visual.product.opacity }}
              />
            )}
            {showSecondaryImage && supportingImage && (
              <img
                src={supportingImage}
                alt=""
                aria-hidden="true"
                className={`absolute ${supportPlacementStyle ? "" : "bottom-3 left-3"} ${visual.supporting.fit === "contain" ? "object-contain" : "object-cover"} max-h-1/3 rounded-xl border-2 border-white shadow-xl`}
                style={{
                  ...supportPlacementStyle,
                  width: supportingSizeOverride || "25%",
                  objectPosition: visual.supporting.position || "center",
                  opacity: visual.supporting.opacity,
                }}
              />
            )}
            {activeSlide.badgeText && (
              <div className="absolute top-4 right-4 bg-white/90 dark:bg-black/80 backdrop-blur-md px-3.5 py-1.5 rounded-full text-xs font-bold text-zinc-900 dark:text-white shadow">
                {activeSlide.badgeText}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  // 2. CENTERED / EDITORIAL VARIANT
  if (variant === "centered") {
    return (
      <section className="relative overflow-hidden py-16 sm:py-24 lg:py-32 bg-zinc-950 text-white text-center">
        <div className="absolute inset-0 z-0">
          {backgroundImage && (
            <img
              src={backgroundImage}
              alt=""
              aria-hidden="true"
              className="w-full h-full filter brightness-75 scale-105"
              style={{
                objectFit: visual.background.fit || "cover",
                objectPosition: visual.background.position || "center",
                opacity: visual.background.opacity ?? 0.35,
              }}
            />
          )}
          <div className="absolute inset-0 bg-linear-to-b from-black/60 via-black/40 to-black/80" />
        </div>
        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
          {activeSlide.eyebrow && (
            <span
              className="inline-block text-xs uppercase tracking-widest font-bold px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md text-white border border-white/20"
            >
              {activeSlide.eyebrow}
            </span>
          )}
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white leading-[1.05]">
            {displayTitle}
          </h1>
          {displayDescription && (
            <p className="text-base sm:text-xl text-zinc-300 max-w-2xl mx-auto leading-relaxed">
              {displayDescription}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
            {primaryButtonText && (
              <Link
                href={primaryHref}
                target={resolvedPrimary.openInNewTab ? "_blank" : undefined}
                rel={resolvedPrimary.openInNewTab ? "noopener noreferrer" : undefined}
                className="inline-flex items-center gap-2 px-8 py-4 text-base font-bold text-white shadow-xl transition-transform hover:scale-105"
                style={{
                  backgroundColor: theme.primaryColor,
                  borderRadius: theme.buttonRadius === "full" ? "9999px" : "12px",
                }}
              >
                <span>{primaryButtonText}</span>
                <ArrowRightIcon className="w-5 h-5" />
              </Link>
            )}
          </div>
          {showProductImage && primaryImage && (
            <img
              src={primaryImage}
              alt={displayTitle}
              className={`mx-auto mt-8 w-auto rounded-2xl ${visual.product.fit === "contain" ? "object-contain" : "object-cover"}`}
              style={{
                objectPosition: visual.product.position || "center",
                maxHeight: productSize || "16rem",
                opacity: visual.product.opacity,
              }}
            />
          )}
          {showSecondaryImage && supportingImage && (
            <img
              src={supportingImage}
              alt=""
              aria-hidden="true"
              className={`absolute z-20 rounded-xl border-2 border-white shadow-xl ${visual.supporting.fit === "contain" ? "object-contain" : "object-cover"}`}
              style={{
                ...supportPlacementStyle,
                width: supportingSizeOverride || "clamp(4rem, 12vw, 8rem)",
                maxHeight: "34%",
                objectPosition: visual.supporting.position || "center",
                opacity: visual.supporting.opacity,
              }}
            />
          )}
        </div>
      </section>
    );
  }

  if (variant === "minimal") {
    return (
      <section className="relative overflow-hidden bg-white dark:bg-zinc-950 py-12 sm:py-16">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 md:grid-cols-2 lg:px-8">
          <div className="space-y-5">
            {activeSlide.eyebrow && (
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: theme.primaryColor }}>
                {activeSlide.eyebrow}
              </p>
            )}
            <h1 className="text-4xl font-black leading-tight tracking-tight text-zinc-900 dark:text-white sm:text-5xl">
              {displayTitle}
            </h1>
            {displayDescription && (
              <p className="max-w-xl text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
                {displayDescription}
              </p>
            )}
            {primaryButtonText && (
              <Link
                href={primaryHref}
                target={resolvedPrimary.openInNewTab ? "_blank" : undefined}
                rel={resolvedPrimary.openInNewTab ? "noopener noreferrer" : undefined}
                className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white"
                style={{ backgroundColor: theme.primaryColor }}
              >
                {primaryButtonText}
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            )}
          </div>
          {(showProductImage && primaryImage || supportingImage || backgroundImage) && (
            <div className="relative mx-auto aspect-square w-full max-w-md">
              {minimalImage && (
                <img
                  src={minimalImage}
                  alt={displayTitle}
                  className={`h-full w-full rounded-3xl ${primaryImage && visual.product.fit === "contain" ? "object-contain" : "object-cover"}`}
                  style={{
                    objectPosition: visual.product.position || visual.background.position || "center",
                    opacity: visual.product.opacity,
                    transform: productSize ? `scale(${productSize === "24%" ? 0.75 : productSize === "34%" ? 0.9 : 1})` : undefined,
                  }}
                />
              )}
              {showSecondaryImage && supportingImage && (
                <img
                  src={supportingImage}
                  alt=""
                  aria-hidden="true"
                  className={`absolute rounded-2xl border-4 border-white shadow-xl dark:border-zinc-950 ${visual.supporting.fit === "contain" ? "object-contain" : "object-cover"} ${supportPlacementStyle ? "" : "-bottom-3 -right-3"}`}
                  style={{
                    ...supportPlacementStyle,
                    width: supportingSizeOverride || "33.333%",
                    height: supportingSizeOverride || "33.333%",
                    objectPosition: visual.supporting.position || "center",
                    opacity: visual.supporting.opacity,
                  }}
                />
              )}
            </div>
          )}
        </div>
      </section>
    );
  }

  // 3. FULL SLIDER VARIANT (DEFAULT)
  return (
    <section className="relative w-full h-[60vh] sm:h-[75vh] lg:h-[85vh] min-h-[460px] overflow-hidden bg-black select-none">
      <AnimatePresence initial={false} mode="wait">
        <motion.div
          key={activeSlide.id || currentSlide}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }}
          className="absolute inset-0 w-full h-full"
        >
          {/* Background Image & Ambient Gradient */}
          {backgroundImage && (
            <img
              src={backgroundImage}
              alt=""
              aria-hidden="true"
              className="w-full h-full filter brightness-90"
              style={{
                objectFit: visual.background.fit || "cover",
                objectPosition: visual.background.position || "center",
                opacity: visual.background.opacity,
              }}
            />
          )}
          <div className="absolute inset-0 bg-linear-to-r from-black/85 via-black/50 to-transparent" />
          <div className="absolute inset-0 bg-linear-to-t from-black/60 via-transparent to-black/20" />

          {/* Slide Content Box */}
          <div className="absolute inset-0 flex items-center">
            <div className="max-w-7xl mx-auto px-6 sm:px-10 lg:px-12 w-full">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2, duration: 0.5 }}
                className="max-w-2xl space-y-4 sm:space-y-6"
              >
                {activeSlide.eyebrow && (
                  <span
                    className="inline-block text-xs uppercase tracking-widest font-bold px-3 py-1 rounded-full text-white bg-white/20 backdrop-blur-md border border-white/20"
                  >
                    {activeSlide.eyebrow}
                  </span>
                )}

                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white uppercase leading-[1.1] drop-shadow-md">
                  {displayTitle}
                </h1>

                {displayDescription && (
                  <p className="text-sm sm:text-base lg:text-lg text-zinc-200 max-w-lg leading-relaxed drop-shadow">
                    {displayDescription}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {primaryButtonText && (
                    <Link
                      href={primaryHref}
                      target={resolvedPrimary.openInNewTab ? "_blank" : undefined}
                      rel={resolvedPrimary.openInNewTab ? "noopener noreferrer" : undefined}
                      className="inline-flex items-center gap-2 px-6 sm:px-8 py-3 sm:py-3.5 text-sm sm:text-base font-bold text-white shadow-xl hover:opacity-95 transition-transform hover:-translate-y-0.5"
                      style={{
                        backgroundColor: theme.primaryColor,
                        borderRadius: theme.buttonRadius === "full" ? "9999px" : "12px",
                      }}
                    >
                      <span>{primaryButtonText}</span>
                      <ArrowRightIcon className="w-4 h-4" />
                    </Link>
                  )}
                  {activeSlide.secondaryButtonText && (
                    <Link
                      href={secondaryHref}
                      className="inline-flex items-center gap-2 px-6 sm:px-7 py-3 sm:py-3.5 text-sm sm:text-base font-bold text-white bg-white/20 backdrop-blur-md hover:bg-white/30 border border-white/30 transition"
                      style={{
                        borderRadius: theme.buttonRadius === "full" ? "9999px" : "12px",
                      }}
                    >
                      {activeSlide.secondaryButtonText}
                    </Link>
                  )}
                </div>
                {showProductImage && primaryImage && (
                  <div className="absolute right-6 top-1/2 z-10 hidden h-3/4 w-2/5 -translate-y-1/2 sm:block lg:right-12 lg:w-1/3">
                    <img
                      src={primaryImage}
                      alt={displayTitle}
                      className={`h-full w-full ${visual.product.fit === "contain" ? "object-contain" : "object-cover"}`}
                      style={{
                        objectPosition: visual.product.position || "center",
                        opacity: visual.product.opacity,
                        transform: productSize ? `scale(${productSize === "24%" ? 0.75 : productSize === "34%" ? 0.9 : 1})` : undefined,
                      }}
                    />
                  </div>
                )}
                {showSecondaryImage && supportingImage && (
                  <img
                    src={supportingImage}
                    alt=""
                    aria-hidden="true"
                    className={`absolute z-10 rounded-xl border-2 border-white ${visual.supporting.fit === "contain" ? "object-contain" : "object-cover"} shadow-xl ${supportPlacementStyle ? "" : "bottom-5 right-5 sm:bottom-8 sm:right-8"}`}
                    style={{
                      ...supportPlacementStyle,
                      width: supportingSizeOverride || undefined,
                      height: supportingSizeOverride || undefined,
                      objectPosition: visual.supporting.position || "center",
                      opacity: visual.supporting.opacity,
                    }}
                  />
                )}
              </motion.div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Navigation Arrows for Slider */}
      {slides.length > 1 && (
        <div className="absolute bottom-6 right-6 sm:bottom-10 sm:right-12 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={prevSlide}
            aria-label="Previous Slide"
            className="p-3 rounded-full bg-white/20 hover:bg-white/40 text-white backdrop-blur-md border border-white/20 transition"
          >
            <ChevronLeftIcon className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={nextSlide}
            aria-label="Next Slide"
            className="p-3 rounded-full bg-white/20 hover:bg-white/40 text-white backdrop-blur-md border border-white/20 transition"
          >
            <ChevronRightIcon className="w-5 h-5" />
          </button>
        </div>
      )}
    </section>
  );
}
