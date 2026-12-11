"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { HeroImageRoleDescriptor } from "@/lib/website-builder/hero-visual-config";

interface ThemeHeroImageRoleAdapterProps {
  children: React.ReactNode;
  descriptors: HeroImageRoleDescriptor[];
  templateId?: string;
  supportingMode: "native" | "overlay" | "unsupported";
}

interface InlineImageStyles {
  objectFit: string;
  objectPosition: string;
  opacity: string;
  visibility: string;
  scale: string;
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition: string;
}

const IMAGE_ROLE_SCALE = {
  small: "0.82",
  medium: "1",
  large: "1.18",
} as const;

const SUPPORTING_PLACEMENT: Record<
  NonNullable<HeroImageRoleDescriptor["placement"]>,
  React.CSSProperties
> = {
  "top-left": { top: "5%", left: "5%" },
  "top-center": { top: "5%", left: "50%", transform: "translateX(-50%)" },
  "top-right": { top: "5%", right: "5%" },
  "center-left": { top: "50%", left: "5%", transform: "translateY(-50%)" },
  center: { top: "50%", left: "50%", transform: "translate(-50%, -50%)" },
  "center-right": { top: "50%", right: "5%", transform: "translateY(-50%)" },
  "bottom-left": { bottom: "5%", left: "5%" },
  "bottom-center": { bottom: "5%", left: "50%", transform: "translateX(-50%)" },
  "bottom-right": { bottom: "5%", right: "5%" },
};

function normalizeSource(src: string): string {
  try {
    return new URL(src, document.baseURI).href;
  } catch {
    return src;
  }
}

function matchesSource(candidate: string, expected: string): boolean {
  if (!candidate) return false;
  const expectedSource = normalizeSource(expected);
  const candidateSource = normalizeSource(candidate);
  if (candidateSource === expectedSource) return true;

  try {
    const optimizedSource = new URL(candidateSource).searchParams.get("url");
    return Boolean(
      optimizedSource &&
      normalizeSource(optimizedSource) === expectedSource
    );
  } catch {
    return false;
  }
}

function matchesImageSource(
  image: HTMLImageElement,
  expected: string
): boolean {
  const candidates = [
    image.currentSrc,
    image.getAttribute("src") || "",
    ...(image.getAttribute("srcset") || "")
      .split(",")
      .map((entry) => entry.trim().split(/\s+/)[0]),
  ];
  return candidates.some((candidate) => matchesSource(candidate, expected));
}

