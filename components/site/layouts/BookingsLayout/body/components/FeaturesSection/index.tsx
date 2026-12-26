'use client';

import React from 'react';
import { CalendarDaysIcon, CheckCircleIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import Reveal from '@/components/site/services/Reveal';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { CARD, Heading, LINE, MUTED, WRAP } from '../../../parts';

/** Three steps to a booking, or what the owner wrote about the business. */
export default function FeaturesSection({ CoreValues, sectionContent }: { CoreValues?: any[] | null; sectionContent?: any }) {
  const { info } = useBookingSite();
  const cards: any[] = CoreValues?.length ? CoreValues.slice(0, 8) : [
    { icon: MagnifyingGlassIcon, title: 'Choose a service', description: 'See what it costs and how long it takes before you book.' },
    { icon: CalendarDaysIcon, title: 'Pick a time that is free', description: `The calendar is live, so a time you see is a time you can have.${info.team.length > 1 ? ' Ask for one person, or take the first who is free.' : ''}` },
    { icon: CheckCircleIcon, title: info.terms.approvalNeeded ? 'We confirm it' : 'You are booked', description: `${info.terms.approvalNeeded ? 'We check each request and let you know.' : 'Your place is confirmed straight away.'} You get a link to see or change it.` },
  ];
  return (
    <section id="features" className={`scroll-mt-24 border-y bg-white py-14 sm:py-14 text-neutral-950 dark:bg-neutral-900/40 dark:text-white lg:py-24 ${LINE}`}>
      <div className={WRAP}>
        <Heading name="features" label="How it works" words={2} sectionContent={sectionContent} />
        <ol className={`mt-12 grid gap-6 ${cards.length % 3 === 0 ? 'md:grid-cols-3' : 'md:grid-cols-2 lg:grid-cols-4'}`}>
          {cards.map((f, i) => {
            const Icon = typeof f.icon === 'function' || typeof f.icon === 'object' ? f.icon || CheckCircleIcon : CheckCircleIcon;
            return (
              <li key={i}><Reveal delay={i * 0.06} className={`h-full p-6 ${CARD}`}>
                <EditableElement targetId={`bookings.home.features.items.${i}.imageUrl`} label={`Step ${i + 1} Photo (optional)`} type="image" defaultValue={f.imageUrl || ''}>{(v) => (v ? <img src={v} alt="" loading="lazy" className="mb-6 h-40 w-full rounded-2xl object-cover" /> : null)}</EditableElement>
                <div className="flex items-center justify-between"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[color:var(--btn)] text-[color:var(--ink)]"><Icon className="h-6 w-6" aria-hidden /></span><span aria-hidden className="text-5xl font-black text-neutral-200 dark:text-neutral-800">{i + 1}</span></div>
                <EditableElement targetId={`bookings.home.features.items.${i}.title`} label={`Step ${i + 1} Title`} defaultValue={f.title}>{(v) => <h3 className="mt-6 text-xl font-bold tracking-tight">{v}</h3>}</EditableElement>
                <EditableElement targetId={`bookings.home.features.items.${i}.description`} label={`Step ${i + 1} Text`} type="textarea" defaultValue={f.description || ''}>{(v) => <p className={`mt-2 leading-relaxed ${MUTED}`}>{v}</p>}</EditableElement>
              </Reveal></li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
