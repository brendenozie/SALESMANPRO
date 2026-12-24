'use client';

import React from 'react';
import Link from 'next/link';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { SALON_COPY } from '@/lib/website-builder/registry/booking-copy';

/** The salon's story beside a photograph, with the perks it has listed. */
export default function AboutSection({ name, description, bannerUrl, promotions, sectionContent }: { name?: string | null; description?: string | null; bannerUrl?: string | null; themeSettings?: any; promotions?: any[] | null; sectionContent?: any }) {
  const { store, page, services, editing } = useBookingSite();
  const about = store.aboutUs || description || store.description || '';
  const perks = ((promotions?.[0]?.perks || []) as any[]).map((p) => ({ title: p.label || p.title, description: p.description || '' })).filter((p) => p.title).slice(0, 3);
  const photos = services.map((s) => s.image).filter(Boolean) as string[];
  const image = photos.find((p) => p !== bannerUrl) || bannerUrl || '';
  if (!about && !perks.length && !editing) return null;
  return (
    <section id="about" className="scroll-mt-24 bg-stone-100 py-20 dark:bg-stone-900 lg:py-28">
      <div className={`mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:gap-20 ${image || editing ? 'lg:grid-cols-[5fr_6fr]' : ''}`}>
        {(image || editing) && (
          <EditableElement targetId="salon.home.benefits.bannerUrl" label="Story Photo" type="image" defaultValue={image}>
            {(v) => (v || image ? <img src={v || image} alt="" loading="lazy" className="aspect-[4/5] w-full rounded-t-full rounded-b-[2rem] object-cover" /> : <div className="flex aspect-[4/5] items-center justify-center rounded-b-[2rem] rounded-t-full bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300">Add a photo</div>)}
          </EditableElement>
        )}
        <div>
          <EditableElement targetId="salon.home.benefits.title" label="Story Title" defaultValue={sectionText(sectionContent, 'title', SALON_COPY.benefits.title, name ? `About ${name}` : '', SALON_COPY.benefits.title)}>
            {(v) => <h2 className="text-balance font-serif text-4xl font-medium leading-tight tracking-tight text-stone-900 dark:text-stone-50 sm:text-5xl">{v}</h2>}
          </EditableElement>
          <EditableElement targetId="salon.home.benefits.description" label="Story" type="textarea" defaultValue={sectionText(sectionContent, 'description', undefined, about, 'Tell guests your story.')}>
            {(v) => <p className="mt-6 max-w-[58ch] whitespace-pre-line text-lg leading-relaxed text-stone-700 dark:text-stone-300">{v}</p>}
          </EditableElement>
          {perks.length > 0 && (
            <dl className="mt-8 space-y-5">
              {perks.map((p, i) => (
                <div key={i}>
                  <EditableElement targetId={`salon.home.benefits.items.${i}.title`} label={`Perk ${i + 1} Title`} defaultValue={p.title}>{(v) => <dt className="font-serif text-xl font-medium text-stone-900 dark:text-stone-50">{v}</dt>}</EditableElement>
                  <EditableElement targetId={`salon.home.benefits.items.${i}.description`} label={`Perk ${i + 1} Description`} type="textarea" defaultValue={p.description}>{(v) => (v ? <dd className="text-stone-700 dark:text-stone-300">{v}</dd> : null)}</EditableElement>
                </div>
              ))}
            </dl>
          )}
          <Link href={page('about')} className="mt-8 inline-block text-lg font-semibold text-stone-900 underline dark:text-stone-50">
            <EditableElement targetId="salon.home.benefits.detailCta" label="Story Link" inline defaultValue={SALON_COPY.benefits.buttonText}>{(v) => <span>{v}</span>}</EditableElement>
          </Link>
        </div>
      </div>
    </section>
  );
}
