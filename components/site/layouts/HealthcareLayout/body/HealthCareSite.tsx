'use client';

// File: components/site/layouts/HealthcareLayout/HealthcareSite.tsx
import React from 'react';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import { useStoreContext } from '@/contexts/StoreContext';
import { StoreForm } from '@/types/typings';
import HealthcareHero from './components/HeroSection';
import AboutSection from './components/AboutSection';
import MedicalServicesSection from './components/MedicalServicesSection';
import HealthTipsSection from './components/HealthTipsSections';
import DoctorsSection from './components/DoctorsSection';
import PatientSection from './components/PatientSections';
import FAQsSection from './components/FAQsSections';
import ContactSection from './components/ContactSection';
import CTASection from './components/CTASection';

/** Everything here is the clinic's own. Nothing is made up for a clinic that has not added it yet. */
export default function HealthCareSite({ pageData }: { pageData: StoreForm; companyId: string }) {
  const { storeFormData } = useStoreContext();
  const site = (pageData || storeFormData || {}) as any;
  const services = site.services || [];
  const doctors = (site.Doctor || []).filter((d: any) => d?.name);
  const testimonials = (site.testimonials || []).filter((t: any) => t?.quote);
  const faqs = (site.faqs || []).filter((f: any) => f?.question && f?.answer);

  const hero = <HealthcareHero heroSlides={site.heroSlides} slug={site.slug} themeSettings={site.themeSettings} hasDoctors={doctors.length > 0} />;
  const servicesSection = <MedicalServicesSection services={services} />;
  const reviews = testimonials.length > 0 ? <PatientSection testimonials={testimonials} /> : null;

  const sectionMap: Record<string, React.ReactNode> = {
    'healthcare-hero': hero,
    hero,
    about: <AboutSection />,
    'medical-services': servicesSection,
    services: servicesSection,
    'health-tips': <HealthTipsSection />,
    doctors: <DoctorsSection doctors={doctors} />,
    patient: reviews,
    testimonials: reviews,
    faqs: faqs.length > 0 ? <FAQsSection faqs={faqs} /> : null,
    contact: <ContactSection />,
    cta: <CTASection />,
  };

  const order: Array<[string, string]> = [
    ['healthcare-hero', 'HealthcareHero'],
    ['medical-services', 'MedicalServicesSection'],
    ['doctors', 'DoctorsSection'],
    ['about', 'AboutSection'],
    ['patient', 'PatientSection'],
    ['health-tips', 'HealthTipsSection'],
    ['faqs', 'FAQsSection'],
    ['contact', 'ContactSection'],
    ['cta', 'CtaSection'],
  ];
  const staticFallback = (
    <>
      {order.map(([key, component]) =>
        sectionMap[key] ? (
          <div key={key} id={`section-${key}`} data-editor-section={key} data-editor-component={component}>
            {sectionMap[key]}
          </div>
        ) : null,
      )}
    </>
  );

  return (
    <div className="font-sans">
      <ThemeSectionContainer sections={site.sections} sectionMap={sectionMap} staticFallback={staticFallback} />
    </div>
  );
}
