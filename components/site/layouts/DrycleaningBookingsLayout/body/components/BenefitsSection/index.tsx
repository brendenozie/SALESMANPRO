'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, CalendarDaysIcon, ClockIcon, CreditCardIcon, SparklesIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import Reveal from '@/components/site/services/Reveal';
import { Stars } from '@/components/site/services/siteParts';
import { changeTerms, sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { useWork } from '@/components/site/services/usePackages';
import { DRY_COPY, withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';
import { CARD, Heading, MUTED, SOLID, TINT, WRAP } from '../../../parts';

/** About the business, with three plain facts about ordering that follow from its own rules. */
export default function AboutSection({ promotions, sectionContent: raw }: { promotions?: any[] | null; sectionContent?: any }) {
  const { store, info, services, page } = useBookingSite();
  const work = useWork();
  const content = withoutOldSamples(raw);
  const at = 'drycleaning.home.benefits';
  const about = sectionText(content, 'description', undefined, store.aboutUs || store.description, 'Tell visitors who you are, how you clean and what you take special care of.');
  const image = store.bannerUrl || work[0]?.src || services.find((s) => s.image)?.image || '';
  const perks = ((promotions?.[0]?.perks || []) as any[]).map((p) => ({ icon: SparklesIcon, title: p.label || p.title, description: p.description || '' })).filter((p) => p.title).slice(0, 3);
  const days = services.map((s) => s.duration).filter((d) => /day/i.test(d)).map((d) => parseFloat(d)).filter(Boolean);
  const [min, max] = [Math.min(...days), Math.max(...days)];
  const facts = perks.length ? perks : [
    { icon: ClockIcon, title: days.length ? (min === max ? `Ready in ${min} day${min === 1 ? '' : 's'}` : `Ready in ${min} to ${max} days`) : 'Know when it is ready', description: 'The time depends on the garment. It is shown beside every price.' },
    { icon: CreditCardIcon, title: info.terms.allowPayOnSite ? 'Pay your way' : 'Pay when you order', description: info.terms.allowPayOnSite ? 'Pay online when you order, or when we hand over your clothes.' : 'You pay online when you place the order.' },
    { icon: CalendarDaysIcon, title: 'Plans can change', description: changeTerms(info.terms).replace('appointment', 'time slot').replace('a booking', 'an order') },
  ];
  return (
    <section id="about" className={`scroll-mt-24 py-14 sm:py-20 lg:py-28 ${TINT}`}>
      <div className={WRAP}>
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
          <Reveal className="group relative lg:col-span-7">
            <EditableElement targetId={`${at}.image`} label="About Photo" type="image" defaultValue={image}>{(v) => (v || image ? <img src={v || image} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-[2.25rem] object-cover shadow-xl" /> : <div className="flex aspect-[4/3] items-center justify-center rounded-[2.25rem] bg-slate-200 dark:bg-slate-900"><SparklesIcon className="h-20 w-20 text-[color:var(--accent)] opacity-50" aria-hidden /></div>)}</EditableElement>
            {info.reviews.average && <div className={`absolute -bottom-7 right-4 p-5 shadow-xl sm:right-8 ${CARD}`}><Stars value={info.reviews.average} className="h-5 w-5" /><p className="mt-1 text-xl font-extrabold">{info.reviews.average} out of 5</p><p className={`text-sm ${MUTED}`}>from {info.reviews.count} customer review{info.reviews.count === 1 ? '' : 's'}</p></div>}
          </Reveal>
          <div className="pt-6 lg:col-span-5 lg:pt-0">
            <Heading name="benefits" label={store.name ? `About ${store.name}` : 'About us'} words={3} sectionContent={{ ...content, description: about }} />
            <Link href={page('about')} className={`mt-8 ${SOLID}`}><EditableElement targetId={`${at}.cta`} label="About Button" inline defaultValue={DRY_COPY.benefits.buttonText}>{(v) => <span>{v}</span>}</EditableElement><ArrowRightIcon className="h-5 w-5" aria-hidden /></Link>
          </div>
        </div>
        <div className="mt-16 grid gap-4 sm:mt-24 sm:gap-6 md:grid-cols-3">
          {facts.map((f, i) => (
            <Reveal key={i} delay={i * 0.06} className={`p-6 sm:p-8 ${CARD}`}>
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-[color:var(--accent)] dark:bg-slate-800"><f.icon className="h-7 w-7" aria-hidden /></span>
              <EditableElement targetId={`${at}.items.${i}.title`} label={`Fact ${i + 1} Title`} defaultValue={f.title}>{(v) => <h3 className="mt-6 text-2xl font-extrabold tracking-tight">{v}</h3>}</EditableElement>
              <EditableElement targetId={`${at}.items.${i}.description`} label={`Fact ${i + 1} Text`} type="textarea" defaultValue={f.description}>{(v) => (v ? <p className={`mt-3 leading-relaxed ${MUTED}`}>{v}</p> : null)}</EditableElement>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
