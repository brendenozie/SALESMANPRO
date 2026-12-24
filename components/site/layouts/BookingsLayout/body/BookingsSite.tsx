'use client';

import React from 'react';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import type { StoreForm } from '@/types/typings';
import Hero from './components/HeroSection';
import FeaturesSection from './components/FeaturesSection';
import ServicesSection from './components/MessagesSection';
import PricingAndStatsSection from './components/PricingAndStatsSection';
import TeamSection from './components/TeamSection';
import BenefitsSection from './components/BenefitsSection';
import TestimonialsSection from './components/TestimonialsSection';
import CtaSection from './components/CtaSection';
import FAQsSection from './components/FAQsSection';
import VisitSection from './components/VisitSection';

/** Booking & Appointments, theme 1: the general booking hub. */
export default function BookingsSite({ pageData }: { pageData: StoreForm; companyId: string }) {
  const p = pageData as any;
  const sections: [string, string, React.ReactNode][] = [
    ['hero', 'HeroSection', <Hero name={p.name} description={p.description} bannerUrl={p.bannerUrl} marketplaceListings={p.marketplaceListings} heroSlides={p.heroSlides} ownSlides={p.heroSlides} />],
    ['features', 'FeaturesSection', <FeaturesSection name={p.name} description={p.description} themeSettings={p.themeSettings} CoreValues={p.CoreValues} />],
    ['massage-features', 'MessagesSection', <ServicesSection marketplaceListings={p.marketplaceListings} slug={p.slug} themeSettings={p.themeSettings} />],
    ['team', 'BookingTeamSection', <TeamSection />],
    ['pricing-and-stats', 'PricingAndStatsSection', <PricingAndStatsSection stats={p.stats} pricingTiers={p.pricingTiers} themeSettings={p.themeSettings} />],
    ['benefits', 'BenefitsSection', <BenefitsSection name={p.name} description={p.description} bannerUrl={p.bannerUrl} themeSettings={p.themeSettings} promotions={p.promotions} />],
    ['testimonials', 'TestimonialsSection', <TestimonialsSection name={p.name} testimonials={p.testimonials} themeSettings={p.themeSettings} />],
    ['faqs', 'FAQsSection', <FAQsSection name={p.name} faqs={p.faqs} themeSettings={p.themeSettings} />],
    ['visit', 'BookingVisitSection', <VisitSection />],
    ['cta', 'CtaSection', <CtaSection name={p.name} themeSettings={p.themeSettings} />],
  ];
  // The builder stores sections with the template's prefix, older sites without it.
  const sectionMap = Object.fromEntries(sections.flatMap(([id, , node]) => [[id, node], [`bookings-${id}`, node]]));
  const staticFallback = (
    <>
      {sections.map(([id, component, node]) => (
        <div key={id} id={`section-${id}`} data-editor-section={id} data-editor-component={component}>{node}</div>
      ))}
    </>
  );
  return <ThemeSectionContainer sections={p?.sections} sectionMap={sectionMap} staticFallback={staticFallback} />;
}
