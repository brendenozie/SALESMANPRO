'use client';

import React from 'react';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { changeTerms, sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { SALON_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

/** How a visit goes, in order. The salon's own values replace the steps when it has written some. */
export default function FeaturesSection({ CoreValues, sectionContent }: { name?: string | null; description?: string | null; themeSettings?: any; CoreValues?: any[] | null; sectionContent?: any }) {
  const { info } = useBookingSite();
  const steps = !CoreValues?.length;
  const items = CoreValues?.length
    ? CoreValues.slice(0, 4)
    : [
        { title: 'Choose', description: info.team.length > 1 ? 'Pick a treatment and the therapist you like.' : 'Pick the treatment you would like.' },
        { title: 'Reserve', description: info.terms.approvalNeeded ? 'Take a free time. We check it and confirm with you.' : 'Take a free time. It is yours straight away.' },
        { title: 'Relax', description: info.terms.allowPayOnSite ? 'Arrive, settle in, and pay at the end of your visit if you prefer.' : 'Everything is paid for when you book, so just arrive.' },
        { title: 'Return', description: `Book again in a tap. ${changeTerms(info.terms)}` },
      ];
  return (
    <section id="experience" className="scroll-mt-24 bg-white py-20 dark:bg-stone-900 lg:py-28">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
        <SectionHead target="salon.home.features" label="Experience" title={sectionText(sectionContent, 'title', undefined, '', SALON_COPY.features.title)} description={sectionText(sectionContent, 'description', undefined, '', SALON_COPY.features.description)} />
        <ol className="divide-y divide-stone-200 dark:divide-stone-700">
          {items.map((f: any, i: number) => (
            <li key={i} className="grid gap-x-6 gap-y-1 py-6 first:pt-0 sm:grid-cols-[9rem_1fr]">
              <EditableElement targetId={`salon.home.features.items.${i}.title`} label={`Step ${i + 1} Title`} defaultValue={f.title}>
                {(v) => <h3 className="font-serif text-2xl font-medium text-stone-900 dark:text-stone-50">{steps ? `${i + 1}. ` : ''}{v}</h3>}
              </EditableElement>
              <EditableElement targetId={`salon.home.features.items.${i}.description`} label={`Step ${i + 1} Description`} type="textarea" defaultValue={f.description || ''}>
                {(v) => <p className="text-lg leading-relaxed text-stone-700 dark:text-stone-300">{v}</p>}
              </EditableElement>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
