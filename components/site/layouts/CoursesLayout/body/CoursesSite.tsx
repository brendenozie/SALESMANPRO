'use client';

import { EmptySection } from '@/components/site/courses/academy';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';

import React from "react";

import { StoreForm } from "@/types/typings";

// Above-the-fold components - statically imported
import HeroSection from "./components/HeroSection";
import GlassInfoCardsSection from "./components/GlassInfoCardsSection";


import SchoolSection from './components/SchoolSection';
import MainCoursesSection from './components/MainCoursesSection';
import AboutSection from './components/AboutSection';
import TestimonialsSection from './components/TestimonialsSection';
import PopularBlogsSection from './components/PopularBlogsSection';
import CtaSection from './components/CtaSection';
import FAQSection from './components/FAQSection';

// Generic fetcher
const fetcher = (url: string) => fetch(url).then(res => res.json());

//----------------------------------------------
// Main CoursesSite component (client side)
//----------------------------------------------
export default function CoursesSite({ pageData, companyId }: { pageData: StoreForm, companyId: string }) {
  // Fetch client-side data
  
  const testimonialsData = { data: pageData.testimonials || [] };
  const blogsData = { data: pageData.blogs || [] }; 
  const faqsData = { data: pageData.faqs || [] };
  
  
  const academy = (pageData as any)?.isCourseBusiness;
  const none = (list: unknown) => academy && !(Array.isArray(list) && list.length > 0);
  const testimonials = none(pageData?.testimonials) ? <EmptySection>Learner reviews appear here once you add testimonials.</EmptySection> : <TestimonialsSection storeFormData={pageData} />;
  const events = none((pageData as any)?.events) ? <EmptySection>Events appear here once you publish one.</EmptySection> : <PopularBlogsSection storeFormData={pageData} />;
  const faqs = none(pageData?.faqs) ? <EmptySection>Questions and answers appear here once you add FAQs.</EmptySection> : <FAQSection storeFormData={pageData} />;

  const sectionMap: Record<string, React.ReactNode> = {
    'hero': <HeroSection storeFormData={pageData} />,
    'courses-hero': <HeroSection storeFormData={pageData} />,
    'glass-info-cards': <GlassInfoCardsSection storeFormData={pageData} />,
    'courses-glass-info-cards': <GlassInfoCardsSection storeFormData={pageData} />,
    'school': <SchoolSection storeFormData={pageData} />,
    'courses-school': <SchoolSection storeFormData={pageData} />,
    'main-courses': <MainCoursesSection storeFormData={pageData} />,
    'courses-main-courses': <MainCoursesSection storeFormData={pageData} />,
    'about': <AboutSection storeFormData={pageData} />,
    'courses-about': <AboutSection storeFormData={pageData} />,
    'testimonials': testimonials,
    'courses-testimonials': testimonials,
    'popular-blogs': events,
    'courses-popular-blogs': events,
    'cta': <CtaSection storeFormData={pageData} />,
    'courses-cta': <CtaSection storeFormData={pageData} />,
    'faq': faqs,
    'courses-faq': faqs,
    'faqs': faqs,
    'courses-faqs': faqs,
  };

  const staticFallback = (
    <>
      <div id="section-hero" data-editor-section="hero" data-editor-component="HeroSection">
        <HeroSection storeFormData={pageData} />
      </div>
      <div id="section-glass-info-cards" data-editor-section="glass-info-cards" data-editor-component="GlassInfoCardsSection">
        <GlassInfoCardsSection storeFormData={pageData} />
      </div>
      <div id="section-school" data-editor-section="school" data-editor-component="SchoolSection">
        <SchoolSection storeFormData={pageData} />
      </div>
      <div id="section-main-courses" data-editor-section="main-courses" data-editor-component="MainCoursesSection">
        <MainCoursesSection storeFormData={pageData} />
      </div>
      <div id="section-about" data-editor-section="about" data-editor-component="AboutSection">
        <AboutSection storeFormData={pageData} />
      </div>
      <div id="section-testimonials" data-editor-section="testimonials" data-editor-component="TestimonialsSection">
        {testimonials}
      </div>
      <div id="section-popular-blogs" data-editor-section="popular-blogs" data-editor-component="PopularBlogsSection">
        {events}
      </div>
      <div id="section-cta" data-editor-section="cta" data-editor-component="CtaSection">
        <CtaSection storeFormData={pageData} />
      </div>
      <div id="section-faq" data-editor-section="faq" data-editor-component="FAQSection">
        {faqs}
      </div>
    </>
  );

  return (
    <div className="font-sans">
      <ThemeSectionContainer sections={pageData?.sections} sectionMap={sectionMap} staticFallback={staticFallback} />
    </div>
  );
}
