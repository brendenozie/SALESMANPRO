"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ThemeSectionContainer } from "@/lib/website-builder/createThemeSectionAdapter";
import { StoreForm } from "@/types/typings";
import AgentsSection from "./components/AgentsSection";
import BlogSection from "./components/BlogSection";
import CategoriesSection from "./components/CategoriesSection";
import FAQSection from "./components/FAQSection";
import FeaturedListingsWrapper from "./components/FeaturedListings";
import HeroSection, { type SearchFilters } from "./components/HeroSection";
import ListingsSection from "./components/ListingsSection";
import NewsletterSection from "./components/NewsletterSection";
import TestimonialsSection from "./components/TestimonialsSection";
import TrendingLocations from "./components/TrendingLocations";
import WhyChooseUs from "./components/WhyChooseUs";

/** The order sections have until the business arranges them in the website builder. */
const SECTIONS: [id: string, component: string][] = [
  ["hero", "HeroSection"], ["categories", "CategoriesSection"], ["featured-listings", "FeaturedListingsWrapper"], ["trending-locations", "TrendingLocations"],
  ["listings", "ListingsSection"], ["why-choose-us", "WhyChooseUs"], ["agents", "AgentsSection"], ["testimonials", "TestimonialsSection"],
  ["faq", "FAQSection"], ["blog", "BlogSection"], ["newsletter", "NewsletterSection"],
];

export default function PropertyManagementSite({ pageData }: { pageData: StoreForm; companyId: string }) {
  const router = useRouter();
  const store = pageData || ({} as StoreForm);
  const { slug, marketplaceListings, salesAgents, metrics, awards, testimonials, faqs, blogs, CoreValues } = store;
  const locations = (store.CompanyLocation || [])
    .map((row: any) => ({ ...row, ...(row.location && typeof row.location === "object" ? row.location : {}) }))
    .filter((location: any) => location.name);

  const search = (filters: SearchFilters) => {
    const params = new URLSearchParams();
    const wanted = {
      location: filters.location, minPrice: filters.minPrice, maxPrice: filters.maxPrice, categoryId: filters.category, subcategory: filters.subcategory,
      transaction: filters.intent === "rent" ? "RENT" : filters.intent === "buy" ? "SALE" : "",
    };
    for (const [key, value] of Object.entries(wanted)) if (value) params.set(key, String(value));
    router.push(`/propertymanagement/listings?${params.toString()}#listings-section`);
  };

  const sectionMap: Record<string, React.ReactNode> = {
    hero: <HeroSection store={store} onSearch={search} trendingLocations={locations} />,
    categories: <CategoriesSection store={store} />,
    "featured-listings": <FeaturedListingsWrapper />,
    "trending-locations": <TrendingLocations locations={locations} />,
    listings: <ListingsSection products={marketplaceListings} />,
    "why-choose-us": <WhyChooseUs CoreValues={CoreValues as any} metrics={metrics as any} awards={awards as any} />,
    agents: <AgentsSection agents={salesAgents} />,
    testimonials: <TestimonialsSection testimonials={testimonials} />,
    faq: <FAQSection faqs={faqs} />,
    blog: <BlogSection posts={blogs} slug={slug} />,
    newsletter: <NewsletterSection />,
  };

  return (
    <div className="font-sans text-gray-800 dark:text-gray-200 bg-gray-50 dark:bg-gray-900 min-h-screen">
      <ThemeSectionContainer
        sections={pageData?.sections}
        sectionMap={sectionMap}
        staticFallback={SECTIONS.map(([id, component]) => (
          <div key={id} id={`section-${id}`} data-editor-section={id} data-editor-component={component}>{sectionMap[id]}</div>
        ))}
      />
    </div>
  );
}
