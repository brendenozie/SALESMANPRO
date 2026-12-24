'use client';

import React from 'react';
import * as Icons from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { changeTerms, sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { HUB_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

export default function FeaturesSection({ CoreValues, sectionContent }: { name?: string | null; description?: string | null; themeSettings?: any; CoreValues?: any[] | null; sectionContent?: any }) {
  const { look, info } = useBookingSite();
  // The business's own values. Otherwise, how booking really works here.
  const items = CoreValues?.length
    ? CoreValues.slice(0, 6)
    : [
        { icon: 'CalendarDaysIcon', title: 'Times that are really free', description: 'You see our live diary, so the time you pick is held for you.' },
        info.team.length > 1
          ? { icon: 'UserGroupIcon', title: 'Choose who you see', description: `Book any of our ${info.team.length} people by name, or take whoever is free.` }
          : { icon: 'BellIcon', title: 'Kept up to date', description: 'We confirm your booking and message you if anything changes.' },
        { icon: 'BanknotesIcon', title: 'The price up front', description: info.terms.allowPayOnSite ? 'See the full price before you book. Pay online or at your appointment.' : 'See the full price before you book, then pay securely online.' },
        { icon: 'ArrowPathIcon', title: 'Plans change', description: changeTerms(info.terms) },
      ];
  return (
    <section id="features" className="border-b border-neutral-200 bg-white py-16 dark:border-neutral-800 dark:bg-neutral-900 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHead target="bookings.home.features" label="Features" title={sectionText(sectionContent, 'title', undefined, '', HUB_COPY.features.title)} description={sectionText(sectionContent, 'description', undefined, '', HUB_COPY.features.description)} />
        <div className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((f: any, i: number) => {
            const Icon = (Icons as any)[f.icon] || Icons.CheckCircleIcon;
            return (
              <div key={i} className="border-t-2 border-neutral-200 pt-5 dark:border-neutral-700">
                <Icon className="h-7 w-7" style={{ color: look.primary }} aria-hidden />
                <EditableElement targetId={`bookings.home.features.items.${i}.title`} label={`Feature ${i + 1} Title`} defaultValue={f.title}>
                  {(v) => <h3 className="mt-4 text-lg font-bold text-neutral-950 dark:text-white">{v}</h3>}
                </EditableElement>
                <EditableElement targetId={`bookings.home.features.items.${i}.description`} label={`Feature ${i + 1} Description`} type="textarea" defaultValue={f.description || ''}>
                  {(v) => <p className="mt-1.5 leading-relaxed text-neutral-700 dark:text-neutral-300">{v}</p>}
                </EditableElement>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
