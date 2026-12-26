/**
 * lib/website-builder/registry/bookings.ts
 * Template group: bookings (6 templates)
 */

import {
  TemplateDefinition,
  AuthenticSectionDefinition,
} from "@/types/website-builder";
import { BARBER_COPY, DRY_COPY, HUB_COPY, SALON_COPY } from "./booking-copy";
import {
  makeEcommercePages,
  makeBookingPages,
  makeCoursePages,
  makeShell,
} from "./helpers";

/* =========================================================================
   AUTHENTIC SECTION DEFINITIONS
   ========================================================================= */

export const SERVICES_SECTIONS: AuthenticSectionDefinition[] = [
  {
    id: "services-hero",
    name: "Service Agency Hero Banner",
    component: "HeroSection",
    type: "hero",
    category: "hero",
    editableProps: ["headline", "subline", "buttonText"],
    defaultContent: {
      headline: "Professional Quality Services You Can Trust",
      subline: "Certified experts delivering prompt, reliable solutions.",
      buttonText: "Book a service",
    },
  },
  {
    id: "services-about",
    name: "About Our Company",
    component: "AboutSection",
    type: "imageWithText",
    category: "content",
    editableProps: ["title", "description"],
    defaultContent: { title: "Experience & Commitment", description: "Delivering proven value and guaranteed satisfaction on every project." },
  },
  {
    id: "services-excellence",
    name: "Service Guarantees",
    component: "ExcellenceSection",
    type: "featuresBadges",
    category: "content",
    editableProps: ["title", "subtitle"],
    defaultContent: { title: "Our Quality Guarantee", subtitle: "Transparent pricing, insured work, and rapid turnaround." },
  },
  {
    id: "services-list",
    name: "Services Showcase",
    component: "ServicesSection",
    type: "productGrid",
    category: "commerce",
    editableProps: ["title", "subtitle"],
    defaultContent: { title: "Our Core Services", subtitle: "Tailored commercial and residential solutions" },
    dataSource: { type: "products" },
  },
  {
    id: "services-pricing",
    name: "Transparent Pricing Tiers",
    component: "PricingSection",
    type: "productGrid",
    category: "commerce",
    editableProps: ["title", "subtitle"],
    defaultContent: { title: "Package Pricing", subtitle: "Clear, upfront pricing with no hidden fees" },
  },
  {
    id: "services-testimonials",
    name: "Customer Reviews",
    component: "TestimonialSection",
    type: "testimonials",
    category: "social",
    editableProps: ["title"],
    defaultContent: { title: "Client Testimonials" },
    dataSource: { type: "testimonials" },
  },
  {
    id: "services-faqs",
    name: "Frequently Asked Questions",
    component: "FAQSection",
    type: "faq",
    category: "content",
    editableProps: ["title"],
    defaultContent: { title: "Service FAQs" },
  },
  {
    id: "services-tips",
    name: "Expert Advice & Tips",
    component: "CleaningTipsSection",
    type: "imageWithText",
    category: "content",
    editableProps: ["title", "subtitle"],
    defaultContent: { title: "Expert Maintenance Tips", subtitle: "Simple practices to prolong longevity." },
  },
  {
    id: "services-get-started",
    name: "Get Started Banner",
    component: "GetStartedSection",
    type: "ctaBanner",
    category: "conversion",
    editableProps: ["title", "buttonText"],
    defaultContent: { title: "Ready for a Free Assessment?", buttonText: "Get Started" },
  },
  {
    id: "services-booking-form",
    name: "Direct Booking Request Form",
    component: "BookingFormSection",
    type: "contact",
    category: "conversion",
    editableProps: ["title"],
    defaultContent: { title: "Book a Service Slot" },
  },
];

/**
 * Barbershop and Dry Cleaning each have their own sections, in their own order and look, over the shared
 * booking engine. They keep the section ids they were first published with. The words of a section are the
 * ones under its key in the copy.
 */
