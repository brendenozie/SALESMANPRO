'use client';

import React from 'react';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import type { StoreForm } from '@/types/typings';
import { useTheme } from '../parts';
import Hero from './components/HeroSection';
import ServicesSection from './components/MessagesSection';
import TeamSection from './components/TeamSection';
import StyleGallerySection from './components/StyleGallerySection';
import PricingAndStatsSection from './components/PricingAndStatsSection';
import FeaturesSection from './components/FeaturesSection';
import BenefitsSection from './components/BenefitsSection';
import TestimonialsSection from './components/TestimonialsSection';
import VisitSection from './components/VisitSection';
import FAQsSection from './components/FAQsSection';
import CtaSection from './components/CtaSection';

/** The barbershop: the chair first, then the menu, the barbers and their work. */
export default function BarbershopBookingsSite({ pageData }: { pageData: StoreForm; companyId: string }) {
  const p = pageData as any;
  const theme = useTheme();
  const nodes: Record<string, [string, React.ReactNode, string[]]> = {
    // Section: component, element, and the names published sites may have saved it under.
    hero: ['Hero', <Hero heroSlides={p.heroSlides} ownSlides={p.heroSlides} marketplaceListings={p.marketplaceListings} />, []],
    services: ['MassageFeatures', <ServicesSection marketplaceListings={p.marketplaceListings} />, ['massage-features']],
    team: ['BookingTeamSection', <TeamSection />, []],
    'style-gallery': ['StyleGallerySection', <StyleGallerySection galleries={p.galleries} />, ['gallery']],
    'pricing-and-stats': ['PricingAndStatsSection', <PricingAndStatsSection stats={p.stats} pricingTiers={p.pricingTiers} />, ['pricing', 'pricing-stats']],
    features: ['FeaturesSection', <FeaturesSection CoreValues={p.CoreValues} />, []],
    benefits: ['BenefitsSection', <BenefitsSection promotions={p.promotions} />, ['about']],
    testimonials: ['TestimonialsSection', <TestimonialsSection testimonials={p.testimonials} />, []],
    visit: ['BookingVisitSection', <VisitSection />, []],
    faqs: ['FAQsSection', <FAQsSection faqs={p.faqs} />, ['faq']],
    cta: ['CtaSection', <CtaSection />, ['contact']],
  };
  const sectionMap = Object.fromEntries(Object.entries(nodes).flatMap(([id, [, node, also]]) => [id, ...also].flatMap((k) => [[k, node], [`barbershop-${k}`, node]])));
  const staticFallback = (
    <>
      {Object.entries(nodes).map(([id, [component, node]]) => <div key={id} id={`section-${id}`} data-editor-section={id} data-editor-component={component}>{node}</div>)}
    </>
  );
  return (
    <div className={`bg-white dark:bg-[#050505] ${theme.className}`} style={theme.style}>
      <ThemeSectionContainer sections={p?.sections} sectionMap={sectionMap} staticFallback={staticFallback} />
    </div>
  );
}
