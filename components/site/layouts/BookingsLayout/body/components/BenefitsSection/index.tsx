'use client';

import React from 'react';
import Link from 'next/link';
import { CheckIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { HUB_COPY } from '@/lib/website-builder/registry/booking-copy';

/** Who the business is, in its own words, with the perks it has listed. */
export default function AboutAndBenefitsSection({ name, description, bannerUrl, promotions, sectionContent }: { name?: string | null; description?: string | null; bannerUrl?: string | null; themeSettings?: any; promotions?: any[] | null; sectionContent?: any }) {
  const { store, look, page, services, editing } = useBookingSite();
  const about = store.aboutUs || description || store.description || '';
  const perks = ((promotions?.[0]?.perks || []) as any[]).map((p) => ({ title: p.label || p.title, description: p.description || '' })).filter((p) => p.title).slice(0, 3);
  const image = bannerUrl || services.find((s) => s.image)?.image || '';
  if (!about && !perks.length && !editing) return null;
  return (
    <section id="about" className="scroll-mt-24 border-b border-neutral-200 bg-white py-16 dark:border-neutral-800 dark:bg-neutral-900 lg:py-24">
      <div className={`mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:gap-16 lg:px-8 ${image || editing ? 'lg:grid-cols-2' : ''}`}>
        <div>
          <EditableElement targetId="bookings.home.benefits.title" label="About Title" defaultValue={sectionText(sectionContent, 'title', HUB_COPY.benefits.title, name ? `About ${name}` : '', HUB_COPY.benefits.title)}>
            {(v) => <h2 className="text-balance text-3xl font-extrabold tracking-tight text-neutral-950 dark:text-white sm:text-4xl">{v}</h2>}
          </EditableElement>
          <EditableElement targetId="bookings.home.benefits.description" label="About Description" type="textarea" defaultValue={sectionText(sectionContent, 'description', undefined, about, 'Tell visitors who you are and what you do best.')}>
            {(v) => <p className="mt-4 max-w-[60ch] whitespace-pre-line text-lg leading-relaxed text-neutral-700 dark:text-neutral-300">{v}</p>}
          </EditableElement>
          {perks.length > 0 && (
            <ul className="mt-6 space-y-4">
              {perks.map((p, i) => (
                <li key={i} className="flex gap-3">
                  <CheckIcon className="mt-1 h-5 w-5 shrink-0" style={{ color: look.primary }} aria-hidden />
                  <div>
                    <EditableElement targetId={`bookings.home.benefits.items.${i}.title`} label={`Perk ${i + 1} Title`} defaultValue={p.title}>{(v) => <h3 className="font-bold text-neutral-950 dark:text-white">{v}</h3>}</EditableElement>
                    <EditableElement targetId={`bookings.home.benefits.items.${i}.description`} label={`Perk ${i + 1} Description`} type="textarea" defaultValue={p.description}>{(v) => (v ? <p className="text-neutral-700 dark:text-neutral-300">{v}</p> : null)}</EditableElement>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Link href={page('about')} className="mt-7 inline-block rounded-xl border border-neutral-300 px-6 py-3 font-bold text-neutral-900 dark:border-neutral-700 dark:text-white">
            <EditableElement targetId="bookings.home.benefits.buttonText" label="About Button" inline defaultValue={HUB_COPY.benefits.buttonText}>{(v) => <span>{v}</span>}</EditableElement>
          </Link>
        </div>
        {(image || editing) && (
          <EditableElement targetId="bookings.home.benefits.image" label="About Image" type="image" defaultValue={image}>
            {(v) => (v || image ? <img src={v || image} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-2xl border border-neutral-200 object-cover dark:border-neutral-800" /> : <div className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-neutral-100 text-sm text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">Add a photo</div>)}
          </EditableElement>
        )}
      </div>
    </section>
  );
}
