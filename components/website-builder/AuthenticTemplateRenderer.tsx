"use client";

import React, { useMemo, useEffect } from "react";
import {
  TemplateDefinition,
  resolveCanonicalTemplate,
} from "@/lib/website-builder/template-registry";
import { CompiledWebsiteConfig, SectionType } from "@/types/website-builder";
import { StoreForm } from "@/types/typings";
import { applyWebsiteConfigToStoreData } from "@/lib/website-builder/applyWebsiteConfigToStoreData";
import { getHeroImageRoleDescriptors } from "@/lib/website-builder/hero-visual-config";
import { getSecondaryImageRenderMode } from "@/lib/website-builder/theme-hero-capability-data";
import { StoreContextProvider, StoreDataSync } from "@/contexts/StoreContext";
import { EditableContentProvider, SelectedElementInfo } from "@/contexts/EditableContentContext";
import { BodyComponentMap } from "@/components/site/BodyComponentMap";
import { categoryHeaderFooterLayoutMap } from "@/components/site/layouts/categoryHeaderFooterLayoutMap";
import { SectionErrorBoundary } from "./sections/SectionErrorBoundary";
import HeroSection from "./sections/HeroSection";
import ProductGridSection from "./sections/ProductGridSection";
import CategoryGridSection from "./sections/CategoryGridSection";
import ImageWithTextSection from "./sections/ImageWithTextSection";
import FeaturesBadgesSection from "./sections/FeaturesBadgesSection";
import TestimonialsSection from "./sections/TestimonialsSection";
import CtaBannerSection from "./sections/CtaBannerSection";
import FaqSection from "./sections/FaqSection";
import ContactSection from "./sections/ContactSection";
import NewsletterSection from "./sections/NewsletterSection";
import BlogFeedSection from "./sections/BlogFeedSection";
import ThemeHeroImageRoleAdapter from "./ThemeHeroImageRoleAdapter";

export interface AuthenticTemplateRendererProps {
  config: CompiledWebsiteConfig;
  category?: string;
  variant?: string;
  storeFormData?: StoreForm | any;
  companyId?: string;
  paymentMethods?: any[];
  ghubaData?: any;
  pageSlug?: string;
  isEditorPreview?: boolean;
  isPreviewMode?: boolean;
  selectedSectionId?: string | null;
  onSelectSection?: (sectionId: string) => void;
  onNavigatePage?: (slug: string) => void;
  storeLogoUrl?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  address?: string | null;
  socialLinks?: any[];
  // Element-level editing props
  selectedTargetId?: string | null;
  selectedElement?: SelectedElementInfo | null;
  onSelectElement?: (info: SelectedElementInfo | null) => void;
  onUpdateOverride?: (targetId: string, value: any) => void;
}

/**
 * Creates a default synthetic StoreForm when storeFormData is not provided
 */
function createSyntheticStoreForm(
  config: CompiledWebsiteConfig,
  template: TemplateDefinition,
  companyId?: string
): StoreForm {
  return {
    id: companyId || "synthetic-store-id",
    name: config.storeName || "Authentic Storefront",
    slug: config.storeSlug || "store",
    category: template.category || "ecommerce",
    variant: template.variant || "shoes-store",
    description: "Welcome to our authentic store experience.",
    logoUrl: "",
    bannerUrl: "",
    themeSettings: {
      primaryColor: config.theme?.primaryColor || template.defaultTheme.primaryColor,
      secondaryColor: config.theme?.secondaryColor || template.defaultTheme.secondaryColor,
      fontFamily: config.theme?.headingFont || template.defaultTheme.headingFont,
    },
    products: [
      {
        id: "sample-p1",
        title: "Signature Premium Product",
        name: "Signature Premium Product",
        price: 99.99,
        originalPrice: 129.99,
        images: ["https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&auto=format&fit=crop&q=80"],
        imageUrl: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&auto=format&fit=crop&q=80",
        category: "Featured",
        inStock: true,
      },
      {
        id: "sample-p2",
        title: "Classic Everyday Edition",
        name: "Classic Everyday Edition",
        price: 79.99,
        originalPrice: 99.99,
        images: ["https://images.unsplash.com/photo-1549298916-b41d501d3772?w=600&auto=format&fit=crop&q=80"],
        imageUrl: "https://images.unsplash.com/photo-1549298916-b41d501d3772?w=600&auto=format&fit=crop&q=80",
        category: "Featured",
        inStock: true,
      },
      {
        id: "sample-p3",
        title: "Pro Performance Series",
        name: "Pro Performance Series",
        price: 149.99,
        originalPrice: 189.99,
        images: ["https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?w=600&auto=format&fit=crop&q=80"],
        imageUrl: "https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?w=600&auto=format&fit=crop&q=80",
        category: "New Arrivals",
        inStock: true,
      },
      {
        id: "sample-p4",
        title: "Minimalist Urban Edition",
        name: "Minimalist Urban Edition",
        price: 89.99,
        originalPrice: 119.99,
        images: ["https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=600&auto=format&fit=crop&q=80"],
        imageUrl: "https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=600&auto=format&fit=crop&q=80",
        category: "Popular",
        inStock: true,
      },
    ],
    categories: [
      { id: "c1", name: "Featured", slug: "featured" },
      { id: "c2", name: "New Arrivals", slug: "new-arrivals" },
      { id: "c3", name: "Trending", slug: "trending" },
    ],
    heroSlides: [
      {
        id: "slide-1",
        imageUrl: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?q=80&w=2070&auto=format&fit=crop",
        headline: config.storeName || "Official Authentic Collection",
        subline: "Curated Quality & Exceptional Value",
        badgeText: "Handpicked Deals",
        ctaText: "Shop Now",
        ctaLink: "/products",
      },
    ],
    reviews: [
      {
        id: "r1",
        authorName: "Sarah M.",
        content: "Incredible quality and lightning-fast customer support. Will order again!",
        rating: 5,
      },
      {
        id: "r2",
        authorName: "David K.",
        content: "Authentic craftsmanship and seamless ordering experience.",
        rating: 5,
      },
    ],
    addresses: [],
    socialLinks: [],
    policies: [],
    faqs: [],
    services: [],
    promotions: [],
  } as any;
}

