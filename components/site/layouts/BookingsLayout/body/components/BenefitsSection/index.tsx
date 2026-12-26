'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, ArrowsRightLeftIcon, CheckCircleIcon, CreditCardIcon, StarIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { changeTerms, sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { HUB_COPY, withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';
import { CARD, Heading, LINE, MUTED, PAGE, Picture, WRAP } from '../../../parts';

/** About the business, and three facts about booking that follow from its own rules. */
export default function AboutSection({ promotions, sectionContent: raw }: { promotions?: any[] | null; sectionContent?: any }) {
  const { store, info, services, page } = useBookingSite();
  const content = withoutOldSamples(raw);
  const at = 'bookings.home.benefits';
  const about = sectionText(content, 'description', undefined, store.aboutUs || store.description, 'Tell visitors who you are and what you do best.');
  const image = services.map((s) => s.image).find((s) => s && s !== store.bannerUrl) || store.bannerUrl || '';
  const perks = ((promotions?.[0]?.perks || []) as any[]).map((p) => ({ icon: StarIcon, title: p.label || p.title, description: p.description || '' })).filter((p) => p.title).slice(0, 3);
  const facts = perks.length ? perks : [
    { icon: CheckCircleIcon, title: 'The price you see is the price', description: 'What a service costs is shown before you give any details.' },
    { icon: CreditCardIcon, title: info.terms.allowPayOnSite ? 'Pay now or on the day' : 'Pay online, safely', description: info.terms.allowPayOnSite ? 'Pay online when you book, or at your appointment.' : 'You pay when you book, on a secure page.' },
    { icon: ArrowsRightLeftIcon, title: 'Plans can change', description: changeTerms(info.terms) },
  ];
  return (
    <section id="about" className={`scroll-mt-24 py-14 sm:py-20 lg:py-28 ${PAGE}`}>
      <div className={WRAP}>
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-7"><Heading name="benefits" label={store.name ? `About ${store.name}` : 'About us'} words={2} sectionContent={{ ...content, description: about }} />
            <Link href={page('about')} className="mt-8 inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-6 py-3.5 font-bold text-white transition hover:opacity-85 dark:bg-white dark:text-neutral-950"><EditableElement targetId={`${at}.buttonText`} label="About Button" inline defaultValue={HUB_COPY.benefits.buttonText}>{(v) => <span>{v}</span>}</EditableElement><ArrowRightIcon className="h-4 w-4" aria-hidden /></Link></div>
          <EditableElement targetId={`${at}.image`} label="About Photo" type="image" defaultValue={image} className="lg:col-span-5">{(v) => <div className={`overflow-hidden lg:col-span-5 ${CARD}`}><Picture src={v || image} name={store.name || 'A'} className="aspect-[4/3] w-full text-8xl" /></div>}</EditableElement>
        </div>
        <div className={`mt-20 grid gap-10 border-t pt-14 md:grid-cols-3 ${LINE}`}>
          {facts.map((f, i) => (
            <div key={i}><span className={`flex h-12 w-12 items-center justify-center rounded-xl border bg-white text-[color:var(--accent)] dark:bg-neutral-900 ${LINE}`}><f.icon className="h-6 w-6" aria-hidden /></span>
              <EditableElement targetId={`${at}.items.${i}.title`} label={`Fact ${i + 1} Title`} defaultValue={f.title}>{(v) => <h3 className="mt-5 text-xl font-bold tracking-tight">{v}</h3>}</EditableElement>
              <EditableElement targetId={`${at}.items.${i}.description`} label={`Fact ${i + 1} Text`} type="textarea" defaultValue={f.description}>{(v) => (v ? <p className={`mt-2 leading-relaxed ${MUTED}`}>{v}</p> : null)}</EditableElement></div>
          ))}
        </div>
      </div>
    </section>
  );
}