function matchesBackgroundSource(
  element: HTMLElement,
  expected: string
): boolean {
  const background = window.getComputedStyle(element).backgroundImage;
  const urls = background.match(/url\((?:"|')?(.*?)(?:"|')?\)/g) || [];
  return urls.some((value) => {
    const start = value.indexOf("(") + 1;
    const candidate = value.slice(start, -1).trim().replace(/^["']|["']$/g, "");
    return matchesSource(candidate, expected);
  });
}

function captureInlineStyles(element: HTMLElement): InlineImageStyles {
  return {
    objectFit: element.style.objectFit,
    objectPosition: element.style.objectPosition,
    opacity: element.style.opacity,
    visibility: element.style.visibility,
    scale: element.style.scale,
    backgroundImage: element.style.backgroundImage,
    backgroundSize: element.style.backgroundSize,
    backgroundPosition: element.style.backgroundPosition,
  };
}

function restoreInlineStyles(
  element: HTMLElement,
  styles: InlineImageStyles
): void {
  element.style.objectFit = styles.objectFit;
  element.style.objectPosition = styles.objectPosition;
  element.style.opacity = styles.opacity;
  element.style.visibility = styles.visibility;
  element.style.scale = styles.scale;
  element.style.backgroundImage = styles.backgroundImage;
  element.style.backgroundSize = styles.backgroundSize;
  element.style.backgroundPosition = styles.backgroundPosition;
}

function applyRoleStyles(
  element: HTMLElement,
  descriptor: HeroImageRoleDescriptor
): void {
  const isImage = element instanceof HTMLImageElement;
  const setStyle = (property: string, value: string) => {
    if (element.style.getPropertyValue(property) !== value) {
      element.style.setProperty(property, value);
    }
  };
  if (descriptor.visible === false) {
    if (isImage) setStyle("visibility", "hidden");
    else setStyle("background-image", "none");
  } else if (descriptor.visible === true && isImage) {
    setStyle("visibility", "visible");
  }

  if (isImage) {
    if (descriptor.fit) setStyle("object-fit", descriptor.fit);
    if (descriptor.position) setStyle("object-position", descriptor.position);
    if (descriptor.opacity !== undefined) {
      setStyle("opacity", String(descriptor.opacity));
    }
    if (descriptor.size) {
      setStyle("scale", IMAGE_ROLE_SCALE[descriptor.size]);
    }
  } else {
    if (descriptor.fit) {
      setStyle("background-size", descriptor.fit);
    }
    if (descriptor.position) {
      setStyle("background-position", descriptor.position);
    }
    if (descriptor.size) {
      const size =
        descriptor.size === "small"
          ? "82% auto"
          : descriptor.size === "large"
            ? "118% auto"
            : "100% auto";
      setStyle("background-size", size);
    }
  }
}

export default function ThemeHeroImageRoleAdapter({
  children,
  descriptors,
  templateId,
  supportingMode,
}: ThemeHeroImageRoleAdapterProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const descriptorsRef = useRef(descriptors);
  descriptorsRef.current = descriptors;
  const [heroScope, setHeroScope] = useState<HTMLElement | null>(null);
  const descriptorsKey = useMemo(
    () => JSON.stringify(descriptors),
    [descriptors]
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root || descriptors.length === 0) {
      setHeroScope(null);
      return;
    }

    const elements = root.querySelectorAll<HTMLElement>("img, *");
    let firstMatch: HTMLElement | null = null;
    elements.forEach((element) => {
      if (firstMatch) return;
      const matched = descriptors.some((descriptor) =>
        element instanceof HTMLImageElement
          ? matchesImageSource(element, descriptor.src)
          : matchesBackgroundSource(element, descriptor.src)
      );
      if (matched) firstMatch = element;
    });

    const target =
      firstMatch ||
      root.querySelector<HTMLElement>("section") ||
      root.querySelector<HTMLElement>(
        '[class*="hero"], [class*="Hero"], [class*="banner"], [class*="Banner"], [class*="slider"], [class*="Slider"]'
      );
    if (!target) {
      setHeroScope(null);
      return;
    }
    let semanticScope: HTMLElement | null = null;
    let ancestor: HTMLElement | null = target;
    while (ancestor && ancestor !== root) {
      const className =
        typeof ancestor.className === "string" ? ancestor.className : "";
      if (/\b(hero|banner|slider)\b/i.test(className)) {
        semanticScope = ancestor;
        break;
      }
      ancestor = ancestor.parentElement;
    }
    const scope =
      target.closest("section") ||
      semanticScope ||
      target.parentElement ||
      root;
    setHeroScope((previous) => previous === scope ? previous : scope);
  }, [descriptorsKey]);

  useEffect(() => {
    const root = heroScope;
    if (!root || descriptorsRef.current.length === 0) return;

    const originalStyles = new Map<HTMLElement, InlineImageStyles>();
    const hiddenBackgrounds = new Map<HTMLElement, string>();
    const scan = () => {
      const descriptorsToApply = descriptorsRef.current;
      const touched = new Set<HTMLElement>();
      const elements = root.querySelectorAll<HTMLElement>("img, *");

      elements.forEach((element) => {
        const descriptor = descriptorsToApply.find((candidate) =>
          element instanceof HTMLImageElement
            ? matchesImageSource(element, candidate.src)
            : matchesBackgroundSource(element, candidate.src)
        );
        if (!descriptor) return;

        if (!originalStyles.has(element)) {
          originalStyles.set(element, captureInlineStyles(element));
        }
        touched.add(element);
        if (
          !(element instanceof HTMLImageElement) &&
          descriptor.visible === false
        ) {
          hiddenBackgrounds.set(element, descriptor.src);
        }
        applyRoleStyles(element, descriptor);
      });

      for (const [element, hiddenSource] of hiddenBackgrounds) {
        if (!root.contains(element)) {
          hiddenBackgrounds.delete(element);
          continue;
        }
        if (
          descriptorsToApply.some(
            (descriptor) =>
              descriptor.visible === false &&
              matchesSource(hiddenSource, descriptor.src)
          )
        ) {
          touched.add(element);
        }
      }

      for (const [element, styles] of originalStyles) {
        if (touched.has(element)) continue;
        restoreInlineStyles(element, styles);
        originalStyles.delete(element);
      }
    };

    let scheduledFrame: number | null = null;
    const scheduleScan = () => {
      if (scheduledFrame !== null) return;
      scheduledFrame = window.requestAnimationFrame(() => {
        scheduledFrame = null;
        scan();
      });
    };

    scan();
    const observer = new MutationObserver(scheduleScan);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["src", "srcset", "style", "class"],
      childList: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
      if (scheduledFrame !== null) {
        window.cancelAnimationFrame(scheduledFrame);
      }
      for (const [element, styles] of originalStyles) {
        restoreInlineStyles(element, styles);
      }
      originalStyles.clear();
      hiddenBackgrounds.clear();
    };
  }, [descriptorsKey, heroScope]);

  const supportingDescriptors = descriptors.filter(
    (descriptor) =>
      descriptor.role === "supporting" &&
      descriptor.visible !== false &&
      Boolean(descriptor.src)
  );
  const supportingDescriptor =
    supportingDescriptors.length > 0 &&
    supportingDescriptors.every(
      (descriptor) => JSON.stringify(descriptor) === JSON.stringify(supportingDescriptors[0])
    )
      ? supportingDescriptors[0]
      : null;
  const supportingImageAlreadyRendered = Boolean(
    heroScope &&
      supportingDescriptor &&
      Array.from(heroScope.querySelectorAll<HTMLElement>("img, *")).some((element) =>
        element instanceof HTMLImageElement
          ? matchesImageSource(element, supportingDescriptor.src)
          : matchesBackgroundSource(element, supportingDescriptor.src)
      )
  );
  const backgroundLayerDescriptors = descriptors.filter(
    (descriptor) =>
      descriptor.role === "background" &&
      descriptor.visible !== false &&
      descriptor.renderAsLayer === true
  );
  const backgroundLayerDescriptor =
    backgroundLayerDescriptors.length > 0 &&
    backgroundLayerDescriptors.every(
      (descriptor) =>
        JSON.stringify(descriptor) ===
        JSON.stringify(backgroundLayerDescriptors[0])
    )
      ? backgroundLayerDescriptors[0]
      : null;
  const backgroundLayer =
    heroScope && backgroundLayerDescriptor
      ? createPortal(
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
            style={{
              backgroundImage: `url("${backgroundLayerDescriptor.src}")`,
              backgroundSize: backgroundLayerDescriptor.fit || "cover",
              backgroundPosition:
                backgroundLayerDescriptor.position || "center",
              backgroundRepeat: "no-repeat",
              opacity: backgroundLayerDescriptor.opacity,
            }}
          />,
          heroScope
        )
      : null;
  const supportingOverlay =
    heroScope &&
    supportingMode === "overlay" &&
    supportingDescriptor &&
    !supportingImageAlreadyRendered
      ? createPortal(
          <img
            src={supportingDescriptor.src}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="pointer-events-none absolute z-50 max-w-[42vw] rounded-xl object-cover shadow-xl"
            style={{
              ...SUPPORTING_PLACEMENT[
                supportingDescriptor.placement || "bottom-right"
              ],
              width:
                supportingDescriptor.size === "large"
                  ? "32%"
                  : supportingDescriptor.size === "medium"
                    ? "24%"
                    : "18%",
              objectFit: supportingDescriptor.fit || "cover",
              objectPosition: supportingDescriptor.position || "center",
              opacity: supportingDescriptor.opacity,
            }}
          />,
          heroScope
        )
      : null;

  return (
    <div
      ref={rootRef}
      data-theme-hero-image-adapter={templateId || "default"}
      data-supporting-image-mode={supportingMode}
      style={{ display: "contents" }}
    >
      {children}
      {backgroundLayer}
      {supportingOverlay}
    </div>
  );
}
