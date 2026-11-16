'use client';

import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStoreContext } from "@/contexts/StoreContext";
import { StoreForm } from "@/types/typings";
import Testimonials from "./components/TestimonialsSection";
import Hero from "./components/HeroSection";
import FilterBar from "./components/FilterBarSection";
import Listings from "./components/ListingsSection";
import MarketInsights from "./components/MarketInsightsSection";
import MeetAgents from "./components/MeetAgentsSection";
import MobileAppPromo from "./components/MobileAppPromoSection";
import NewsletterSignup from "./components/NewsletterSignupSection";
import TrendingLocations from "./components/TrendingLocationsSection";
import VirtualTours from "./components/VirtualToursSection";
import { useCallback } from "react";

interface SearchFilters {
  location?: string;
  destination?: string;
  category?: string;
  subcategory?: string;
  date?: string;
  guests?: number;
}

export default function TravelSite({ pageData, companyId }: { pageData: StoreForm, companyId: string }) {
  const router = useRouter();
  const { storeFormData } = useStoreContext(); // Use for global theme settings only
  const [filters, setFilters] = useState<SearchFilters>({
    location: "",
    destination: "",
    category: undefined,
    subcategory: undefined,
    date: "",
    guests: undefined,
  });

  // Use pageData for all content
  const siteData = pageData || storeFormData;

  const [categories, setCategories] = useState<any[]>([]);
  const [featured, setFeatured] = useState<any[]>([]);
  const [testimonials, setTestimonials] = useState<any[]>([]);
  const [faqs, setFaqs] = useState<any[]>([]);

  useEffect(() => {
    setCategories(siteData?.StoreCategory || []);
    setFeatured(siteData?.marketplaceListings || []);
    setTestimonials(siteData?.testimonials || []);
    setFaqs(siteData?.faqs || []);
  }, [siteData]);


  const handleSearch = useCallback((searchFilters: SearchFilters) => {
    // 1. Initialize safe dynamic URL configuration
    const searchParams = new URLSearchParams();

    // 2. Map structural explicit filter keys
    if (searchFilters.location && searchFilters.location.trim() !== "") {
      searchParams.set("location", searchFilters.location.trim());
    }

    if (searchFilters.destination && searchFilters.destination.trim() !== "") {
      searchParams.set("destination", searchFilters.destination.trim());
    }

    if (searchFilters.category && searchFilters.category.trim() !== "") {
      searchParams.set("category", searchFilters.category.trim());
    }

    if (searchFilters.subcategory && searchFilters.subcategory.trim() !== "") {
      searchParams.set("subcategory", searchFilters.subcategory.trim());
    }

    if (searchFilters.date) {
      searchParams.set("date", searchFilters.date);
    }

    if (searchFilters.guests && searchFilters.guests > 0) {
      searchParams.set("guests", String(searchFilters.guests));
    }

    // 3. Build destination query string safely 
    const queryString = searchParams.toString();
    const searchEndpoint = queryString ? `/travel/listings?${queryString}` : `/travel/listings`;

    // 4. Perform optimized router transit navigation
    router.push(searchEndpoint);
  }, [router]);


  const companyLocations = (pageData as any)?.CompanyLocation || (siteData as any)?.CompanyLocation || [];

  const sectionMap: Record<string, React.ReactNode> = {
    'hero': (
      <Hero
        storeFormData={siteData}
        filters={filters}
        setFilters={setFilters}
        onSearch={handleSearch}
        trendingLocations={
          companyLocations.length > 0
            ? companyLocations.map((loc: any) => ({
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
    'travel-hero': (
      <Hero
        storeFormData={siteData}
        filters={filters}
        setFilters={setFilters}
        onSearch={handleSearch}
        trendingLocations={
          companyLocations.length > 0
            ? companyLocations.map((loc: any) => ({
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
    'filter': <FilterBar />,
    'travel-filter': <FilterBar />,
    'listings': <Listings listings={(pageData as any)?.TourPackage?.length ? (pageData as any).TourPackage : pageData?.marketplaceListings} slug={pageData?.slug} />,
    'travel-listings': <Listings listings={(pageData as any)?.TourPackage?.length ? (pageData as any).TourPackage : pageData?.marketplaceListings} slug={pageData?.slug} />,
    'trending-locations': <TrendingLocations destinations={pageData?.destinations} name={pageData?.name} />,
    'travel-trending-locations': <TrendingLocations destinations={pageData?.destinations} name={pageData?.name} />,
    'trending': <TrendingLocations destinations={pageData?.destinations} name={pageData?.name} />,
    'meet-agents': <MeetAgents experts={pageData?.Expert} />,
    'travel-meet-agents': <MeetAgents experts={pageData?.Expert} />,
    'agents': <MeetAgents experts={pageData?.Expert} />,
    'experts': <MeetAgents experts={pageData?.Expert} />,
    'market-insights': (
      <MarketInsights
        virtualTours={[]}
        blogPosts={pageData?.blogs}
        regionCosts={[]}
      />
    ),
    'travel-market-insights': (
      <MarketInsights
        virtualTours={[]}
        blogPosts={pageData?.blogs}
        regionCosts={[]}
      />
    ),
    'insights': (
      <MarketInsights
        virtualTours={[]}
        blogPosts={pageData?.blogs}
        regionCosts={[]}
      />
    ),
    'virtual-tours': <VirtualTours />,
    'travel-virtual-tours': <VirtualTours />,
    'tours': <VirtualTours />,
    'testimonials': <Testimonials />,
    'travel-testimonials': <Testimonials />,
    'mobile-app-promo': <MobileAppPromo />,
    'travel-mobile-app-promo': <MobileAppPromo />,
    'app-promo': <MobileAppPromo />,
    'newsletter-signup': <NewsletterSignup />,
    'newsletter': <NewsletterSignup />,
    'travel-newsletter': <NewsletterSignup />,
    'contact': <NewsletterSignup />,
  };

  const staticFallback = (
    <>
      <div id="section-hero" data-editor-section="hero" data-editor-component="Hero">
        <Hero
          storeFormData={siteData}
          filters={filters}
          setFilters={setFilters}
          onSearch={handleSearch}
          trendingLocations={
            companyLocations.length > 0
              ? companyLocations.map((loc: any) => ({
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
      <div id="section-listings" data-editor-section="listings" data-editor-component="Listings">
        <Listings listings={(pageData as any)?.TourPackage?.length ? (pageData as any).TourPackage : pageData?.marketplaceListings} slug={pageData?.slug} />
      </div>
      <div id="section-trending-locations" data-editor-section="trending-locations" data-editor-component="TrendingLocations">
        <TrendingLocations destinations={pageData?.destinations} name={pageData?.name} />
      </div>
      <div id="section-meet-agents" data-editor-section="meet-agents" data-editor-component="MeetAgents">
        <MeetAgents experts={pageData?.Expert} />
      </div>
      <div id="section-market-insights" data-editor-section="market-insights" data-editor-component="MarketInsights">
        <MarketInsights
          virtualTours={[]}
          blogPosts={pageData?.blogs}
          regionCosts={[]}
        />
      </div>
      <div id="section-virtual-tours" data-editor-section="virtual-tours" data-editor-component="VirtualTours">
        <VirtualTours />
      </div>
      <div id="section-testimonials" data-editor-section="testimonials" data-editor-component="Testimonials">
        <Testimonials />
      </div>
      <div id="section-mobile-app-promo" data-editor-section="mobile-app-promo" data-editor-component="MobileAppPromo">
        <MobileAppPromo />
      </div>
      <div id="section-newsletter-signup" data-editor-section="newsletter-signup" data-editor-component="NewsletterSignup">
        <NewsletterSignup />
      </div>
    </>
  );

  return (
    <div className="font-sans">
      <ThemeSectionContainer sections={pageData?.sections} sectionMap={sectionMap} staticFallback={staticFallback} />
    </div>
  );
}
