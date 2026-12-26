'use client';

import React from 'react';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import type { StoreForm } from '@/types/typings';
import { OrderProvider, useTheme } from '../parts';
import Hero from './components/HeroSection';
import ServicesSection from './components/MessagesSection';
import FeaturesSection from './components/FeaturesSection';
import OrderTrackingSection from './components/OrderTrackingSection';
import PricingAndStatsSection from './components/PricingAndStatsSection';
import StyleGallerySection from './components/StyleGallerySection';
import BenefitsSection from './components/BenefitsSection';
import TestimonialsSection from './components/TestimonialsSection';
import TeamSection from './components/TeamSection';
import CtaSection from './components/CtaSection';
import FAQsSection from './components/FAQsSection';
import VisitSection from './components/VisitSection';

/** The dry cleaner: an order first, then prices, how it works and where an order is. */
export default function DrycleaningBookingsSite({ pageData }: { pageData: StoreForm; companyId: string }) {
  const p = pageData as any;
  const theme = useTheme();
  const nodes: Record<string, [string, React.ReactNode, string[]]> = {
    // Section: component, element, and the names published sites may have saved it under.
    hero: ['Hero', <Hero heroSlides={p.heroSlides} ownSlides={p.heroSlides} marketplaceListings={p.marketplaceListings} />, []],
    services: ['MassageFeatures', <ServicesSection marketplaceListings={p.marketplaceListings} />, ['massage-features']],
    features: ['FeaturesSection', <FeaturesSection CoreValues={p.CoreValues} />, []],
    tracking: ['OrderTrackingSection', <OrderTrackingSection />, ['track']],
    'pricing-and-stats': ['PricingAndStatsSection', <PricingAndStatsSection stats={p.stats} pricingTiers={p.pricingTiers} />, ['pricing', 'pricing-stats']],
    'style-gallery': ['StyleGallerySection', <StyleGallerySection galleries={p.galleries} />, ['gallery']],
    benefits: ['BenefitsSection', <BenefitsSection promotions={p.promotions} />, ['about']],
    testimonials: ['TestimonialsSection', <TestimonialsSection testimonials={p.testimonials} />, []],
    team: ['BookingTeamSection', <TeamSection />, []],
    cta: ['CtaSection', <CtaSection />, ['contact']],
    faqs: ['FAQsSection', <FAQsSection faqs={p.faqs} />, ['faq']],
    visit: ['BookingVisitSection', <VisitSection />, []],
  };
  const sectionMap = Object.fromEntries(Object.entries(nodes).flatMap(([id, [, node, also]]) => [id, ...also].flatMap((k) => [[k, node], [`drycleaning-${k}`, node]])));
  const staticFallback = (
    <>
      {Object.entries(nodes).map(([id, [component, node]]) => <div key={id} id={`section-${id}`} data-editor-section={id} data-editor-component={component}>{node}</div>)}
    </>
  );
  return (
    <div className={`bg-white dark:bg-[#070a12] ${theme.className}`} style={theme.style}>
      <OrderProvider listings={p.marketplaceListings}><ThemeSectionContainer sections={p?.sections} sectionMap={sectionMap} staticFallback={staticFallback} /></OrderProvider>
    </div>
  );
}
