'use client';

import React from 'react';
import { CheckBadgeIcon, ScissorsIcon, UserGroupIcon, ClockIcon } from '@heroicons/react/24/solid';
import { EditableElement } from '@/components/website-builder/EditableElement';
import Reveal from '@/components/site/services/Reveal';
import { changeTerms, useBookingSite } from '@/components/site/services/useBookingSite';
import { useWork } from '@/components/site/services/usePackages';
import { Heading, LINE, MUTED, PAGE, WRAP } from '../../../parts';

const ICONS = [ScissorsIcon, UserGroupIcon, ClockIcon];

/** Three tall photo cards: what the owner wrote about the shop, or how a visit works. */
export default function FeaturesSection({ CoreValues, sectionContent }: { CoreValues?: any[] | null; sectionContent?: any }) {
  const { store, info, services } = useBookingSite();
  const work = useWork();
  const photos = [...new Set([...work.map((w) => w.src), ...services.map((s) => s.image), store.bannerUrl].filter(Boolean))] as string[];
  const cards: any[] = CoreValues?.length ? CoreValues.slice(0, 6) : [
    { title: 'Pick your cut', description: 'Every service shows its price and how long it takes, before you sit down.' },
    ...(info.team.length > 1 ? [{ title: 'Pick your barber', description: 'Ask for your regular, or take whoever is free first.' }] : []),
    { title: 'Pick your time', description: info.terms.approvalNeeded ? 'You see the times that are really free. We check each booking and tell you once it is accepted.' : 'You see the times that are really free, and your chair is confirmed straight away.' },
  ];
  return (
    <section id="features" className={`relative scroll-mt-20 py-14 sm:py-20 lg:py-28 ${PAGE}`}>
      <div className={WRAP}>
        <Heading name="features" label="How it works" sectionContent={sectionContent} />
        <div className={`mt-14 grid gap-6 ${cards.length % 2 === 0 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
          {cards.map((f, i) => {
            const Icon = CoreValues?.length ? CheckBadgeIcon : f.title.includes('time') ? ClockIcon : ICONS[i % 3];
            const photo = f.imageUrl || photos[i % (photos.length || 1)] || '';
            return (
              <Reveal key={i} delay={i * 0.06} className="group relative flex min-h-[15rem] sm:min-h-[24rem] flex-col justify-end overflow-hidden rounded-3xl bg-zinc-900 text-white lg:min-h-[30rem]">
                <EditableElement targetId={`barbershop.home.features.items.${i}.imageUrl`} label={`Point ${i + 1} Photo`} type="image" defaultValue={photo} className="!absolute inset-0">
                  {(v) => (v ? <img src={v} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" /> : <ScissorsIcon aria-hidden className="absolute -right-8 -top-8 h-56 w-56 rotate-12 text-white/10" />)}
                </EditableElement>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/10" />
                <div className="relative p-6 sm:p-8 lg:p-10">
                  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[color:var(--btn)] text-[color:var(--ink)]"><Icon className="h-6 w-6" aria-hidden /></span>
                  <EditableElement targetId={`barbershop.home.features.items.${i}.highlight`} label={`Point ${i + 1} Highlight (optional)`} defaultValue={f.highlight || ''}>{(v) => (v ? <p className="mb-2 font-serif text-lg italic text-white/90">{v}</p> : null)}</EditableElement>
                  <EditableElement targetId={`barbershop.home.features.items.${i}.title`} label={`Point ${i + 1} Title`} defaultValue={f.title}>{(v) => <h3 className="text-3xl font-black uppercase leading-none tracking-tighter">{v}</h3>}</EditableElement>
                  <EditableElement targetId={`barbershop.home.features.items.${i}.description`} label={`Point ${i + 1} Text`} type="textarea" defaultValue={f.description || ''}>{(v) => <p className="mt-3 leading-relaxed text-white/90">{v}</p>}</EditableElement>
                </div>
                <span aria-hidden className="absolute bottom-0 left-0 h-1 w-0 bg-[color:var(--brand)] transition-all duration-500 group-hover:w-full" />
              </Reveal>
            );
          })}
        </div>
        {info.hours.length > 0 && <p className={`mt-12 border-t pt-8 ${LINE} ${MUTED}`}>{changeTerms(info.terms)}</p>}
      </div>
    </section>
  );
}
