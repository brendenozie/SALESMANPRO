'use client';
// File: components/site/layouts/ServicesLayout/ServiceSite.tsx

import React from "react";
import { ThemeSectionContainer } from "@/lib/website-builder/createThemeSectionAdapter";
import { useStoreContext } from "@/contexts/StoreContext";
import { StoreForm } from "@/types/typings";

// Above-the-fold components - statically imported
import HeroSection from "../components/HeroSection";

// Direct imports for reliable SSR and zero layout shifts
import AboutSection from '../components/aboutUs';
import ExcellenceSection from '../components/ExcellenceSection';
import ServicesSection from '../components/ServicesSection';
import PricingSection from '../components/PricingSection';
import TestimonialSection from '../components/TestimonialSection';
import FAQSection from '../components/FAQSection';
import CleaningTipsSection from '../components/CleaningTipsSection';
import GetStartedSection from '../components/GetStartedSection';
import BookingFormSection from '../components/BookingFormSection';

export default function ServiceSite({ pageData, companyId }: { pageData: StoreForm, companyId: string }) {
  const { storeFormData } = useStoreContext(); // Use for global theme settings only

  // Use pageData for all content
  const siteData = pageData || storeFormData;
  const hasTestimonials = (siteData?.testimonials?.length ?? 0) > 0;
  const hasFaqs = (siteData?.faqs?.length ?? 0) > 0;

  // If there's any chance data is not yet loaded, guard early:
  if (!siteData) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-600">Loading...</p>
      </div>
    );
  }

  const sectionMap: Record<string, React.ReactNode> = {
    'hero': <HeroSection storeFormData={siteData} heroSlides={siteData.heroSlides} marketplaceListings={siteData.marketplaceListings} />,
    'services-hero': <HeroSection storeFormData={siteData} heroSlides={siteData.heroSlides} marketplaceListings={siteData.marketplaceListings} />,
    'about': <AboutSection />,
    'services-about': <AboutSection />,
    'excellence': <ExcellenceSection slug={siteData.slug} themeSettings={siteData.themeSettings} promotions={siteData.promotions} />,
    'services-excellence': <ExcellenceSection slug={siteData.slug} themeSettings={siteData.themeSettings} promotions={siteData.promotions} />,
    'services': <ServicesSection slug={siteData.slug} themeSettings={siteData.themeSettings} marketplaceListings={siteData.marketplaceListings} />,
    'services-services': <ServicesSection slug={siteData.slug} themeSettings={siteData.themeSettings} marketplaceListings={siteData.marketplaceListings} />,
    'pricing': <PricingSection slug={siteData.slug} currency={siteData.currency} pricingTiers={siteData.pricingTiers} themeSettings={siteData.themeSettings} />,
    'services-pricing': <PricingSection slug={siteData.slug} currency={siteData.currency} pricingTiers={siteData.pricingTiers} themeSettings={siteData.themeSettings} />,
    'testimonial': <TestimonialSection />,
    'testimonials': <TestimonialSection />,
    'services-testimonial': <TestimonialSection />,
    'services-testimonials': <TestimonialSection />,
    'faq': <FAQSection />,
    'faqs': <FAQSection />,
    'services-faq': <FAQSection />,
    'services-faqs': <FAQSection />,
    'cleaning-tips': <CleaningTipsSection />,
    'services-cleaning-tips': <CleaningTipsSection />,
    'booking-form': <BookingFormSection />,
    'services-booking-form': <BookingFormSection />,
    'get-started': <GetStartedSection />,
    'services-get-started': <GetStartedSection />,
  };

  const staticFallback = (
    <>
      <div id="section-hero" data-editor-section="hero" data-editor-component="HeroSection">
        <HeroSection storeFormData={siteData} heroSlides={siteData.heroSlides} marketplaceListings={siteData.marketplaceListings} />
      </div>
      <div id="section-about" data-editor-section="about" data-editor-component="AboutSection">
        <AboutSection />
      </div>
      <div id="section-excellence" data-editor-section="excellence" data-editor-component="ExcellenceSection">
        <ExcellenceSection slug={siteData.slug} themeSettings={siteData.themeSettings} promotions={siteData.promotions} />
      </div>
      <div id="section-services" data-editor-section="services" data-editor-component="ServicesSection">
        <ServicesSection slug={siteData.slug} themeSettings={siteData.themeSettings} marketplaceListings={siteData.marketplaceListings} />
      </div>
      <div id="section-pricing" data-editor-section="pricing" data-editor-component="PricingSection">
        <PricingSection slug={siteData.slug} currency={siteData.currency} pricingTiers={siteData.pricingTiers} themeSettings={siteData.themeSettings} />
      </div>
      <div id="section-testimonial" data-editor-section="testimonial" data-editor-component="TestimonialSection">
        <TestimonialSection />
      </div>
      <div id="section-faq" data-editor-section="faq" data-editor-component="FAQSection">
        <FAQSection />
      </div>
      <div id="section-cleaning-tips" data-editor-section="cleaning-tips" data-editor-component="CleaningTipsSection">
        <CleaningTipsSection />
      </div>
      <div id="section-booking-form" data-editor-section="booking-form" data-editor-component="BookingFormSection">
        <BookingFormSection />
      </div>
      <div id="section-get-started" data-editor-section="get-started" data-editor-component="GetStartedSection">
        <GetStartedSection />
      </div>
    </>
  );

  return (
    <ThemeSectionContainer sections={pageData?.sections} sectionMap={sectionMap} staticFallback={staticFallback} />
  );
}
