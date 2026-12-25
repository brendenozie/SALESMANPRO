'use client';

import { EmptySection } from '@/components/site/courses/academy';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import React from "react";
import { StoreForm } from "@/types/typings";

// Above-the-fold components - statically imported
import HeroSection from "./components/HeroSection";

// Below-the-fold components - statically imported
import ProfessionalInfoGrid from './components/ProfessionalInfoGrid';
import SchoolSection from './components/SchoolSection';
import MainCoursesSection from './components/MainCoursesSection';
import AboutSection from './components/AboutSection';
import TestimonialsSection from './components/TestimonialsSection';
import PopularBlogsSection from './components/PopularBlogsSection';
import CtaSection from './components/CtaSection';
import FAQSection from './components/FAQSection';

//----------------------------------------------
// Main CoursesSite2 component (client side)
//----------------------------------------------
export default function CoursesSite2({ pageData, companyId }: { pageData: StoreForm, companyId: string }) {
  const academy = (pageData as any)?.isCourseBusiness;
  const none = (list: unknown) => academy && !(Array.isArray(list) && list.length > 0);
  const testimonials = none(pageData?.testimonials) ? <EmptySection>Learner reviews appear here once you add testimonials.</EmptySection> : <TestimonialsSection storeFormData={pageData} />;
  const events = none((pageData as any)?.events) ? <EmptySection>Events appear here once you publish one.</EmptySection> : <PopularBlogsSection storeFormData={pageData} />;
  const faqs = none(pageData?.faqs) ? <EmptySection>Questions and answers appear here once you add FAQs.</EmptySection> : <FAQSection storeFormData={pageData} />;

  const sectionMap: Record<string, React.ReactNode> = {
    'hero': <HeroSection storeFormData={pageData} />,
    'courses2-hero': <HeroSection storeFormData={pageData} />,
    'courses-hero': <HeroSection storeFormData={pageData} />,
    'glass-info-cards': <ProfessionalInfoGrid storeFormData={pageData} />,
    'courses2-glass-info-cards': <ProfessionalInfoGrid storeFormData={pageData} />,
    'professional-info-grid': <ProfessionalInfoGrid storeFormData={pageData} />,
    'courses2-professional-info-grid': <ProfessionalInfoGrid storeFormData={pageData} />,
    'school': <SchoolSection storeFormData={pageData} />,
    'courses2-school': <SchoolSection storeFormData={pageData} />,
    'main-courses': <MainCoursesSection storeFormData={pageData} />,
    'courses2-main-courses': <MainCoursesSection storeFormData={pageData} />,
    'about': <AboutSection storeFormData={pageData} />,
    'courses2-about': <AboutSection storeFormData={pageData} />,
    'testimonials': testimonials,
    'courses2-testimonials': testimonials,
    'popular-blogs': events,
    'courses2-popular-blogs': events,
    'cta': <CtaSection storeFormData={pageData} />,
    'courses2-cta': <CtaSection storeFormData={pageData} />,
    'faq': faqs,
    'courses2-faq': faqs,
    'faqs': faqs,
    'courses2-faqs': faqs,
  };

  const staticFallback = (
    <>
      <div id="section-hero" data-editor-section="hero" data-editor-component="HeroSection">
        <HeroSection storeFormData={pageData} />
      </div>
      <div id="section-professional-info-grid" data-editor-section="glass-info-cards" data-editor-component="ProfessionalInfoGrid">
        <ProfessionalInfoGrid storeFormData={pageData} />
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
