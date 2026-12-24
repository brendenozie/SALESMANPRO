import React from 'react';
import ThemeHeroImageRoleAdapter from '@/components/website-builder/ThemeHeroImageRoleAdapter';
import {
  getHeroImageRoleDescriptors,
  normalizeHeroVisualConfig,
} from '@/lib/website-builder/hero-visual-config';
import { getSecondaryImageRenderMode } from '@/lib/website-builder/theme-hero-capability-data';

export interface ThemeSectionContainerProps {
  sections?: any[];
  renderSection?: (section: any, index: number) => React.ReactNode;
  fallback?: React.ReactNode;
  staticFallback?: React.ReactNode;
  sectionMap?: Record<string, React.ReactNode>;
}

const SUPPORTING_LAYER_PLACEMENT: Record<string, React.CSSProperties> = {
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

const SUPPORTING_LAYER_SIZE: Record<string, string> = {
  small: "clamp(4rem, 12vw, 8rem)",
  medium: "clamp(6rem, 18vw, 12rem)",
  large: "clamp(8rem, 26vw, 18rem)",
};

/**
 * ThemeSectionContainer
 * 
 * An architecture-first adapter that connects a theme's authentic components
 * to the canonical tenant section lifecycle (order, visibility, duplication, deletion)
 * while preserving the theme's authentic composition, props, and styling.
 * 
 * If pageData.sections is present, sections are rendered in dynamic order, skipping
 * any sections marked visible === false.
 * If pageData.sections is absent or empty, the authentic static fallback is rendered.
 */
export function ThemeSectionContainer({
  sections,
  renderSection,
  fallback,
  staticFallback,
  sectionMap,
}: ThemeSectionContainerProps) {
  const actualFallback = fallback ?? staticFallback;

  if (!sections || !Array.isArray(sections) || sections.length === 0) {
    return <>{actualFallback}</>;
  }

  const normalizeSectionContent = (sec: any) => {
    if (!sec || !sec.content || typeof sec.content !== 'object' || Array.isArray(sec.content)) return;
    const c = sec.content;
    if (c.slides && !c.heroSlides) c.heroSlides = c.slides;
    if ((c.headline || c.title) && !c.heroSlides) {
      c.heroSlides = [
        {
          id: 'slide-1',
          headline: c.headline || c.title,
          subline: c.subline || c.eyebrow || c.description || '',
          badgeText: c.badgeText || '',
          ctaText: c.ctaText || c.primaryButtonText || c.buttonText || 'Shop Now',
          ctaLink: c.ctaLink || c.primaryButtonUrl || '/products',
          imageUrl: c.imageUrl,
        },
      ];
    }
    if (c.items && !c.features) c.features = c.items;
    if (c.items && !c.testimonials) c.testimonials = c.items;
    if (c.items && !c.faqs) c.faqs = c.items;
  };

  const enhanceElement = (content: React.ReactNode, section: any, index: number, matchedKey?: string) => {
    if (!React.isValidElement(content)) return content;

    const isDomElement = typeof content.type === 'string';
    const rawProps = (content.props as any) || {};
    const innerChild = isDomElement ? rawProps.children : null;
    const targetComponent =
      isDomElement && React.isValidElement(innerChild) && typeof innerChild.type !== 'string'
        ? (innerChild as React.ReactElement<any>)
        : null;

    const childProps = targetComponent ? (targetComponent.props as any) || {} : rawProps;
    const c = section.content && typeof section.content === 'object' && !Array.isArray(section.content)
      ? section.content
      : {};
    const baseStore = childProps.storeFormData || childProps.store || childProps.pagedata;
    const isHeroSection =
      section.type === "hero" ||
      /hero/i.test(`${section.id || ""} ${section.component || ""} ${section.name || ""}`);
    const sectionSlides = !isHeroSection
      ? []
      : Array.isArray(c.slides)
        ? c.slides
        : Array.isArray(c.heroSlides)
          ? c.heroSlides
          : [];
    const heroImageRoleDescriptors = isHeroSection
      ? getHeroImageRoleDescriptors(sectionSlides.length > 0 ? sectionSlides : [c])
      : [];
    const normalizedHeroSlides = sectionSlides.map((slide: any) => {
      const slideVisual = normalizeHeroVisualConfig(
        slide.heroVisualConfig,
        slide
      );
      const destination =
        slide.destination ||
        (slide.stats && typeof slide.stats === "object"
          ? slide.stats.__destination
          : null);
      return {
        ...slide,
        imageUrl: slideVisual.background.visible
          ? slide.imageUrl || ""
          : "",
        backgroundImageUrl: slideVisual.background.visible
          ? slide.backgroundImageUrl || slide.imageUrl || ""
          : "",
        productImageUrl: slideVisual.product.visible
          ? slide.productImageUrl || destination?.entityImage || ""
          : "",
        secondaryImageUrl: slideVisual.supporting.visible
          ? slide.secondaryImageUrl || slide.supportingImageUrl || ""
          : "",
        heroVisualConfig: slideVisual,
        showProductImage: slideVisual.product.visible !== false,
        showSecondaryImage: slideVisual.supporting.visible !== false,
        imagePosition: slideVisual.background.position,
        backgroundImageFit: slideVisual.background.fit,
        backgroundImagePosition: slideVisual.background.position,
        productImagePosition: slideVisual.product.position,
        productImageFit: slideVisual.product.fit,
        productImageSize: slideVisual.product.size,
        secondaryImagePosition: slideVisual.supporting.position,
        secondaryImageFit: slideVisual.supporting.fit,
        secondaryImageSize: slideVisual.supporting.size,
      };
    });
    const imageSlide = sectionSlides[0] || (isHeroSection ? c : {});
    const visualConfig = isHeroSection
      ? normalizeHeroVisualConfig(imageSlide.heroVisualConfig, imageSlide)
      : null;
    const roleLayerSignature = (slide: any) => {
      const settings = normalizeHeroVisualConfig(slide.heroVisualConfig, slide);
      return JSON.stringify({
        background: {
          imageUrl: slide.backgroundImageUrl || slide.imageUrl || "",
          visible: settings.background.visible,
          fit: settings.background.fit,
          position: settings.background.position,
          renderAsLayer: settings.background.renderAsLayer,
          opacity: settings.background.opacity,
        },
        supporting: {
          imageUrl: slide.secondaryImageUrl || slide.supportingImageUrl || "",
          visible: settings.supporting.visible,
          fit: settings.supporting.fit,
          position: settings.supporting.position,
          size: settings.supporting.size,
          placement: settings.supporting.placement,
          opacity: settings.supporting.opacity,
        },
      });
    };
    const roleLayerSignatures = sectionSlides.map(roleLayerSignature);
    const roleLayersMatchActiveSlide =
      sectionSlides.length <= 1 ||
      roleLayerSignatures.every((signature: string) => signature === roleLayerSignatures[0]);
    const backgroundImageUrl =
      visualConfig?.background.visible !== false &&
      (imageSlide.backgroundImageUrl || imageSlide.imageUrl);
    const showBackgroundLayer =
      isHeroSection &&
      roleLayersMatchActiveSlide &&
      visualConfig?.background.renderAsLayer === true &&
      Boolean(backgroundImageUrl);
    const secondaryImageUrl =
      imageSlide.secondaryImageUrl || imageSlide.supportingImageUrl;
    const secondaryImageMode = getSecondaryImageRenderMode(
      baseStore?.templateId || baseStore?.websiteConfig?.templateKey
    );
    const showFallbackSupportingImage =
      isHeroSection &&
      roleLayersMatchActiveSlide &&
      Boolean(secondaryImageUrl) &&
      visualConfig?.supporting.visible !== false &&
      secondaryImageMode === "overlay";

    const mergedStoreFormData = baseStore
      ? {
        ...baseStore,
        ...c,
        ...(c.features || c.items ? { CoreValues: c.features || c.items, features: c.features || c.items } : {}),
        ...(c.testimonials || c.items ? { testimonials: c.testimonials || c.items } : {}),
        ...(c.faqs || c.items ? { faqs: c.faqs || c.items } : {}),
        ...(c.heroSlides || c.slides ? { heroSlides: normalizedHeroSlides } : {}),
      }
      : undefined;

    const injections: Record<string, any> = {
      sectionId: section.id,
      sectionType: section.type,
      sectionContent: section.content,
      ...c,
      ...(c.heroSlides || c.slides ? { heroSlides: normalizedHeroSlides } : {}),
    };

    if (mergedStoreFormData) {
      injections.storeFormData = mergedStoreFormData;
      if (childProps.store) injections.store = mergedStoreFormData;
      if (childProps.pagedata) injections.pagedata = mergedStoreFormData;
    }
    const isGenericHeroSample =
      c.headline === "Driving Sustainable Impact & Innovation" ||
      c.headline === "Corporate Hero Banner" ||
      c.subline === "Delivering world-class solutions across sectors.";

    const hasAuthenticChildSlides =
      Array.isArray(childProps.heroSlides) && childProps.heroSlides.length > 0;
      if ((c.heroSlides || c.slides) && !hasAuthenticChildSlides && !isGenericHeroSample) {
        injections.heroSlides = normalizedHeroSlides;
      }
      if (c.features || c.items) {
        injections.features = c.features || c.items;
        injections.CoreValues = c.features || c.items;
      }
      if (c.testimonials || c.items) {
        injections.testimonials = c.testimonials || c.items;
      }
      if (c.faqs || c.items) {
        injections.faqs = c.faqs || c.items;
      }
      if (c.promotions || c.items) {
        injections.promotions = c.promotions || c.items;
      }

      const enhanced = isDomElement
        ? targetComponent
          ? React.cloneElement(
              content as React.ReactElement<any>,
              rawProps['data-editor-section'] ? { key: section.id || index } : {},
              React.cloneElement(targetComponent, injections)
            )
          : (content as React.ReactElement<any>)
        : React.cloneElement(content as React.ReactElement<any>, injections);

      const withHeroImageRoles =
        isHeroSection && (showBackgroundLayer || showFallbackSupportingImage)
          ? (
              <div className="relative">
                {showBackgroundLayer && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-0"
                    style={{
                      backgroundImage: `url("${backgroundImageUrl}")`,
                      backgroundSize: visualConfig?.background.fit || "cover",
                      backgroundPosition: visualConfig?.background.position || "center",
                      backgroundRepeat: "no-repeat",
                      opacity: visualConfig?.background.opacity,
                    }}
                  />
                )}
                <div className="relative z-10">{enhanced}</div>
                {showFallbackSupportingImage && (
                  <img
                    src={secondaryImageUrl}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    className="pointer-events-none absolute z-20 max-w-[42vw] rounded-xl object-cover shadow-xl"
                    style={{
                      ...SUPPORTING_LAYER_PLACEMENT[
                        visualConfig?.supporting.placement || "bottom-right"
                      ],
                      width:
                        SUPPORTING_LAYER_SIZE[
                          visualConfig?.supporting.size || "small"
                        ],
                      objectFit: visualConfig?.supporting.fit || "cover",
                      objectPosition: visualConfig?.supporting.position || "center",
                      opacity: visualConfig?.supporting.opacity,
                    }}
                  />
                )}
              </div>
            )
          : enhanced;
      const withThemeRoleSettings =
        heroImageRoleDescriptors.length > 0
            ? (
              <ThemeHeroImageRoleAdapter
                descriptors={heroImageRoleDescriptors}
                templateId={baseStore?.templateId || baseStore?.websiteConfig?.templateKey}
                supportingMode={secondaryImageMode}
              >
                {withHeroImageRoles}
              </ThemeHeroImageRoleAdapter>
            )
            : withHeroImageRoles;

      if (enhanced.props?.['data-editor-section']) {
        return (
          <div
            key={section.id || index}
            id={(section.id || '').startsWith('section-') ? section.id : `section-${section.id || index}`}
            data-editor-section={section.id}
            data-editor-component={section.component || section.name || matchedKey || section.id}
          >
            {withThemeRoleSettings}
          </div>
        );
      }

      const domId = (section.id || '').startsWith('section-') ? section.id : `section-${section.id || index}`;

      return (
        <div
          key={section.id || index}
          id={domId}
          data-editor-section={section.id}
          data-editor-component={section.component || section.name || matchedKey || section.id}
        >
          {withThemeRoleSettings}
        </div>
      );
    };

    const renderedElements = sections
      .map((section, index) => {
        if (section.visible === false || section.isVisible === false) {
          return null;
        }
        normalizeSectionContent(section);

        if (renderSection) {
          const content = renderSection(section, index);
          if (!content) return null;
          return enhanceElement(content, section, index);
        }
        if (sectionMap) {
          const secId = (section.id || '').toLowerCase();
          const secType = (section.type || '').toLowerCase();
          const secComp = (section.component || '').toLowerCase();
          const secName = (section.name || '').toLowerCase();

          const cleanSecId = secId.replace(/^sec-/, '').replace(/^[a-z0-9]+-/, '');

          const normalizeStr = (s?: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const normId = normalizeStr(secId);
          const normCleanId = normalizeStr(cleanSecId);
          const normComp = normalizeStr(secComp);
          const normType = normalizeStr(secType);
          const normName = normalizeStr(secName);

          // The section's own id wins, then the longest specific key it starts with. Otherwise
          // "services-pricing" would match a plain "services" key and repeat the services section.
          let matchedKey = Object.keys(sectionMap)
            .filter((k) => {
              const lk = k.toLowerCase();
              // The builder saves an id with "sec-" in front.
              return lk === secId || lk === secId.replace(/^sec-/, '') || (lk.includes('-') && secId.startsWith(`${lk}-`));
            })
            .sort((a, b) => b.length - a.length)[0] as string | undefined;

          // Stage 1: Direct case-insensitive match
          if (!matchedKey) matchedKey = Object.keys(sectionMap).find((k) => {
            const lk = k.toLowerCase();
            return (
              lk === secId ||
              lk === cleanSecId ||
              lk === secType ||
              lk === secComp ||
              secId.startsWith(lk) ||
              cleanSecId.startsWith(lk) ||
              lk.startsWith(cleanSecId)
            );
          });

          // Stage 2: Substring direct match
          if (!matchedKey) {
            matchedKey = Object.keys(sectionMap).find((k) => {
              const lk = k.toLowerCase();
              return (
                secId.includes(lk) ||
                cleanSecId.includes(lk) ||
                secComp.includes(lk) ||
                lk.includes(secComp) ||
                secName.includes(lk)
              );
            });
          }

          // Stage 3: Normalized alphanumeric match (ignores hyphens, casing, underscores)
          if (!matchedKey) {
            matchedKey = Object.keys(sectionMap).find((k) => {
              const normKey = normalizeStr(k);
              if (!normKey) return false;
              return (
                normKey === normId ||
                normKey === normCleanId ||
                normKey === normComp ||
                normKey === normType ||
                normKey === normName ||
                normId.includes(normKey) ||
                normKey.includes(normCleanId) ||
                normComp.includes(normKey) ||
                normKey.includes(normComp) ||
                normName.includes(normKey)
              );
            });
          }

          const rawContent = matchedKey ? sectionMap[matchedKey] : null;
          if (!rawContent) return null;

          const content = typeof rawContent === 'function' ? (rawContent as any)(section, index) : rawContent;
          if (!content) return null;

          return enhanceElement(content, section, index, matchedKey);
        }
        return null;
      })
      .filter(Boolean);

    if (renderedElements.length === 0 && actualFallback) {
      return <>{actualFallback}</>;
    }

    return <>{renderedElements}</>;
  }
