'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import { ClinicService, EditorHint, SectionIntro, ServiceCard, useClinicUrl } from '@/components/site/healthcare/clinic';

interface MedicalServicesSectionProps {
  services: ClinicService[];
  /** Saved with the section in the website builder. */
  title?: string;
  subtitle?: string;
}

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?q=80&w=1200&auto=format&fit=crop';

export default function MedicalServicesSection({ services = [], title, subtitle }: MedicalServicesSectionProps) {
  const url = useClinicUrl();
  const { getOverride } = useEditableContent();
  if (services.length === 0) {
    return <EditorHint>Your services appear here once you add them under Services in your dashboard. Visitors do not see this section until then.</EditorHint>;
  }
  return (
    <section id="services" className="bg-slate-50 py-16 dark:bg-slate-900/40 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionIntro
          target="healthcare.home.medicalServices"
          component="MedicalServicesSection"
          badge="What we offer"
          title={title || 'Our services'}
          description={subtitle || 'See what each visit costs and how long it takes, then book online.'}
        />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {services.slice(0, 9).map((s, idx) => {
            // Pictures used to be saved by position. They now belong to the service, wherever it is in the list.
            const earlier = getOverride(`healthcare.home.medicalServices.service${idx}.imageUrl`, FALLBACK_IMAGE);
            return (
              <ServiceCard
                key={s.id}
                service={s}
                image={
                  <div className="relative h-44 w-full bg-slate-100 dark:bg-slate-800">
                    <EditableElement
                      targetId={`healthcare.home.medicalServices.service_${s.id}.imageUrl`}
                      componentKey="MedicalServicesSection"
                      elementKey={`service_${s.id}_imageUrl`}
                      label={`${s.name} picture`}
                      type="image"
                      defaultValue={earlier}
                      className="h-full w-full"
                    >
                      {(val) => <Image src={val || earlier} alt="" fill className="object-cover" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" />}
                    </EditableElement>
                  </div>
                }
              />
            );
          })}
        </div>
        {services.length > 9 && (
          <Link href={url('/healthcare/services')} className="mt-10 inline-block font-bold text-slate-900 underline underline-offset-4 dark:text-white">
            <EditableElement targetId="healthcare.home.medicalServices.ctaButton" componentKey="MedicalServicesSection" elementKey="ctaButton" label="All Services Link" defaultValue="See all services" inline>
              {(val) => <span>{val || 'See all services'}</span>}
            </EditableElement>
          </Link>
        )}
      </div>
    </section>
  );
}
