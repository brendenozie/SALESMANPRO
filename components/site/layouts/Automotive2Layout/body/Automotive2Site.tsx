'use client';

import React from "react";
import { useRouter } from "next/navigation";
import { useStoreContext } from "@/contexts/StoreContext";
import { StoreForm } from "@/types/typings";
import { ThemeSectionContainer } from "@/lib/website-builder/createThemeSectionAdapter";
import { sectionKind, type HomeSection } from "@/components/site/automotive/home";
import { listingsUrl } from "@/components/site/automotive/ui";
import HeroSection from "./components/HeroSection";
import FeaturedListings from "./components/FeaturedListingsSection";
import HowItWorks from "./components/HowItWorksSection";
import BrowseByCategory from "./components/BrowseByCategorySection";
import TrendingLocations from "./components/TrendingLocationsSection";
import PopularVehicles from "./components/PopularVehicleSection";
import VideoShowcaseSection from "./components/VideoShowcaseSection";
import MarketInsightsSection from "./components/MarketInsightsSection";
import TestimonialsCarouselSection from "./components/TestimonialsCarouselSection";

/** The order of the page before it is changed in the website builder, with the builder's name for each section. */
const SECTIONS: [HomeSection, string, string][] = [
  ["hero", "automotive-hero", "HeroSection"], ["featured", "automotive-featured", "AutomotiveFeaturedListingsWrapper"], ["steps", "how-it-works", "HowItWorks"], ["categories", "browse-by-category", "BrowseByCategory"],
  ["locations", "automotive-locations", "TrendingLocations"], ["popular", "popular-vehicles", "PopularVehiclesWrapper"], ["videos", "video-showcase", "VideoShowcaseSection"], ["insights", "market-insights", "MarketInsightsSection"],
  ["testimonials", "automotive-testimonials", "TestimonialsCarouselSection"],
];

export default function Automotive2Site({ pageData }: { pageData: StoreForm; companyId: string }) {
  const { storeFormData } = useStoreContext();
  const router = useRouter();
  const store = (pageData || storeFormData) as any;

  const parts: Record<HomeSection, React.ReactElement> = {
    hero: <HeroSection store={store} onSearch={(query) => router.push(listingsUrl(query))} />,
    featured: <FeaturedListings />,
    steps: <HowItWorks />,
    categories: <BrowseByCategory />,
    locations: <TrendingLocations />,
    popular: <PopularVehicles />,
    videos: <VideoShowcaseSection />,
    insights: <MarketInsightsSection />,
    testimonials: <TestimonialsCarouselSection testimonials={store?.testimonials || []} />,
  };
  const wrap = (kind: HomeSection, id: string, component: string) => (
    <div key={id} id={id} data-editor-section={id} data-editor-component={component}>{parts[kind]}</div>
  );

  return (
    <div className="font-sans">
      <ThemeSectionContainer
        sections={(pageData as any)?.sections}
        renderSection={(section: any) => {
          const kind = sectionKind(section);
          return kind ? wrap(kind, section.id || kind, section.component || kind) : null;
        }}
        fallback={<>{SECTIONS.map(([kind, id, component]) => wrap(kind, id, component))}</>}
      />
    </div>
  );
}
