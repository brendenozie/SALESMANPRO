'use client';

import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';

import React from 'react';
import useSWR from 'swr';
import { StoreForm } from '@/types/typings';

// Above-the-fold components - statically imported
import HeroSection from './components/HeroSection';


import GreyServicesSection from './components/ServicesSection';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";
// Below-the-fold components - statically imported
import CoreHighlightsSection from './components/CoreHighlightsSection';
import AboutUsSpotlight from './components/AboutUsSpotlight';
import TeamSection from './components/TeamSection';
import ProgramsCausesSection from './components/ProgramsCausesSection';
import ImpactStatsSection from './components/ImpactStatsSection';
import EventsUpdatesSection from './components/EventsUpdatesSection';
import NewsSection from './components/NewsSection';
import TestimonialsNewsSection from './components/TestimonialsNewsSection';
import CtaBoldSection from './components/CtaBoldSection';
import FAQSection from './components/FAQSection';
import CallToActionSection from './components/CallToActionSection';
import FeaturesSection from './components/FeaturesSection';
import AwardsSection from './components/AwardsSection';
// Generic fetcher

const fetcher = (url: string) => fetch(url).then(res => res.json());

// Updated component signature
export default function CompanyPortfolioSite({ pageData, companyId }: { pageData: StoreForm, companyId: string }) {
  
  // Fetch client-side data
  // const { data: testimonialsData } = useSWR(`${apiBaseUrl}/site/testimonials?id=${companyId}`, fetcher);
  // const { data: blogsData } = useSWR(`${apiBaseUrl}/site/blogs?id=${companyId}`, fetcher);
  // const { data: faqsData } = useSWR(`${apiBaseUrl}/site/faqs?id=${companyId}`, fetcher);
  // const { data: eventsData } = useSWR(`${apiBaseUrl}/site/events?id=${companyId}`, fetcher);

  
  const heroNode = <HeroSection heroSlides={pageData.heroSlides} themeSettings={pageData.themeSettings} name={pageData.name} pagedata={pageData} />;
  const featuresNode = <FeaturesSection features={pageData.features || []} themeSettings={pageData.themeSettings} />;
  const coreHighlightsNode = <CoreHighlightsSection pagedata={pageData} />;
  const servicesNode = <GreyServicesSection services={pageData.marketplaceListings} storeSlug='' />;
  const aboutSpotlightNode = <AboutUsSpotlight pagedata={pageData} />;
  const teamNode = <TeamSection storeFormData={pageData} />
  const programsNode = <ProgramsCausesSection pagedata={pageData} />;
  const impactStatsNode = <ImpactStatsSection pagedata={pageData} />;
  const newsNode = <NewsSection pagedata={pageData} />;
  const testimonialsNode = <TestimonialsNewsSection pagedata={pageData} />;
  const ctaBoldNode = <CtaBoldSection pagedata={pageData} />;
  const faqNode = <FAQSection pagedata={pageData} />;
  const callToActionNode = <CallToActionSection companyId={companyId} schedulingLink={''} pagedata={pageData} />;
  const eventsNode = <EventsUpdatesSection />;
  const awardsNode = <AwardsSection awards={(pageData as any).awards} />;

  const sectionMap: Record<string, React.ReactNode> = {
    'hero': heroNode,
    'portfolio-hero': heroNode,
    'company-portfolio-hero': heroNode,
    'features' : featuresNode,
    'core-highlights': coreHighlightsNode,
    'company-portfolio-core-highlights': coreHighlightsNode,
    'grey-services': servicesNode,
    'portfolio-services': servicesNode,
    'company-portfolio-services': servicesNode,
    'services': servicesNode,
    'about-us-spotlight': aboutSpotlightNode,
    'about-spotlight': aboutSpotlightNode,
    'team-section': teamNode,
    'company-portfolio-team-section': teamNode,
    'company-portfolio-about-spotlight': aboutSpotlightNode,
    'programs-causes': programsNode,
    'company-portfolio-programs-causes': programsNode,
    'programs': programsNode,
    'impact-stats': impactStatsNode,
    'company-portfolio-impact-stats': impactStatsNode,
    'news': newsNode,
    'news-section': newsNode,
    'company-portfolio-news': newsNode,
    'testimonials-news': testimonialsNode,
    'portfolio-testimonials': testimonialsNode,
    'company-portfolio-testimonials': testimonialsNode,
    'testimonials': testimonialsNode,
    'cta-bold': ctaBoldNode,
    'company-portfolio-cta-bold': ctaBoldNode,
    'faq': faqNode,
    'faqs': faqNode,
    'portfolio-faqs': faqNode,
    'company-portfolio-faqs': faqNode,
    'call-to-action': callToActionNode,
    'portfolio-cta': callToActionNode,
    'company-portfolio-cta': callToActionNode,
    'events-updates': eventsNode,
    'company-portfolio-events-updates': eventsNode,
    'awards': awardsNode,
    'company-portfolio-awards': awardsNode,
  };

  const staticFallback = (
    <>
      <div id="section-hero" data-editor-section="hero" data-editor-component="HeroSection">
        {heroNode}
      </div>
      <div id="section-features" data-editor-section="features" data-editor-component="FeaturesSection">
        {featuresNode}
      </div>
      <div id="section-core-highlights" data-editor-section="core-highlights" data-editor-component="CoreHighlightsSection">
        {coreHighlightsNode}
      </div>
      <div id="section-grey-services" data-editor-section="grey-services" data-editor-component="GreyServicesSection">
        {servicesNode}
      </div>
      <div id="section-about-us-spotlight" data-editor-section="about-us-spotlight" data-editor-component="AboutUsSpotlight">
        {aboutSpotlightNode}
      </div>
      <div id="section-team-section" data-editor-section="team-section" data-editor-component="TeamSection">
        {teamNode}
      </div>
      <div id="section-programs-causes" data-editor-section="programs-causes" data-editor-component="ProgramsCausesSection">
        {programsNode}
      </div>
      <div id="section-impact-stats" data-editor-section="impact-stats" data-editor-component="ImpactStatsSection">
        {impactStatsNode}
      </div>
      <div id="section-news" data-editor-section="news" data-editor-component="NewsSection">
        {newsNode}
      </div>
      <div id="section-testimonials-news" data-editor-section="testimonials-news" data-editor-component="TestimonialsNewsSection">
        {testimonialsNode}
      </div>
      <div id="section-cta-bold" data-editor-section="cta-bold" data-editor-component="CtaBoldSection">
        {ctaBoldNode}
      </div>
      <div id="section-faq" data-editor-section="faq" data-editor-component="FAQSection">
        {faqNode}
      </div>
      <div id="section-call-to-action" data-editor-section="call-to-action" data-editor-component="CallToActionSection">
        {callToActionNode}
      </div>
    </>
  );

  // Ensure existing CompanyPortfolioPremium sites whose saved sections predate team-section
  // still render TeamSection unless explicitly added/hidden in Website Builder.
  const effectiveSections = React.useMemo(() => {
    const sections = pageData?.sections;
    if (!Array.isArray(sections) || sections.length === 0) return sections;

    const hasTeamSection = sections.some((sec: any) => {
      const id = String(sec?.id || '').toLowerCase();
      const comp = String(sec?.component || '').toLowerCase();
      return (
        id === 'team-section' ||
        id === 'company-portfolio-team-section' ||
        comp === 'teamsection'
      );
    });

    if (hasTeamSection) return sections;

    const next = [...sections];
    const aboutIdx = next.findIndex((sec: any) => {
      const id = String(sec?.id || '').toLowerCase();
      const comp = String(sec?.component || '').toLowerCase();
      return (
        id.includes('about-spotlight') ||
        id.includes('about-us-spotlight') ||
        comp === 'aboutusspotlight'
      );
    });

    const teamEntry = {
      id: 'team-section',
      component: 'TeamSection',
      visible: true,
    };

    if (aboutIdx !== -1) {
      next.splice(aboutIdx + 1, 0, teamEntry);
    } else {
      next.push(teamEntry);
    }
    return next;
  }, [pageData?.sections]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-amber-500 selection:text-black">
      <ThemeSectionContainer sections={effectiveSections} sectionMap={sectionMap} staticFallback={staticFallback} />
    </div>
  );
}
