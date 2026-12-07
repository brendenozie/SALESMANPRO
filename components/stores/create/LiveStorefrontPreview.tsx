"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ErrorBoundary } from "react-error-boundary";
import {
  ComputerDesktopIcon,
  DevicePhoneMobileIcon,
  EyeIcon,
  XMarkIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import { StoreForm } from "@/types/typings";
import { resolveCanonicalTemplate } from "@/lib/website-builder/template-registry";
import { compileWebsiteFromCompany } from "@/lib/website-builder/template-compiler";
import { generateMonogramLogoDataUrl } from "@/lib/stores/pre-publish-audit";

const AuthenticTemplateRenderer = dynamic(
  () => import("@/components/website-builder/AuthenticTemplateRenderer"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[420px] flex flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-900 text-zinc-400 gap-3 p-8">
        <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-600 rounded-full animate-spin" />
        <p className="text-xs font-semibold">Rendering live theme preview...</p>
      </div>
    ),
  }
);

interface LiveStorefrontPreviewProps {
  form: StoreForm;
  onClose?: () => void;
  isModal?: boolean;
}

const DESKTOP_VIRTUAL_WIDTH = 1280;
const MOBILE_VIRTUAL_WIDTH = 390;

export default function LiveStorefrontPreview({
  form,
  onClose,
  isModal = false,
}: LiveStorefrontPreviewProps) {
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [debouncedForm, setDebouncedForm] = useState<StoreForm>(form);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(480);

  // Debounce live form updates (250ms) so typing stays 60fps
  useEffect(() => {
    const t = setTimeout(() => setDebouncedForm(form), 250);
    return () => clearTimeout(t);
  }, [form]);

  // Measure available container width for exact proportional scaling (zero distortion)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    });
    ro.observe(el);
    setContainerWidth(el.getBoundingClientRect().width || 480);
    return () => ro.disconnect();
  }, []);

  const canonical = useMemo(
    () =>
      resolveCanonicalTemplate(
        debouncedForm.category || "Online Store",
        debouncedForm.variant || undefined
      ),
    [debouncedForm.category, debouncedForm.variant]
  );

  const effectiveLogoUrl = useMemo(() => {
    if (debouncedForm.logoUrl && debouncedForm.logoUrl.trim()) {
      return debouncedForm.logoUrl;
    }
    return generateMonogramLogoDataUrl(
      debouncedForm.name || canonical.name,
      debouncedForm.themeSettings?.primaryColor || canonical.defaultTheme?.primaryColor
    );
  }, [
    debouncedForm.logoUrl,
    debouncedForm.name,
    debouncedForm.themeSettings?.primaryColor,
    canonical.name,
    canonical.defaultTheme?.primaryColor,
  ]);

  const compiledConfig = useMemo(() => {
    const syntheticCompany: any = {
      id: debouncedForm.id || "preview-store",
      name: debouncedForm.name || "Your Store Name",
      slug: debouncedForm.slug || "your-store",
      category: debouncedForm.category || "Online Store",
      variant: debouncedForm.variant || canonical.variant,
      tagline: debouncedForm.tagline || "",
      description: debouncedForm.description || "",
      logoUrl: effectiveLogoUrl,
      bannerUrl: debouncedForm.bannerUrl || "",
      contactEmail: debouncedForm.contactEmail || "",
      contactPhone: debouncedForm.contactPhone || "",
      address: debouncedForm.address || "",
      currency: debouncedForm.currency || "KES",
      themeSettings: debouncedForm.themeSettings || canonical.defaultTheme,
      heroSlides: debouncedForm.heroSlides || [],
      promotions: debouncedForm.promotions || [],
      faqs: debouncedForm.faqs || [],
      testimonials: debouncedForm.testimonials || [],
      socialLinks: debouncedForm.socialLinks || [],
      policies: debouncedForm.policies || [],
      addresses: debouncedForm.addresses || [],
      SEO: debouncedForm.seo || null,
    };
    const cfg = compileWebsiteFromCompany(syntheticCompany);
    cfg.templateKey = canonical.id;
    return cfg;
  }, [debouncedForm, canonical, effectiveLogoUrl]);

  const virtualWidth =
    viewport === "desktop" ? DESKTOP_VIRTUAL_WIDTH : MOBILE_VIRTUAL_WIDTH;
  const usableWidth = Math.max(240, containerWidth - 24);
  const scale = Math.min(1, usableWidth / virtualWidth);
  const scaledHeight = isModal ? 640 : 560;
  const innerVirtualHeight = Math.round(scaledHeight / Math.max(scale, 0.25));

  return (
    <div className="flex flex-col h-full bg-zinc-50 dark:bg-zinc-950 border-l border-zinc-200/80 dark:border-zinc-800/80">
      {/* Preview Toolbar */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-white dark:bg-zinc-900 border-b border-zinc-200/80 dark:border-zinc-800">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0">
            <EyeIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-zinc-900 dark:text-zinc-50 truncate">
              Live Storefront Preview
            </div>
            <div className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 truncate flex items-center gap-1">
              <SparklesIcon className="w-3 h-3 text-indigo-500 shrink-0" />
              <span>{canonical.name}</span>
              <span className="opacity-60">({canonical.id})</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex rounded-lg bg-zinc-100 dark:bg-zinc-800 p-0.5 border border-zinc-200/60 dark:border-zinc-700/60">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              className={`p-1.5 rounded-md transition ${
                viewport === "desktop"
                  ? "bg-white dark:bg-zinc-900 text-indigo-600 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
              title="Desktop preview (1280px)"
              aria-label="Desktop preview"
            >
              <ComputerDesktopIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              className={`p-1.5 rounded-md transition ${
                viewport === "mobile"
                  ? "bg-white dark:bg-zinc-900 text-indigo-600 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
              title="Mobile preview (390px)"
              aria-label="Mobile preview"
            >
              <DevicePhoneMobileIcon className="w-4 h-4" />
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              aria-label="Close live preview"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Browser URL Mock Bar */}
      <div className="px-4 py-2 bg-zinc-100/80 dark:bg-zinc-900/60 border-b border-zinc-200/60 dark:border-zinc-800/60 flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
        <div className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-rose-400/70" />
          <span className="w-2 h-2 rounded-full bg-amber-400/70" />
          <span className="w-2 h-2 rounded-full bg-emerald-400/70" />
        </div>
        <div className="flex-1 bg-white dark:bg-zinc-950 rounded-md px-2.5 py-1 border border-zinc-200/70 dark:border-zinc-800 truncate font-mono text-[10px]">
          https://{debouncedForm.slug || "your-store"}.salesmanpro.store
        </div>
      </div>

      {/* Scaled Zero-Distortion Viewport Stage */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto overflow-x-hidden p-3 flex justify-center items-start bg-zinc-100/60 dark:bg-zinc-950"
      >
        <div
          className={`relative bg-white dark:bg-zinc-950 shadow-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden ${
            viewport === "mobile" ? "rounded-[28px] border-4 border-zinc-800" : "rounded-xl"
          }`}
          style={{
            width: `${Math.round(virtualWidth * scale)}px`,
            height: `${scaledHeight}px`,
            // translateZ(0) creates a containing block so any `position: fixed` theme headers stay trapped inside
            transform: "translateZ(0)",
          }}
        >
          <div
            className="pointer-events-none select-none overflow-y-auto overflow-x-hidden"
            style={{
              width: `${virtualWidth}px`,
              height: `${innerVirtualHeight}px`,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
            }}
          >
            <ErrorBoundary
              fallbackRender={() => (
                <div className="p-8 text-center text-zinc-500 text-sm">
                  Live preview is temporarily unavailable for this template configuration. You can continue setting up your store normally.
                </div>
              )}
            >
              <AuthenticTemplateRenderer
                config={compiledConfig}
                category={debouncedForm.category || "Online Store"}
                variant={debouncedForm.variant || canonical.variant}
                storeFormData={{
                  ...debouncedForm,
                  logoUrl: effectiveLogoUrl,
                }}
                isPreviewMode={true}
                storeLogoUrl={effectiveLogoUrl}
                contactPhone={debouncedForm.contactPhone || undefined}
                contactEmail={debouncedForm.contactEmail || undefined}
                address={debouncedForm.address || undefined}
                socialLinks={debouncedForm.socialLinks as any}
              />
            </ErrorBoundary>
          </div>
        </div>
      </div>
    </div>
  );
}