export default function AuthenticTemplateRenderer({
  config,
  category,
  variant,
  storeFormData,
  companyId,
  paymentMethods = [],
  ghubaData,
  pageSlug = "home",
  isEditorPreview = false,
  isPreviewMode = false,
  selectedSectionId = null,
  onSelectSection,
  onNavigatePage,
  storeLogoUrl,
  contactPhone,
  contactEmail,
  address,
  socialLinks,
  selectedTargetId = null,
  selectedElement = null,
  onSelectElement,
  onUpdateOverride,
}: AuthenticTemplateRendererProps) {
  // 1. Resolve canonical template deterministically
  const canonicalTemplate = useMemo(() => {
    return resolveCanonicalTemplate(
      category || storeFormData?.category,
      variant || storeFormData?.variant,
      config.templateKey
    );
  }, [category, variant, storeFormData?.category, storeFormData?.variant, config.templateKey]);

  // 2. Resolve LayoutComponent
  const LayoutComponent = useMemo(() => {
    return (
      categoryHeaderFooterLayoutMap[canonicalTemplate.shellLayout] ||
      categoryHeaderFooterLayoutMap[canonicalTemplate.variant] ||
      categoryHeaderFooterLayoutMap[canonicalTemplate.category] ||
      categoryHeaderFooterLayoutMap["default"]
    );
  }, [canonicalTemplate]);

  // 3. Resolve BodyComponent
  const BodyComponent = useMemo(() => {
    return (
      BodyComponentMap[canonicalTemplate.bodyComponent] ||
      BodyComponentMap["DefaultSite"]
    );
  }, [canonicalTemplate]);

  const isHomepage = pageSlug === "home" || pageSlug === "" || pageSlug === "/";
  const activePage = (config.pages || []).find(
    (p) => (p.isHomepage && isHomepage) || p.slug === pageSlug
  );

  // 4. Merge live config and overrides into storeFormData
  const mergedStoreData = useMemo(() => {
    const rawBase: StoreForm = storeFormData
      ? {
          ...storeFormData,
          themeSettings: { ...(storeFormData.themeSettings || {}) },
          heroSlides: storeFormData.heroSlides
            ? storeFormData.heroSlides.map((s: any) => ({ ...s }))
            : [],
        }
      : createSyntheticStoreForm(config, canonicalTemplate, companyId);

    // Apply store info overrides from props
    if (storeLogoUrl) rawBase.logoUrl = storeLogoUrl;
    if (contactPhone) (rawBase as any).contactPhone = contactPhone;
    if (contactEmail) (rawBase as any).contactEmail = contactEmail;
    if (address) (rawBase as any).address = address;
    if (socialLinks && socialLinks.length > 0) rawBase.socialLinks = socialLinks;

    // Apply comprehensive website config, component overrides, and section bridging
    const base = applyWebsiteConfigToStoreData(rawBase, config, pageSlug);
    (base as any).templateId = canonicalTemplate.id;

    const heroSec = activePage?.sections?.find((s: any) => s.type === "hero");
    if (heroSec?.content) {
      (base as any).heroConfig = heroSec.content;
    }
    (base as any).sections = activePage?.sections || [];

    return base;
  }, [
    storeFormData,
    config,
    canonicalTemplate,
    companyId,
    storeLogoUrl,
    contactPhone,
    contactEmail,
    address,
    socialLinks,
    pageSlug,
    activePage,
  ]);
  const heroImageRoleDescriptors = getHeroImageRoleDescriptors(
    Array.isArray(mergedStoreData.heroSlides) ? mergedStoreData.heroSlides : []
  );

  // 5. Load dynamic Google Fonts
  useEffect(() => {
    const fontsToLoad = [config.theme?.headingFont, config.theme?.bodyFont].filter(Boolean);
    fontsToLoad.forEach((font) => {
      if (!font) return;
      const cleanFont = font.replace(/, (sans-serif|serif)/, "").replace(/['"]+/g, "").trim();
      if (!cleanFont) return;
      const fontUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(cleanFont)}:wght@400;500;600;700;900&display=swap`;
      const id = `dynamic-font-${cleanFont.replace(/\s+/g, "-")}`;
      if (!document.getElementById(id)) {
        const link = document.createElement("link");
        link.id = id;
        link.rel = "stylesheet";
        link.href = fontUrl;
        document.head.appendChild(link);
      }
    });
  }, [config.theme?.headingFont, config.theme?.bodyFont]);

  // 6. Section renderer for custom subpages
  const renderCustomSection = (section: any) => {
    const isSelected = isEditorPreview && selectedSectionId === section.id;
    let component: React.ReactNode = null;

    switch (section.type as SectionType) {
      case "hero":
        {
          const configuredSlides = Array.isArray(section.content?.slides)
            ? section.content.slides
            : Array.isArray(section.content?.heroSlides)
              ? section.content.heroSlides
              : [];
          const slides = configuredSlides.map((slide: any, index: number) => {
            const destinationId = slide.destination?.entityId;
            const storeSlide = (mergedStoreData.heroSlides || []).find(
              (item: any) =>
                destinationId &&
                (item.destination?.entityId || item.stats?.__destination?.entityId) === destinationId
            ) || mergedStoreData.heroSlides?.[index];

            if (!storeSlide) return slide;
            return {
              ...slide,
              productImageUrl:
                Object.prototype.hasOwnProperty.call(storeSlide, "productImageUrl")
                  ? storeSlide.productImageUrl
                  : slide.productImageUrl,
              listingTitle: storeSlide.listingTitle || slide.listingTitle,
              listingDescription: storeSlide.listingDescription || slide.listingDescription,
              listingPrice: storeSlide.listingPrice ?? slide.listingPrice,
              title: slide.titleMode === "listing" ? storeSlide.headline : slide.title,
              description: slide.descriptionMode === "listing" ? storeSlide.subline : slide.description,
              ctaLink: storeSlide.ctaLink || slide.ctaLink,
              primaryButtonUrl: storeSlide.ctaLink || slide.primaryButtonUrl,
            };
          });
        component = (
          <HeroSection
            content={{ ...section.content, slides }}
            styles={section.styles}
            theme={config.theme}
            isEditorPreview={isEditorPreview}
          />
        );
        break;
        }
      case "productGrid":
      case "productCarousel":
        component = (
          <ProductGridSection
            content={section.content}
            dataSource={section.dataSource}
            theme={config.theme}
            companyId={companyId}
            isEditorPreview={isEditorPreview}
          />
        );
        break;
      case "categoryGrid":
        component = (
          <CategoryGridSection
            content={section.content}
            theme={config.theme}
            isEditorPreview={isEditorPreview}
          />
        );
        break;
      case "imageWithText":
        component = (
          <ImageWithTextSection
            content={section.content}
            styles={section.styles}
            theme={config.theme}
            isEditorPreview={isEditorPreview}
          />
        );
        break;
      case "featuresBadges":
        component = (
          <FeaturesBadgesSection
            content={section.content}
            theme={config.theme}
            isEditorPreview={isEditorPreview}
          />
        );
        break;
      case "testimonials":
        component = (
          <TestimonialsSection
            content={section.content}
            theme={config.theme}
            isEditorPreview={isEditorPreview}
          />
        );
        break;
      case "ctaBanner":
        component = (
          <CtaBannerSection
            content={section.content}
            theme={config.theme}
            isEditorPreview={isEditorPreview}
          />
        );
        break;
      case "faq":
        component = (
          <FaqSection
            content={section.content}
            theme={config.theme}
            isEditorPreview={isEditorPreview}
          />
        );
        break;
      case "contactForm":
        component = (
          <ContactSection
            content={section.content}
            theme={config.theme}
            isEditorPreview={isEditorPreview}
          />
        );
        break;
      case "newsletter":
        component = (
          <NewsletterSection
            content={section.content}
            theme={config.theme}
            isEditorPreview={isEditorPreview}
          />
        );
        break;
      case "blogFeed":
        component = (
          <BlogFeedSection
            content={section.content}
            theme={config.theme}
            companyId={companyId}
            isEditorPreview={isEditorPreview}
          />
        );
        break;
      default:
        component = (
          <div className="p-8 border border-dashed border-zinc-300 dark:border-zinc-700 text-center text-sm text-zinc-500 rounded-xl my-4">
            Custom Section ({section.type})
          </div>
        );
    }

    if (isEditorPreview && !isPreviewMode) {
      return (
        <div
          key={section.id}
          onClick={(e) => {
            e.stopPropagation();
            onSelectSection?.(section.id);
          }}
          className={`relative cursor-pointer transition-all duration-200 group ${
            isSelected
              ? "ring-4 ring-rose-500 ring-offset-2 z-20"
              : "hover:outline-dashed hover:outline-2 hover:outline-rose-400/70"
          }`}
        >
          {isSelected && (
            <div className="absolute top-2 left-2 z-30 px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-bold shadow-md flex items-center gap-1.5 pointer-events-none">
              <span>Selected:</span>
              <span className="capitalize">{section.type}</span>
            </div>
          )}
          {component}
        </div>
      );
    }

    return <React.Fragment key={section.id}>{component}</React.Fragment>;
  };

  return (
    <EditableContentProvider
      componentOverrides={config.componentOverrides || {}}
      tenantSlug={mergedStoreData.slug || config.storeSlug || "store"}
      isEditorMode={isEditorPreview}
      isPreviewMode={isPreviewMode}
      selectedTargetId={selectedTargetId}
      selectedElement={selectedElement}
      onSelectElement={onSelectElement}
      onUpdateOverride={onUpdateOverride}
      onNavigatePage={onNavigatePage}
    >
      <StoreContextProvider
        initialStore={mergedStoreData}
        userRole="ADMIN"
        userId={companyId || "admin-preview"}
        componentOverrides={config.componentOverrides || {}}
      >
        <StoreDataSync data={mergedStoreData} />
        <div
          className="w-full min-h-screen text-zinc-900 dark:text-zinc-100 selection:bg-rose-500 selection:text-white"
          style={
            {
              fontFamily: config.theme?.bodyFont,
              "--primary-color": config.theme?.primaryColor || canonicalTemplate.defaultTheme.primaryColor,
              "--secondary-color": config.theme?.secondaryColor || canonicalTemplate.defaultTheme.secondaryColor,
            } as React.CSSProperties
          }
        >
          <LayoutComponent params={{ storeFormData: mergedStoreData }}>
            {isHomepage ? (
              <div className="relative">
                <ThemeHeroImageRoleAdapter
                  descriptors={heroImageRoleDescriptors}
                  templateId={canonicalTemplate.id}
                  supportingMode={getSecondaryImageRenderMode(canonicalTemplate.id)}
                >
                  <BodyComponent
                  pageData={mergedStoreData}
                  companyId={companyId}
                  paymentMethods={paymentMethods}
                  ghubaData={ghubaData}
                  />
                </ThemeHeroImageRoleAdapter>

                {/* In Editor mode (non-preview), show active template HUD badge */}
                {isEditorPreview && !isPreviewMode && (
                  <div className="fixed bottom-4 right-4 z-40 bg-zinc-950/90 backdrop-blur border border-rose-500/40 text-white rounded-xl px-4 py-2.5 shadow-2xl flex items-center gap-3 pointer-events-auto">
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <div className="text-xs">
                      <div className="font-semibold text-rose-400 flex items-center gap-1.5">
                        <span>{canonicalTemplate.name}</span>
                        <span className="text-[10px] bg-rose-950/60 text-rose-300 border border-rose-800/60 px-1.5 py-0.5 rounded font-mono">
                          {canonicalTemplate.id}
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-400 font-mono">
                        Shell: {canonicalTemplate.shellLayout} &bull; Body: {canonicalTemplate.bodyComponent}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
                {(activePage?.sections || []).filter((s) => s.isVisible !== false).map((sec) => (
                  <SectionErrorBoundary
                    key={sec.id}
                    sectionId={sec.id}
                    sectionType={sec.type}
                  >
                    {renderCustomSection(sec)}
                  </SectionErrorBoundary>
                ))}

                {(!activePage?.sections || activePage.sections.length === 0) && (
                  <div className="py-24 text-center text-zinc-500 space-y-3">
                    <h3 className="text-xl font-bold">This page has no sections yet.</h3>
                    <p className="text-sm">Add sections in the website builder to populate this subpage.</p>
                  </div>
                )}
              </div>
            )}
          </LayoutComponent>
        </div>
      </StoreContextProvider>
    </EditableContentProvider>
  );
}