const tradeSections = (
  copy: typeof BARBER_COPY | typeof DRY_COPY,
  rows: [keyof typeof DRY_COPY, string, string][]
): AuthenticSectionDefinition[] => {
  const kinds: Record<keyof typeof DRY_COPY, Pick<AuthenticSectionDefinition, "component" | "type" | "category" | "dataSource">> = {
    hero: { component: "Hero", type: "hero", category: "hero" },
    features: { component: "FeaturesSection", type: "featuresBadges", category: "content" },
    services: { component: "MassageFeatures", type: "productGrid", category: "commerce", dataSource: { type: "products" } },
    tracking: { component: "OrderTrackingSection", type: "custom", category: "conversion" },
    team: { component: "BookingTeamSection", type: "imageWithText", category: "content" },
    pricing: { component: "PricingAndStatsSection", type: "productGrid", category: "commerce" },
    gallery: { component: "StyleGallerySection", type: "imageWithText", category: "media" },
    benefits: { component: "BenefitsSection", type: "imageWithText", category: "content" },
    testimonials: { component: "TestimonialsSection", type: "testimonials", category: "social" },
    faqs: { component: "FAQsSection", type: "faq", category: "content" },
    visit: { component: "BookingVisitSection", type: "contact", category: "content" },
    cta: { component: "CtaSection", type: "ctaBanner", category: "conversion" },
  };
  return rows.map(([key, id, name]) => {
    // The about button is edited on the page itself.
    const { buttonText, ...text } = (copy as Record<string, any>)[key] as Record<string, string>;
    const defaultContent = buttonText && key !== "benefits" ? { ...text, buttonText } : text;
    return { id, name, ...kinds[key], editableProps: [...Object.keys(defaultContent), ...(key === "benefits" ? ["description"] : []), "badge"], defaultContent };
  });
};

export const BARBERSHOP_BOOKINGS_SECTIONS = tradeSections(BARBER_COPY, [
  ["hero", "barbershop-hero", "Shop Front & Booking Panel"],
  ["services", "massage-features", "Service Menu"],
  ["team", "barbershop-team", "Barbers"],
  ["gallery", "style-gallery", "Portfolio"],
  ["pricing", "pricing-stats", "Scoreboard & Packages"],
  ["features", "barbershop-features", "Why Choose Us"],
  ["benefits", "barbershop-benefits", "About the Shop"],
  ["testimonials", "barbershop-testimonials", "Client Reviews"],
  ["visit", "barbershop-visit", "Hours & Map"],
  ["faqs", "barbershop-faqs", "Questions"],
  ["cta", "barbershop-cta", "Message the Shop"],
]);

export const DRYCLEANING_BOOKINGS_SECTIONS = tradeSections(DRY_COPY, [
  ["hero", "drycleaning-hero", "Hero & Order Card"],
  ["services", "drycleaning-services", "Garment Price List"],
  ["features", "drycleaning-features", "How It Works"],
  ["tracking", "drycleaning-tracking", "Order Tracking"],
  ["pricing", "drycleaning-pricing", "Figures & Bundles"],
  ["gallery", "drycleaning-gallery", "Finished Work Gallery"],
  ["benefits", "drycleaning-benefits", "About the Business"],
  ["testimonials", "drycleaning-testimonials", "Customer Reviews"],
  ["team", "drycleaning-team", "Team"],
  ["cta", "drycleaning-cta", "Message Form"],
  ["faqs", "drycleaning-faqs", "Questions"],
  ["visit", "drycleaning-visit", "Hours & Map"],
]);

/**
 * The two Booking & Appointments themes have the same sections over the same engine, each with its own
 * order, names and starting text. The ids are shared, because published sites refer to them.
 */
const bookingSections = (
  copy: typeof HUB_COPY | typeof SALON_COPY,
  names: Record<string, string>,
  order: string[]
): AuthenticSectionDefinition[] => {
  const all: Record<string, AuthenticSectionDefinition> = {
    hero: { id: "bookings-hero", name: names.hero, component: "HeroSection", type: "hero", category: "hero", editableProps: ["headline", "subline", "buttonText"], defaultContent: { ...copy.hero } },
    features: { id: "bookings-features", name: names.features, component: "FeaturesSection", type: "featuresBadges", category: "content", editableProps: ["title", "description"], defaultContent: { ...copy.features } },
    services: { id: "bookings-massage-features", name: names.services, component: "MessagesSection", type: "productGrid", category: "commerce", editableProps: ["title", "description"], defaultContent: { ...copy.services }, dataSource: { type: "products" } },
    team: { id: "bookings-team", name: names.team, component: "BookingTeamSection", type: "imageWithText", category: "content", editableProps: ["title", "description"], defaultContent: { ...copy.team } },
    pricing: { id: "bookings-pricing-and-stats", name: names.pricing, component: "PricingAndStatsSection", type: "productGrid", category: "commerce", editableProps: ["title", "subtitle"], defaultContent: { ...copy.pricing } },
    benefits: { id: "bookings-benefits", name: names.benefits, component: "BenefitsSection", type: "imageWithText", category: "content", editableProps: ["title", "description"], defaultContent: { ...copy.benefits } },
    testimonials: { id: "bookings-testimonials", name: names.testimonials, component: "TestimonialsSection", type: "testimonials", category: "social", editableProps: ["title", "description"], defaultContent: { ...copy.testimonials } },
    faqs: { id: "bookings-faqs", name: names.faqs, component: "FAQsSection", type: "faq", category: "content", editableProps: ["title", "description"], defaultContent: { ...copy.faqs } },
    visit: { id: "bookings-visit", name: names.visit, component: "BookingVisitSection", type: "contact", category: "content", editableProps: ["title", "description"], defaultContent: { ...copy.visit } },
    cta: { id: "bookings-cta", name: names.cta, component: "CtaSection", type: "ctaBanner", category: "conversion", editableProps: ["title", "description", "buttonText"], defaultContent: { ...copy.cta } },
  };
  return order.map((key) => all[key]);
};

