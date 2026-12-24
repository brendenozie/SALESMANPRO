/**
 * lib/website-builder/registry/automotive.ts
 * Template group: automotive (2 templates)
 */

import {
  TemplateDefinition,
  AuthenticSectionDefinition,
} from "@/types/website-builder";
import {
  makeEcommercePages,
  makeBookingPages,
  makeCoursePages,
  makeShell,
} from "./helpers";

/* =========================================================================
   AUTHENTIC SECTION DEFINITIONS
   ========================================================================= */

export const AUTOMOTIVE_SECTIONS: AuthenticSectionDefinition[] = [
  {
    id: "automotive-hero",
    name: "Automotive Showroom Hero",
    component: "HeroSection",
    type: "hero",
    category: "hero",
    editableProps: ["headline", "subline"],
    defaultContent: {
      headline: "Find your next vehicle",
      subline: "See what we have, book a test drive, or ask us a question.",
    },
  },
  {
    id: "automotive-featured",
    name: "Featured Showroom Inventory",
    component: "AutomotiveFeaturedListingsWrapper",
    type: "productGrid",
    category: "commerce",
    editableProps: ["title", "limit"],
    defaultContent: { title: "Featured vehicles", limit: 6 },
    dataSource: { type: "products", filter: "featured", limit: 6 },
  },
  {
    id: "how-it-works",
    name: "Buying & Trade-In Process",
    component: "HowItWorks",
    type: "imageWithText",
    category: "content",
    editableProps: ["title", "subtitle"],
    defaultContent: { title: "How buying works", subtitle: "Three steps, and you can ask us anything on the way." },
  },
  {
    id: "browse-by-category",
    name: "Browse by Vehicle Body Style",
    component: "BrowseByCategory",
    type: "categoryGrid",
    category: "commerce",
    editableProps: ["title"],
    defaultContent: { title: "Browse by type" },
    dataSource: { type: "categories" },
  },
  {
    id: "automotive-locations",
    name: "Dealership Showroom Locations",
    component: "TrendingLocations",
    type: "categoryGrid",
    category: "content",
    editableProps: ["title"],
    defaultContent: { title: "Our locations" },
  },
  {
    id: "popular-vehicles",
    name: "Latest Arrivals",
    component: "PopularVehiclesWrapper",
    type: "productGrid",
    category: "commerce",
    editableProps: ["title", "limit"],
    defaultContent: { title: "Latest arrivals", limit: 6 },
    dataSource: { type: "products", limit: 6 },
  },
  {
    id: "video-showcase",
    name: "Vehicle Walkthrough Videos",
    component: "VideoShowcaseSection",
    type: "imageWithText",
    category: "media",
    editableProps: ["title", "subtitle"],
    defaultContent: { title: "Our videos", subtitle: "" },
  },
  {
    id: "market-insights",
    name: "Payment Calculator & Prices",
    component: "MarketInsightsSection",
    type: "imageWithText",
    category: "content",
    editableProps: ["title", "subtitle"],
    defaultContent: { title: "What will it cost?", subtitle: "" },
  },
  {
    id: "automotive-testimonials",
    name: "Customer Reviews & Testimonials",
    component: "TestimonialsCarouselSection",
    type: "testimonials",
    category: "social",
    editableProps: ["title"],
    defaultContent: { title: "What our customers say" },
    dataSource: { type: "testimonials" },
  },
];

/* =========================================================================
   TEMPLATE DEFINITIONS
   ========================================================================= */

export const AUTOMOTIVE_TEMPLATES: Record<string, TemplateDefinition> = {
  // 26. AUTOMOTIVE - DEALERSHIP 1
  "automotive@v1": {
    id: "automotive@v1",
    version: "1.0.0",
    name: "Premier Car Dealership & Motors (Layout 1)",
    category: "automotive",
    variant: "dealership-1",
    shellLayout: "AutomotiveLayout",
    bodyComponent: "AutomotiveSite",
    capabilities: ["vehicles", "services", "bookings"],
    defaultTheme: {
      primaryColor: "#E11D48",
      secondaryColor: "#0F172A",
      accentColor: "#F59E0B",
      headingFont: "Montserrat, sans-serif",
      bodyFont: "Inter, sans-serif",
      buttonRadius: "md",
      cardRadius: "lg",
    },
    defaultPages: [
      { id: "p-home", slug: "home", title: "Home", pageType: "HOME", isHomepage: true },
      { id: "p-inventory", slug: "inventory", title: "Vehicle Inventory", pageType: "PRODUCT_LIST", nativeSubpath: "automotive/products" },
      { id: "p-listings", slug: "listings", title: "Vehicle Listings", pageType: "PRODUCT_LIST", nativeSubpath: "automotive/listings" },
      { id: "p-about", slug: "about", title: "About Us", pageType: "ABOUT", nativeSubpath: "automotive/about" },
      { id: "p-contact", slug: "contact", title: "Contact Dealership", pageType: "CONTACT", nativeSubpath: "automotive/contact" },
    ],
    authenticSections: AUTOMOTIVE_SECTIONS,
    shell: makeShell("Header", "Footer", [
      { id: "nav-inventory", label: "Vehicles", url: "/automotive/listings" },
      { id: "nav-financing", label: "Financing", url: "/automotive/financing" },
      { id: "nav-trade-in", label: "Trade in", url: "/automotive/trade-in" },
      { id: "nav-contact", label: "Contact", url: "/automotive/contact" },
    ]),
  },
  // 27. AUTOMOTIVE - DEALERSHIP 2
  "automotive-2@v1": {
    id: "automotive-2@v1",
    version: "1.0.0",
    name: "Luxury Motors Dealership (Layout 2)",
    category: "automotive",
    variant: "dealership-2",
    shellLayout: "Automotive2Layout",
    bodyComponent: "Automotive2Site",
    capabilities: ["vehicles", "services", "bookings"],
    defaultTheme: {
      primaryColor: "#0F172A",
      secondaryColor: "#D97706",
      accentColor: "#38BDF8",
      headingFont: "Playfair Display, serif",
      bodyFont: "Inter, sans-serif",
      buttonRadius: "none",
      cardRadius: "md",
    },
    defaultPages: [
      { id: "p-home", slug: "home", title: "Home", pageType: "HOME", isHomepage: true },
      { id: "p-inventory", slug: "inventory", title: "Showroom", pageType: "PRODUCT_LIST", nativeSubpath: "automotive/products" },
      { id: "p-listings", slug: "listings", title: "Listings", pageType: "PRODUCT_LIST", nativeSubpath: "automotive/listings" },
      { id: "p-about", slug: "about", title: "About", pageType: "ABOUT", nativeSubpath: "automotive/about" },
      { id: "p-contact", slug: "contact", title: "Contact", pageType: "CONTACT", nativeSubpath: "automotive/contact" },
    ],
    authenticSections: AUTOMOTIVE_SECTIONS,
    shell: makeShell("Header", "Footer", [
      { id: "nav-inventory", label: "Vehicles", url: "/automotive/listings" },
      { id: "nav-financing", label: "Financing", url: "/automotive/financing" },
      { id: "nav-trade-in", label: "Trade in", url: "/automotive/trade-in" },
      { id: "nav-contact", label: "Contact", url: "/automotive/contact" },
    ]),
  },
};
