'use client';

import React from 'react';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import { KitAbout, KitCta, KitFaqs, KitFeatures, KitGallery, KitReviews, KitTeam, KitVisit } from '@/components/site/services/themeKit';
import { changeTerms, type useBookingSite } from '@/components/site/services/useBookingSite';
import type { StoreForm } from '@/types/typings';
import { BARBER } from '../skin';
import Hero from './components/HeroSection';
import ServicesSection from './components/MessagesSection';
import PricingAndStatsSection from './components/PricingAndStatsSection';

/** What happens, in order. Every line follows from the business's saved booking rules. */
const steps = (info: ReturnType<typeof useBookingSite>['info']) => [
  { title: 'Pick your cut', description: 'Every service shows its price and how long it takes.' },
  { title: 'Pick your barber', description: 'Choose who you want, or take whoever is free first.' },
  { title: 'Pick your time', description: info.terms.approvalNeeded ? 'You see the times that are really free. We check each booking and tell you once it is accepted.' : 'You see the times that are really free, and your booking is confirmed straight away.' },
  { title: 'Plans change', description: changeTerms(info.terms) },
];

/** Booking & Appointments, theme 3: the barbershop. */
export default function BarbershopBookingsSite({ pageData }: { pageData: StoreForm; companyId: string }) {
  const p = pageData as any;
  const nodes: Record<string, [string, React.ReactNode, string[]]> = {
    // Section: component, element, and the names published sites may have saved it under.
    hero: ['Hero', <Hero heroSlides={p.heroSlides} ownSlides={p.heroSlides} marketplaceListings={p.marketplaceListings} />, []],
    services: ['MassageFeatures', <ServicesSection marketplaceListings={p.marketplaceListings} />, ['massage-features']],
    features: ['FeaturesSection', <KitFeatures skin={BARBER} CoreValues={p.CoreValues} steps={steps} />, []],
    team: ['BookingTeamSection', <KitTeam skin={BARBER} />, []],
    'style-gallery': ['StyleGallerySection', <KitGallery skin={BARBER} galleries={p.galleries} />, ['gallery']],
    'pricing-and-stats': ['PricingAndStatsSection', <PricingAndStatsSection stats={p.stats} pricingTiers={p.pricingTiers} />, ['pricing', 'pricing-stats']],
    benefits: ['BenefitsSection', <KitAbout skin={BARBER} promotions={p.promotions} />, ['about']],
    testimonials: ['TestimonialsSection', <KitReviews skin={BARBER} testimonials={p.testimonials} />, []],
    faqs: ['FAQsSection', <KitFaqs skin={BARBER} faqs={p.faqs} />, ['faq']],
    visit: ['BookingVisitSection', <KitVisit skin={BARBER} />, ['contact']],
    cta: ['CtaSection', <KitCta skin={BARBER} />, []],
  };
  const sectionMap = Object.fromEntries(Object.entries(nodes).flatMap(([id, [, node, also]]) => [id, ...also].flatMap((k) => [[k, node], [`barbershop-${k}`, node]])));
  const order = ['hero', 'services', 'features', 'team', 'style-gallery', 'pricing-and-stats', 'benefits', 'testimonials', 'faqs', 'visit', 'cta'];
  const staticFallback = (
    <>
      {order.map((id) => <div key={id} id={`section-${id}`} data-editor-section={id} data-editor-component={nodes[id][0]}>{nodes[id][1]}</div>)}
    </>
  );
  return <ThemeSectionContainer sections={p?.sections} sectionMap={sectionMap} staticFallback={staticFallback} />;
}