export const BOOKINGS_APPOINTMENTS_SECTIONS = bookingSections(
  HUB_COPY,
  { hero: "Hero & Booking Ticket", features: "How Booking Works", services: "Service Finder", team: "Team", pricing: "Figures & Packages", benefits: "About the Business", testimonials: "Client Reviews", faqs: "Questions", visit: "Hours & Map", cta: "Message Form" },
  ["hero", "services", "team", "features", "pricing", "benefits", "testimonials", "faqs", "visit", "cta"]
);

export const SALON_BOOKINGS_SECTIONS = bookingSections(
  SALON_COPY,
  { hero: "Photo Hero & Reservation Bar", services: "Signature Treatments", features: "The Experience", team: "Therapists", pricing: "Treatment Menu & Packages", benefits: "Our Story", testimonials: "Guest Book", faqs: "Before You Visit", visit: "Hours, Map & Contact", cta: "Reserve Banner" },
  ["hero", "services", "features", "team", "pricing", "benefits", "testimonials", "faqs", "visit", "cta"]
);

const CONSULTANCY_SECTIONS: AuthenticSectionDefinition[] = [
  {
    id: "consultancy-herosection",
    name: "Hero Showcase",
    component: "HeroSection",
    type: "hero",
    category: "hero",
    editableProps: ["headline", "subline", "buttonText", "buttonLink", "imageUrl"],
    defaultContent: {
      headline: "Premium Consultancy & Advisory",
      subline: "Authentic quality, curated selections, and reliable service tailored for you.",
      buttonText: "Explore Collection",
      buttonLink: "/products",
    },
  },
  {
    id: "consultancy-socialproofsection",
    name: "Social Proof & Partners",
    component: "SocialProofSection",
    type: "custom",
    category: "social",
    editableProps: ["title", "subtitle", "description"],
    defaultContent: {
    title: "Social Proof & Partners",
    subtitle: "Built with passion and dedication to excellence.",
    description: "Discover how our Consultancy & Advisory experience delivers the highest standards of quality.",
  },
  },
  {
    id: "consultancy-aboutsection",
    name: "About",
    component: "AboutSection",
    type: "imageWithText",
    category: "content",
    editableProps: ["title", "subtitle", "description"],
    defaultContent: {
    title: "About",
    subtitle: "Built with passion and dedication to excellence.",
    description: "Discover how our Consultancy & Advisory experience delivers the highest standards of quality.",
  },
  },
  {
    id: "consultancy-servicessection",
    name: "Our Services",
    component: "ServicesSection",
    type: "imageWithText",
    category: "content",
    editableProps: ["title", "subtitle", "description"],
    defaultContent: {
    title: "Our Services",
    subtitle: "Built with passion and dedication to excellence.",
    description: "Discover how our Consultancy & Advisory experience delivers the highest standards of quality.",
  },
  },
  {
    id: "consultancy-featuredlistings",
    name: "Featured Listings",
    component: "FeaturedListings",
    type: "productGrid",
    category: "commerce",
    editableProps: ["title", "subtitle", "limit"],
    defaultContent: {
      title: "Featured Listings",
      subtitle: "Discover our latest and most popular items in Consultancy & Advisory",
      limit: 8,
    },
    dataSource: { type: "products", filter: "featured", limit: 8 },
  },
  {
    id: "consultancy-howitworks",
    name: "How It Works",
    component: "HowItWorks",
    type: "imageWithText",
    category: "content",
    editableProps: ["title", "subtitle", "description"],
    defaultContent: {
    title: "How It Works",
    subtitle: "Built with passion and dedication to excellence.",
    description: "Discover how our Consultancy & Advisory experience delivers the highest standards of quality.",
  },
  },
  {
    id: "consultancy-browsebycategory",
    name: "Browse by Category",
    component: "BrowseByCategory",
    type: "categoryGrid",
    category: "commerce",
    editableProps: ["title", "subtitle", "description"],
    defaultContent: {
      title: "Explore by Category",
      subtitle: "Browse our curated departments and collections",
    },
    dataSource: { type: "categories" },
  },
  {
    id: "consultancy-videoshowcasesection",
    name: "Video Showcase",
    component: "VideoShowcaseSection",
    type: "imageWithText",
    category: "content",
    editableProps: ["title", "subtitle", "description"],
    defaultContent: {
    title: "Video Showcase",
    subtitle: "Built with passion and dedication to excellence.",
    description: "Discover how our Consultancy & Advisory experience delivers the highest standards of quality.",
  },
  },
  {
    id: "consultancy-testimonialscarouselsection",
    name: "Customer Reviews Carousel",
    component: "TestimonialsCarouselSection",
    type: "testimonials",
    category: "social",
    editableProps: ["title", "subtitle"],
    defaultContent: {
      title: "What Our Customers Say",
      subtitle: "Real stories from satisfied clients and verified buyers",
    },
    dataSource: { type: "testimonials" },
  },
  {
    id: "consultancy-calltoactionsection",
    name: "Call to Action",
    component: "CallToActionSection",
    type: "custom",
    category: "conversion",
    editableProps: ["title", "subtitle", "description"],
    defaultContent: {
    title: "Call to Action",
    subtitle: "Built with passion and dedication to excellence.",
    description: "Discover how our Consultancy & Advisory experience delivers the highest standards of quality.",
  },
  },
];

