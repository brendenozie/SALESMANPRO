"use client";

import React from "react";
import { ThemeSectionContainer } from "@/lib/website-builder/createThemeSectionAdapter";
import { useRouter } from "next/navigation";
import FAQSection from "./components/FAQSection";
import TestimonialsSection from "./components/TestimonialsSection";
import AgentsSection from "./components/AgentsSection";
import BlogSection from "./components/BlogSection";
import CategoriesSection from "./components/CategoriesSection";
import HeroSection from "./components/HeroSection";
import ListingsSection from "./components/ListingsSection";
import NewsletterSection from "./components/NewsletterSection";
import TrendingLocations from "./components/TrendingLocations";
import WhyChooseUs from "./components/WhyChooseUs";
import { StoreForm } from "@/types/typings";
import FeaturedListingsWrapper from "./components/FeaturedListings";


// Updated SearchFilters to include category and subcategory
interface SearchFilters {
  location: string;
  minPrice: string;
  maxPrice: string;
  category?: string; // The ID or slug of the selected category
  subcategory?: string; // The ID or slug of the selected subcategory
  categoryId?: string; // The ID of the selected category
  subcategoryId?: string; // The ID of the selected subcategory
}

//──────────────────────────────────────────────────────────────────────────────
// Main RealEstateSite Component
//──────────────────────────────────────────────────────────────────────────────
export default function RealEstateSite({ pageData, companyId }: { pageData: StoreForm, companyId: string }) {

  const router = useRouter();

  const storeData = pageData || ({} as StoreForm);

  // Destructure data using the potentially updated storeData
  const {
    id,
    name,
    slug,
    description,
    bannerUrl,
    StoreCategory, // Renamed for clarity in props
    marketplaceListings,
    salesAgents,
    metrics,
    awards,
    testimonials,
    faqs,
    CompanyLocation,
    blogs,
    contactPhone,
    CoreValues,
  } = storeData;

  
  // Client Component
const handleSearch = (filters: SearchFilters) => {
  const params = new URLSearchParams();

  if (filters.location) {
    params.set("location", filters.location);
  }

  if (filters.minPrice) {
    params.set("minPrice", String(filters.minPrice));
  }

  if (filters.maxPrice) {
    params.set("maxPrice", String(filters.maxPrice));
  }

  // ✅ Product Category (ObjectId)
  if (filters.categoryId) {
    params.set("categoryId", filters.categoryId);
  }

  // ✅ Optional human-readable category
  if (filters.category) {
    params.set("category", filters.category);
  }

  // ✅ Subcategory name (matches subCategoryName)
  if (filters.subcategory) {
    params.set("subcategory", filters.subcategory);
  }

  // Navigate to listings page
  router.push(`/realestate/listings?${params.toString()}#listings-section`);
};

  const sectionMap: Record<string, React.ReactNode> = {
    'hero': (
      <HeroSection
        store={storeData}
        onSearch={handleSearch}
        trendingLocations={
          CompanyLocation
            ? CompanyLocation.map((loc: any) => ({
                name: loc.name,
                slug: loc.slug || loc.name?.toLowerCase().replace(/\s+/g, "-"),
                metaKeywords: loc.metaKeywords || "",
                status: loc.status || "active",
                parentId: loc.parentId || null,
                ...loc,
              }))
            : []
        }
      />
    ),
    'categories': <CategoriesSection store={storeData} />,
    'featured-listings': <FeaturedListingsWrapper companyId={id} />,
    'trending-locations': (
      <TrendingLocations
        locations={
          CompanyLocation
            ? CompanyLocation.map((loc: any) => ({
                name: loc.name,
                slug: loc.slug || loc.name?.toLowerCase().replace(/\s+/g, "-"),
                metaKeywords: loc.metaKeywords || "",
                status: loc.status || "active",
                parentId: loc.parentId || null,
                ...loc,
              }))
            : []
        }
        slug={slug}
      />
    ),
    'listings': <ListingsSection products={marketplaceListings} slug={slug} />,
    'why-choose-us': <WhyChooseUs CoreValues={CoreValues} metrics={metrics} awards={awards} />,
    'agents': <AgentsSection agents={salesAgents} slug={slug} />,
    'testimonials': <TestimonialsSection testimonials={testimonials} />,
    'faq': <FAQSection faqs={faqs} />,
    'blog': <BlogSection posts={blogs} slug={slug} />,
    'newsletter': <NewsletterSection />,
  };

  const staticFallback = (
    <>
      <div id="section-hero" data-editor-section="hero" data-editor-component="HeroSection">
        <HeroSection
          store={storeData}
          onSearch={handleSearch}
          trendingLocations={
            CompanyLocation
              ? CompanyLocation.map((loc: any) => ({
                  name: loc.name,
                  slug: loc.slug || loc.name?.toLowerCase().replace(/\s+/g, "-"),
                  metaKeywords: loc.metaKeywords || "",
                  status: loc.status || "active",
                  parentId: loc.parentId || null,
                  ...loc,
                }))
              : []
          }
        />
      </div>
      <div id="section-categories" data-editor-section="categories" data-editor-component="CategoriesSection">
        <CategoriesSection store={storeData} />
      </div>
      <div id="section-featured-listings" data-editor-section="featured-listings" data-editor-component="FeaturedListingsWrapper">
        <FeaturedListingsWrapper companyId={id} />
      </div>
      <div id="section-trending-locations" data-editor-section="trending-locations" data-editor-component="TrendingLocations">
        <TrendingLocations
          locations={
            CompanyLocation
              ? CompanyLocation.map((loc: any) => ({
                  name: loc.name,
                  slug: loc.slug || loc.name?.toLowerCase().replace(/\s+/g, "-"),
                  metaKeywords: loc.metaKeywords || "",
                  status: loc.status || "active",
                  parentId: loc.parentId || null,
                  ...loc,
                }))
              : []
          }
          slug={slug}
        />
      </div>
      <div id="section-listings" data-editor-section="listings" data-editor-component="ListingsSection">
        <ListingsSection products={marketplaceListings} slug={slug} />
      </div>
      <div id="section-why-choose-us" data-editor-section="why-choose-us" data-editor-component="WhyChooseUs">
        <WhyChooseUs CoreValues={CoreValues} metrics={metrics} awards={awards} />
      </div>
      <div id="section-agents" data-editor-section="agents" data-editor-component="AgentsSection">
        <AgentsSection agents={salesAgents} slug={slug} />
      </div>
      <div id="section-testimonials" data-editor-section="testimonials" data-editor-component="TestimonialsSection">
        <TestimonialsSection testimonials={testimonials} />
      </div>
      <div id="section-faq" data-editor-section="faq" data-editor-component="FAQSection">
        <FAQSection faqs={faqs} />
      </div>
      <div id="section-blog" data-editor-section="blog" data-editor-component="BlogSection">
        <BlogSection posts={blogs} slug={slug} />
      </div>
      <div id="section-newsletter" data-editor-section="newsletter" data-editor-component="NewsletterSection">
        <NewsletterSection />
      </div>
    </>
  );

  return (
    <div className="font-sans text-gray-800 dark:text-gray-200 bg-gray-50 dark:bg-gray-900 min-h-screen">
      <ThemeSectionContainer sections={pageData?.sections} sectionMap={sectionMap} staticFallback={staticFallback} />
    </div>
  );
}
