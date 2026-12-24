'use client';

import React from 'react';
import Link from 'next/link';
import { EditableElement } from '@/contexts/EditableContentContext';
import { ClinicDoctor, DoctorCard, EditorHint, SectionIntro, useClinicUrl } from '@/components/site/healthcare/clinic';

interface DoctorsSectionProps {
  doctors: ClinicDoctor[];
  /** Saved with the section in the website builder. */
  title?: string;
  subtitle?: string;
}

export default function DoctorsSection({ doctors, title, subtitle }: DoctorsSectionProps) {
  const url = useClinicUrl();
  if (doctors.length === 0) {
    return <EditorHint>Your doctors appear here once you add them under Doctors in your dashboard. Visitors do not see this section until then.</EditorHint>;
  }
  return (
    <section id="doctors" className="bg-white py-16 dark:bg-slate-950 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionIntro
          target="healthcare.home.doctors"
          component="DoctorsSection"
          badge="Our team"
          title={title || 'Meet our doctors'}
          description={subtitle || 'Choose who you would like to see, and book a time that suits you.'}
        />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {doctors.slice(0, 8).map((d) => <DoctorCard key={d.id} doctor={d} />)}
        </div>
        {doctors.length > 8 && (
          <Link href={url('/healthcare/doctors')} className="mt-10 inline-block font-bold text-slate-900 underline underline-offset-4 dark:text-white">
            <EditableElement targetId="healthcare.home.doctors.viewAllText" componentKey="DoctorsSection" elementKey="viewAllText" label="View All Doctors Text" defaultValue="See all doctors" inline>
              {(val) => <span>{val || 'See all doctors'}</span>}
            </EditableElement>
          </Link>
        )}
      </div>
    </section>
  );
}
