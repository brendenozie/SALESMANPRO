'use client';

import React from 'react';
import { ArchiveBoxIcon, CheckBadgeIcon, MapPinIcon, SparklesIcon, TruckIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import Reveal from '@/components/site/services/Reveal';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { useWork } from '@/components/site/services/usePackages';
import { CARD, Heading, PLAIN, MUTED, WRAP } from '../../../parts';

/** What happens to an order, step by step. What the owner wrote about the business takes its place. */
export default function FeaturesSection({ CoreValues, sectionContent }: { CoreValues?: any[] | null; sectionContent?: any }) {
  const { info } = useBookingSite();
  const work = useWork();
  const collects = info.terms.places.includes('CUSTOMER_LOCATION');
  const cards: any[] = CoreValues?.length ? CoreValues.slice(0, 6) : [
    { icon: ArchiveBoxIcon, title: 'List your garments', description: 'Add what you have and see the price of each piece, and the total, before you commit.' },
    collects ? { icon: TruckIcon, title: 'We collect, or you drop off', description: 'Choose a day and a time that is really free. Give your address and we come to you.' } : { icon: MapPinIcon, title: 'Drop off at a time that suits', description: 'Choose a day and a time that is really free, and we are ready for you.' },
    { icon: SparklesIcon, title: 'Cleaned, pressed and checked', description: 'Every piece goes on a garment ticket. Tell us about stains and delicate fabrics when you order.' },
    { icon: CheckBadgeIcon, title: 'Follow it until it is ready', description: 'See each step with your order reference, from received to ready.' },
  ];
  return (
    <section id="features" className={`relative scroll-mt-24 overflow-hidden py-14 sm:py-20 lg:py-28 ${PLAIN}`}>
      <div aria-hidden className="pointer-events-none absolute -top-32 right-0 h-[26rem] w-[26rem] rounded-full bg-[color:var(--brand)] opacity-10 blur-[120px]" />
      <div className={`relative ${WRAP}`}>
        <Heading name="features" label="How it works" sectionContent={sectionContent} />
        <ol className={`mt-14 grid gap-6 sm:grid-cols-2 ${cards.length % 3 === 0 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
          {cards.map((f, i) => {
            const Icon = typeof f.icon === 'string' || !f.icon ? CheckBadgeIcon : f.icon;
            return (
              <li key={i}>
                <Reveal delay={i * 0.06} className={`group relative flex h-full sm:min-h-[21rem] flex-col justify-between overflow-hidden p-7 ${CARD} !bg-slate-50 dark:!bg-[#0e1420]`}>
                  <EditableElement targetId={`drycleaning.home.features.items.${i}.imageUrl`} label={`Step ${i + 1} Photo (optional)`} type="image" defaultValue={f.imageUrl || work[i]?.src || ''}>
                    {(v) => (v ? <><img src={v} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /><span aria-hidden className="absolute inset-0 bg-gradient-to-b from-slate-50/60 via-slate-50/90 to-slate-50 dark:from-[#0e1420]/50 dark:via-[#0e1420]/90 dark:to-[#0e1420]" /></> : null)}
                  </EditableElement>
                  <div className="relative flex items-start justify-between"><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-[color:var(--accent)] shadow-md transition group-hover:bg-[color:var(--btn)] group-hover:text-[color:var(--ink)] dark:bg-slate-900"><Icon className="h-7 w-7" aria-hidden /></span><span aria-hidden className="font-serif text-5xl italic text-[color:var(--accent-lg)] opacity-60">{i + 1}</span></div>
                  <div className="relative mt-6 sm:mt-10">
                    <EditableElement targetId={`drycleaning.home.features.items.${i}.title`} label={`Step ${i + 1} Title`} defaultValue={f.title}>{(v) => <h3 className="text-2xl font-extrabold leading-snug tracking-tight">{v}</h3>}</EditableElement>
                    <EditableElement targetId={`drycleaning.home.features.items.${i}.description`} label={`Step ${i + 1} Text`} type="textarea" defaultValue={f.description || ''}>{(v) => <p className={`mt-3 leading-relaxed ${MUTED}`}>{v}</p>}</EditableElement>
                  </div>
                </Reveal>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
