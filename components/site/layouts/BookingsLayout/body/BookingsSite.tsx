'use client';

import React from 'react';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import type { StoreForm } from '@/types/typings';
import { useTheme } from '../parts';
import Hero from './components/HeroSection';
import ServicesSection from './components/MessagesSection';
import FeaturesSection from './components/FeaturesSection';
import TeamSection from './components/TeamSection';
import PricingAndStatsSection from './components/PricingAndStatsSection';
import BenefitsSection from './components/BenefitsSection';
import TestimonialsSection from './components/TestimonialsSection';
import FAQsSection from './components/FAQsSection';
import VisitSection from './components/VisitSection';
import CtaSection from './components/CtaSection';

/** The booking hub: a ticket to fill in, then a way to find the right service and person. */
export default function BookingsSite({ pageData }: { pageData: StoreForm; companyId: string }) {
  const p = pageData as any;
  const theme = useTheme();
  const nodes: Record<string, [string, React.ReactNode, string[]]> = {
    // Section: component, element, and the names published sites may have saved it under.
    hero: ['HeroSection', <Hero heroSlides={p.heroSlides} ownSlides={p.heroSlides} marketplaceListings={p.marketplaceListings} />, []],
    'massage-features': ['MessagesSection', <ServicesSection marketplaceListings={p.marketplaceListings} />, ['services']],
    team: ['BookingTeamSection', <TeamSection />, []],
    features: ['FeaturesSection', <FeaturesSection CoreValues={p.CoreValues} />, []],
    'pricing-and-stats': ['PricingAndStatsSection', <PricingAndStatsSection stats={p.stats} pricingTiers={p.pricingTiers} />, ['pricing']],
    benefits: ['BenefitsSection', <BenefitsSection promotions={p.promotions} />, ['about']],
    testimonials: ['TestimonialsSection', <TestimonialsSection testimonials={p.testimonials} />, []],
    faqs: ['FAQsSection', <FAQsSection faqs={p.faqs} />, ['faq']],
    visit: ['BookingVisitSection', <VisitSection />, []],
    cta: ['CtaSection', <CtaSection />, ['contact']],
  };
  const sectionMap = Object.fromEntries(Object.entries(nodes).flatMap(([id, [, node, also]]) => [id, ...also].flatMap((k) => [[k, node], [`bookings-${k}`, node]])));
  const staticFallback = (
    <>
      {Object.entries(nodes).map(([id, [component, node]]) => <div key={id} id={`section-${id}`} data-editor-section={id} data-editor-component={component}>{node}</div>)}
    </>
  );
  return (
    <div className={`bg-neutral-50 dark:bg-neutral-950 ${theme.className}`} style={theme.style}>
      <ThemeSectionContainer sections={p?.sections} sectionMap={sectionMap} staticFallback={staticFallback} />
    </div>
  );
}
