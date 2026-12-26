'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, CalendarDaysIcon, CreditCardIcon, ScissorsIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import Reveal from '@/components/site/services/Reveal';
import { Stars } from '@/components/site/services/siteParts';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { useWork } from '@/components/site/services/usePackages';
import { BARBER_COPY, withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';
import { H3, Heading, LINE, MUTED, SOLID, WRAP } from '../../../parts';

/** About the shop: its own words, its own photo, and what is true about booking there. */
export default function AboutSection({ promotions, sectionContent: raw }: { promotions?: any[] | null; sectionContent?: any }) {
  const { store, info, services, page } = useBookingSite();
  const work = useWork();
  const content = withoutOldSamples(raw);
  const at = 'barbershop.home.benefits';
  const about = sectionText(content, 'description', undefined, store.aboutUs || store.description, 'Tell visitors who you are and what you do best.');
  const image = store.bannerUrl || work[0]?.src || services.find((s) => s.image)?.image || '';
  const perks = ((promotions?.[0]?.perks || []) as any[]).map((p) => ({ title: p.label || p.title, description: p.description || '' })).filter((p) => p.title).slice(0, 3);
  const facts = [
    { icon: CreditCardIcon, label: info.terms.allowPayOnSite ? 'Pay online or in the shop' : 'Pay online when you book' },
    { icon: CalendarDaysIcon, label: info.terms.approvalNeeded ? 'We confirm every booking' : 'Confirmed straight away' },
    ...(info.team.length > 1 ? [{ icon: UserGroupIcon, label: 'Choose your own barber' }] : []),
  ];
  return (
    <section id="about" className="relative scroll-mt-20 overflow-hidden bg-zinc-50 py-14 sm:py-14 text-zinc-900 dark:bg-[#0a0a0a] dark:text-white lg:py-28">
      <div aria-hidden className="pointer-events-none absolute inset-0 grid -rotate-12 scale-150 grid-cols-6 gap-20 opacity-[0.04]">{Array.from({ length: 24 }, (_, i) => <ScissorsIcon key={i} className="h-20 w-20" />)}</div>
      <div className={`relative ${WRAP}`}>
        <Heading name="benefits" label={store.name ? `About ${store.name}` : 'The shop'} sectionContent={{ ...content, description: '' }} />
        <div className="mt-14 grid items-center gap-14 lg:grid-cols-12">
          <Reveal className="group relative lg:col-span-7">
            <EditableElement targetId={`${at}.bannerUrl`} label="About Photo" type="image" defaultValue={image}>
              {(v) => (v || image ? <img src={v || image} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-[2rem] object-cover shadow-2xl grayscale transition duration-700 group-hover:grayscale-0" /> : <div className="flex aspect-[4/3] items-center justify-center rounded-[2rem] bg-zinc-900"><ScissorsIcon className="h-24 w-24 text-white/20" aria-hidden /></div>)}
            </EditableElement>
            {info.reviews.average && (
              <div className={`absolute -bottom-8 right-4 rounded-3xl border bg-white p-6 shadow-2xl dark:bg-zinc-900 sm:right-10 ${LINE}`}>
                <Stars value={info.reviews.average} className="h-5 w-5" />
                <p className="mt-1 text-2xl font-black leading-tight">{info.reviews.average} out of 5</p>
                <p className={`text-sm ${MUTED}`}>from {info.reviews.count} customer review{info.reviews.count === 1 ? '' : 's'}</p>
              </div>
            )}
          </Reveal>
          <div className="space-y-8 pt-8 lg:col-span-5 lg:pt-0">
            <EditableElement targetId={`${at}.commitmentTitle`} label="Promise Title (optional)" defaultValue="">{(v) => (v ? <h3 className="text-4xl font-black uppercase leading-none tracking-tighter">{v}</h3> : null)}</EditableElement>
            <EditableElement targetId={`${at}.description`} label="About Text" type="textarea" defaultValue={about}>{(v) => <p className="whitespace-pre-line text-xl leading-relaxed text-zinc-700 dark:text-zinc-300">{v}</p>}</EditableElement>
            <EditableElement targetId={`${at}.commitmentText`} label="Promise Text (optional)" type="textarea" defaultValue="">{(v) => (v ? <p className={`leading-relaxed ${MUTED}`}>{v}</p> : null)}</EditableElement>
            <ul className="space-y-4">
              {facts.map((f) => <li key={f.label} className="flex items-center gap-4 font-bold"><span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${LINE}`}><f.icon className="h-5 w-5 text-[color:var(--accent)]" aria-hidden /></span>{f.label}</li>)}
            </ul>
            <Link href={page('about')} className={SOLID}><EditableElement targetId={`${at}.cta`} label="About Button" inline defaultValue={BARBER_COPY.benefits.buttonText}>{(v) => <span>{v}</span>}</EditableElement><ArrowRightIcon className="h-5 w-5" aria-hidden /></Link>
          </div>
        </div>
        {perks.length > 0 && (
          <div className="mt-24 grid gap-6 md:grid-cols-3">
            {perks.map((p, i) => (
              <Reveal key={i} className={`rounded-[2.5rem] border bg-white p-9 dark:bg-white/[0.04] ${LINE}`}>
                <EditableElement targetId={`${at}.items.${i}.title`} label={`Perk ${i + 1} Title`} defaultValue={p.title}>{(v) => <h3 className={H3}>{v}</h3>}</EditableElement>
                <EditableElement targetId={`${at}.items.${i}.description`} label={`Perk ${i + 1} Text`} type="textarea" defaultValue={p.description}>{(v) => (v ? <p className={`mt-4 leading-relaxed ${MUTED}`}>{v}</p> : null)}</EditableElement>
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
