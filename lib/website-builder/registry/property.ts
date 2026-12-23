/**
 * lib/website-builder/registry/property.ts
 * Template group: property (2 templates)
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

export const REAL_ESTATE_SECTIONS: AuthenticSectionDefinition[] = [
  {
    id: "realestate-hero",
    name: "Property Search & Hero Banner",
    component: "HeroSection",
    type: "hero",
    category: "hero",
    editableProps: ["headline", "subline", "buttonText"],
    defaultContent: {
      headline: "Find Your Perfect Dream Property",
      subline: "Browse homes, land and commercial property, and book a viewing online.",
      buttonText: "Browse Properties",
    },
  },
  {
    id: "property-categories",
    name: "Property Types & Categories",
    component: "CategoriesSection",
    type: "categoryGrid",
    category: "commerce",
    editableProps: ["badgeText", "title", "subtitle"],
    defaultContent: { title: "Browse by Property Type", subtitle: "Find homes, land and commercial property by type." },
    dataSource: { type: "categories" },
  },
  {
    id: "featured-listings",
    name: "Featured Premier Listings",
    component: "FeaturedListingsWrapper",
    type: "productGrid",
    category: "commerce",
    editableProps: ["title", "subtitle", "limit"],
    defaultContent: { title: "Featured Properties", limit: 6 },
    dataSource: { type: "products", filter: "featured", limit: 6 },
  },
  {
    id: "trending-locations",
    name: "Top Neighborhoods & Locations",
    component: "TrendingLocations",
    type: "categoryGrid",
    category: "content",
    editableProps: ["badgeText", "title", "subtitle"],
    defaultContent: { title: "Explore by Location", subtitle: "See what is available in each neighborhood." },
  },
  {
    id: "all-listings",
    name: "All Properties Directory",
    component: "ListingsSection",
    type: "productGrid",
    category: "commerce",
    editableProps: ["title", "subtitle", "limit"],
    defaultContent: { title: "Available Properties", limit: 12 },
    dataSource: { type: "products", limit: 12 },
  },
  {
    id: "why-choose-us",
    name: "Agency Credentials & Core Values",
    component: "WhyChooseUs",
    type: "imageWithText",
    category: "content",
    editableProps: ["title", "subtitle"],
    defaultContent: { title: "Why Work With Us", subtitle: "What you can expect when you buy, rent or list with us." },
  },
  {
    id: "realestate-agents",
    name: "Expert Property Advisors",
    component: "AgentsSection",
    type: "testimonials",
    category: "social",
    editableProps: ["title", "subtitle"],
    defaultContent: { title: "Meet Our Agents", subtitle: "Talk to the person who knows the property." },
  },
  {
    id: "realestate-testimonials",
    name: "Client Success Stories",
    component: "TestimonialsSection",
    type: "testimonials",
    category: "social",
    editableProps: ["title"],
    defaultContent: { title: "What Our Clients Say" },
    dataSource: { type: "testimonials" },
  },
  {
    id: "realestate-faqs",
    name: "Homebuyer & Seller FAQs",
    component: "FAQSection",
    type: "faq",
    category: "content",
    editableProps: ["title"],
    defaultContent: { title: "Questions and Answers" },
  },
  {
    id: "realestate-blog",
    name: "Market Insights & Property Advice",
    component: "BlogSection",
    type: "imageWithText",
    category: "content",
    editableProps: ["title"],
    defaultContent: { title: "Real Estate Market Trends" },
  },
  {
    id: "realestate-newsletter",
    name: "Contact Form",
    component: "NewsletterSection",
    type: "newsletter",
    category: "conversion",
    editableProps: ["title", "subtitle", "buttonText"],
    defaultContent: { title: "Get in Touch", subtitle: "Ask about a property, or tell us what you are looking for.", buttonText: "Send Message" },
  },
];

/* =========================================================================
   TEMPLATE DEFINITIONS
   ========================================================================= */

export const PROPERTY_TEMPLATES: Record<string, TemplateDefinition> = {
  // 36. REAL ESTATE
  "real-estate@v1": {
    id: "real-estate@v1",
    version: "1.0.0",
    name: "Luxury Properties & Realty",
    category: "realestate",
    variant: "default",
    shellLayout: "RealEstateLayout",
    bodyComponent: "RealEstateSite",
    capabilities: ["properties", "services", "bookings"],
    defaultTheme: {
      primaryColor: "#0F172A",
      secondaryColor: "#D97706",
      accentColor: "#059669",
      headingFont: "Playfair Display, serif",
      bodyFont: "Inter, sans-serif",
      buttonRadius: "md",
      cardRadius: "lg",
    },
    defaultPages: [
      { id: "p-home", slug: "home", title: "Home", pageType: "HOME", isHomepage: true },
      { id: "p-properties", slug: "properties", title: "Properties", pageType: "PROPERTY_LIST", nativeSubpath: "realestate/listings" },
      { id: "p-about", slug: "about", title: "About", pageType: "ABOUT", nativeSubpath: "realestate/about" },
      { id: "p-contact", slug: "contact", title: "Contact", pageType: "CONTACT", nativeSubpath: "realestate/contact" },
    ],
    authenticSections: REAL_ESTATE_SECTIONS,
    shell: makeShell("Header", "Footer", [
      { id: "nav-properties", label: "Properties", url: "/realestate/listings" },
      { id: "nav-agents", label: "Agents", url: "/#agents" },
      { id: "nav-about", label: "About", url: "/realestate/about" },
      { id: "nav-contact", label: "Contact", url: "/realestate/contact" },
    ]),
  },
  // 37. PROPERTY MANAGEMENT
  "property-management@v1": {
    id: "property-management@v1",
    version: "1.0.0",
    name: "Property Asset & Tenancy Management",
    category: "realestate",
    variant: "management",
    shellLayout: "PropertyManagementLayout",
    bodyComponent: "PropertyManagementSite",
    capabilities: ["properties", "services", "bookings"],
    defaultTheme: {
      primaryColor: "#1E293B",
      secondaryColor: "#0284C7",
      accentColor: "#10B981",
      headingFont: "Inter, sans-serif",
      bodyFont: "Inter, sans-serif",
      buttonRadius: "md",
      cardRadius: "lg",
    },
    defaultPages: [
      { id: "p-home", slug: "home", title: "Home", pageType: "HOME", isHomepage: true },
      { id: "p-listings", slug: "listings", title: "Managed Listings", pageType: "PROPERTY_LIST", nativeSubpath: "propertymanagement/products" },
      { id: "p-contact", slug: "contact", title: "Contact", pageType: "CONTACT", nativeSubpath: "propertymanagement/contact" },
    ],
    authenticSections: REAL_ESTATE_SECTIONS,
    shell: makeShell("Header", "Footer", [
      { id: "nav-properties", label: "Managed Properties", url: "/listings" },
      { id: "nav-services", label: "Management Services", url: "/services" },
      { id: "nav-contact", label: "Contact Us", url: "/contact" },
    ]),
  },
};