/* =========================================================================
   TEMPLATE DEFINITIONS
   ========================================================================= */

export const BOOKINGS_TEMPLATES: Record<string, TemplateDefinition> = {
  // 32. SERVICES
  "services@v1": {
    id: "services@v1",
    version: "1.0.0",
    name: "Professional Agency & Service Provider",
    category: "services",
    variant: "default",
    shellLayout: "ServicesLayout",
    bodyComponent: "ServiceSite",
    capabilities: ["services", "bookings", "reviews"],
    defaultTheme: {
      primaryColor: "#4F46E5",
      secondaryColor: "#0EA5E9",
      accentColor: "#10B981",
      headingFont: "Inter, sans-serif",
      bodyFont: "Inter, sans-serif",
      buttonRadius: "lg",
      cardRadius: "xl",
    },
    defaultPages: makeBookingPages("service-provider"),
    authenticSections: SERVICES_SECTIONS,
    shell: makeShell("Header", "Footer", [
      { id: "nav-services", label: "Services", url: "/service-provider/products" },
      { id: "nav-about", label: "About Us", url: "/service-provider/about" },
      { id: "nav-track", label: "My Booking", url: "/service-provider/trackorder" },
      { id: "nav-contact", label: "Contact", url: "/service-provider/contact" },
    ]),
  },
  // 33. BOOKINGS
  "bookings@v1": {
    id: "bookings@v1",
    version: "1.0.0",
    name: "General Appointment & Booking Hub",
    category: "bookings",
    variant: "default",
    shellLayout: "BookingsLayout",
    bodyComponent: "BookingsSite",
    capabilities: ["services", "bookings", "reviews"],
    defaultTheme: {
      primaryColor: "#0284C7",
      secondaryColor: "#10B981",
      accentColor: "#F59E0B",
      headingFont: "Inter, sans-serif",
      bodyFont: "Inter, sans-serif",
      buttonRadius: "lg",
      cardRadius: "xl",
    },
    defaultPages: makeBookingPages("bookings"),
    authenticSections: BOOKINGS_APPOINTMENTS_SECTIONS,
    shell: makeShell("Header", "Footer", [
      { id: "nav-services", label: "Services", url: "/bookings/services" },
      { id: "nav-booking", label: "My Booking", url: "/bookings/trackorder" },
      { id: "nav-about", label: "About", url: "/bookings/about" },
      { id: "nav-contact", label: "Contact", url: "/bookings/contact" },
    ]),
  },
  // 34. BARBERSHOP
  "barbershop@v1": {
    id: "barbershop@v1",
    version: "1.0.0",
    name: "Classic Barbershop & Grooming",
    category: "bookings",
    variant: "barbershop",
    shellLayout: "BarbershopBookingsLayout",
    bodyComponent: "BarbershopBookingsSite",
    capabilities: ["services", "bookings", "reviews"],
    defaultTheme: {
      primaryColor: "#78350F",
      secondaryColor: "#D97706",
      accentColor: "#DC2626",
      headingFont: "Playfair Display, serif",
      bodyFont: "Inter, sans-serif",
      buttonRadius: "none",
      cardRadius: "md",
    },
    defaultPages: makeBookingPages("bookings"),
    authenticSections: BARBERSHOP_BOOKINGS_SECTIONS,
    shell: makeShell("Header", "Footer", [
      { id: "nav-services", label: "Services", url: "/bookings/services" },
      { id: "nav-about", label: "The Shop", url: "/bookings/about" },
      { id: "nav-booking", label: "My Booking", url: "/bookings/trackorder" },
      { id: "nav-contact", label: "Contact", url: "/bookings/contact" },
    ]),
  },
  // 56. SALON & SPA BOOKINGS
  "salon-bookings@v1": {
    id: "salon-bookings@v1",
    version: "1.0.0",
    name: "Luxury Salon & Spa Bookings",
    category: "bookings",
    variant: "salon",
    shellLayout: "SalonBookingsLayout",
    bodyComponent: "SalonBookingsSite",
    capabilities: ["services", "bookings", "reviews"],
    defaultTheme: {
      primaryColor: "#0D9488",
      secondaryColor: "#F59E0B",
      accentColor: "#EC4899",
      headingFont: "Playfair Display, serif",
      bodyFont: "Inter, sans-serif",
      buttonRadius: "lg",
      cardRadius: "xl",
    },
    // Every Booking & Appointments theme shares the pages under /bookings.
    defaultPages: makeBookingPages("bookings"),
    authenticSections: SALON_BOOKINGS_SECTIONS,
    shell: makeShell("Header", "Footer", [
      { id: "nav-services", label: "Treatments", url: "/bookings/services" },
      { id: "nav-about", label: "Our Story", url: "/bookings/about" },
      { id: "nav-booking", label: "My Booking", url: "/bookings/trackorder" },
      { id: "nav-contact", label: "Contact", url: "/bookings/contact" },
    ]),
  },
  // 35. DRYCLEANING
  "drycleaning@v1": {
    id: "drycleaning@v1",
    version: "1.0.0",
    name: "Drycleaning & Laundry Express",
    category: "bookings",
    variant: "drycleaning",
    shellLayout: "DrycleaningBookingsLayout",
    bodyComponent: "DrycleaningBookingsSite",
    capabilities: ["services", "bookings", "reviews"],
    defaultTheme: {
      primaryColor: "#0284C7",
      secondaryColor: "#0D9488",
      accentColor: "#F59E0B",
      headingFont: "Inter, sans-serif",
      bodyFont: "Inter, sans-serif",
      buttonRadius: "lg",
      cardRadius: "xl",
    },
    defaultPages: makeBookingPages("bookings"),
    authenticSections: DRYCLEANING_BOOKINGS_SECTIONS,
    shell: makeShell("Header", "Footer", [
      { id: "nav-services", label: "Services", url: "/bookings/services" },
      { id: "nav-about", label: "About", url: "/bookings/about" },
      { id: "nav-booking", label: "My Booking", url: "/bookings/trackorder" },
      { id: "nav-contact", label: "Contact", url: "/bookings/contact" },
    ]),
  },
  // 30. CONSULTANCY
  "consultancy@v1": {
    id: "consultancy@v1",
    version: "1.0.0",
    name: "Executive Advisory & Business Coaching",
    category: "consultancy",
    variant: "default",
    shellLayout: "ConsultancyLayout",
    bodyComponent: "ConsultancySite",
    capabilities: ["services", "bookings", "reviews"],
    defaultTheme: {
      primaryColor: "#1E293B",
      secondaryColor: "#CA8A04",
      accentColor: "#0284C7",
      headingFont: "Playfair Display, serif",
      bodyFont: "Inter, sans-serif",
      buttonRadius: "md",
      cardRadius: "lg",
    },
    defaultPages: makeBookingPages("consultant"),
    authenticSections: CONSULTANCY_SECTIONS,
  },
};
