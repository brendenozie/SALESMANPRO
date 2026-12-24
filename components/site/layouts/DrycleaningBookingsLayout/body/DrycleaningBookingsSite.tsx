'use client';

import React from 'react';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import { KitAbout, KitCta, KitFaqs, KitFeatures, KitGallery, KitReviews, KitTeam, KitVisit } from '@/components/site/services/themeKit';
import { changeTerms, type useBookingSite } from '@/components/site/services/useBookingSite';
import type { StoreForm } from '@/types/typings';
import { DRY } from '../skin';
import Hero from './components/HeroSection';
import ServicesSection from './components/MessagesSection';
import PricingAndStatsSection from './components/PricingAndStatsSection';

/** What happens, in order. Every line follows from the business's saved booking rules. */
const steps = (info: ReturnType<typeof useBookingSite>['info']) => [
  { title: 'Choose a service', description: 'See the price and how long it takes before you book.' },
  { title: 'Choose a time', description: 'Come to us, or give your address at checkout and ask us to come to you.' },
  { title: 'Follow your order', description: 'You get a reference and a link that shows where things stand.' },
  { title: 'Change of plan', description: changeTerms(info.terms) },
];

/** Booking & Appointments, theme 4: dry cleaning and laundry. */
export default function DrycleaningBookingsSite({ pageData }: { pageData: StoreForm; companyId: string }) {
  const p = pageData as any;
  const nodes: Record<string, [string, React.ReactNode, string[]]> = {
    // Section: component, element, and the names published sites may have saved it under.
    hero: ['Hero', <Hero heroSlides={p.heroSlides} ownSlides={p.heroSlides} marketplaceListings={p.marketplaceListings} />, []],
    services: ['MassageFeatures', <ServicesSection marketplaceListings={p.marketplaceListings} />, ['massage-features']],
    features: ['FeaturesSection', <KitFeatures skin={DRY} CoreValues={p.CoreValues} steps={steps} />, []],
    team: ['BookingTeamSection', <KitTeam skin={DRY} />, []],
    'style-gallery': ['StyleGallerySection', <KitGallery skin={DRY} galleries={p.galleries} />, ['gallery']],
    'pricing-and-stats': ['PricingAndStatsSection', <PricingAndStatsSection stats={p.stats} pricingTiers={p.pricingTiers} />, ['pricing', 'pricing-stats']],
    benefits: ['BenefitsSection', <KitAbout skin={DRY} promotions={p.promotions} />, ['about']],
    testimonials: ['TestimonialsSection', <KitReviews skin={DRY} testimonials={p.testimonials} />, []],
    faqs: ['FAQsSection', <KitFaqs skin={DRY} faqs={p.faqs} />, ['faq']],
    visit: ['BookingVisitSection', <KitVisit skin={DRY} />, ['contact']],
    cta: ['CtaSection', <KitCta skin={DRY} />, []],
  };
  const sectionMap = Object.fromEntries(Object.entries(nodes).flatMap(([id, [, node, also]]) => [id, ...also].flatMap((k) => [[k, node], [`drycleaning-${k}`, node]])));
  const order = ['hero', 'features', 'services', 'pricing-and-stats', 'style-gallery', 'benefits', 'testimonials', 'team', 'faqs', 'visit', 'cta'];
  const staticFallback = (
    <>
      {order.map((id) => <div key={id} id={`section-${id}`} data-editor-section={id} data-editor-component={nodes[id][0]}>{nodes[id][1]}</div>)}
    </>
  );
  return <ThemeSectionContainer sections={p?.sections} sectionMap={sectionMap} staticFallback={staticFallback} />;
}
