'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, CheckIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import Reveal from '@/components/site/services/Reveal';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { useFigures, usePackages } from '@/components/site/services/usePackages';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { CARD, Heading, LINE, MUTED, PAGE, SOLID, WRAP } from '../../../parts';

/** Figures counted from the business's own records, and the packages it sells. */
export default function PricingAndStatsSection({ stats, pricingTiers, sectionContent }: { stats?: any[] | null; pricingTiers?: any[] | null; sectionContent?: any }) {
  const { currency, editing } = useBookingSite();
  const packs = usePackages(pricingTiers);
  const figures = useFigures(stats, 'Professionals');
  if (!packs.length && figures.length < 2 && !editing) return null;
  return (
    <section id="pricing" className={`scroll-mt-24 py-16 lg:py-14 sm:py-20 ${PAGE}`}>
      <div className={WRAP}>
        {figures.length >= 2 && (
          <dl className={`grid gap-5 ${figures.length === 4 ? 'grid-cols-2 lg:grid-cols-4' : figures.length === 3 ? 'sm:grid-cols-3' : 'grid-cols-2'}`}>
            {figures.map((f, i) => (
              <div key={f.label} className={`flex flex-col-reverse justify-end p-7 text-center ${CARD}`}>
                <EditableElement targetId={`bookings.home.pricing.stat${i}.label`} label={`Figure ${i + 1} Label`} defaultValue={f.label}>{(v) => <dt className={`mt-1 font-semibold ${MUTED}`}>{v}</dt>}</EditableElement>
                <EditableElement targetId={`bookings.home.pricing.stat${i}.value`} label={`Figure ${i + 1}`} defaultValue={f.value}>{(v) => <dd className="text-4xl font-black tracking-tight sm:text-5xl">{v}</dd>}</EditableElement>
              </div>
            ))}
          </dl>
        )}
        {(packs.length > 0 || editing) && (
          <div className="mt-20">
            <Heading name="pricing" second="subtitle" label="Packages" center sectionContent={sectionContent} />
            {!packs.length && <p className={`mt-10 rounded-3xl border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Packages you publish appear here. Until then, visitors do not see this.</p>}
            <div className="mx-auto mt-14 grid max-w-6xl items-stretch gap-7 lg:grid-cols-3">
              {packs.map((p, i) => (
                <Reveal key={i} className={`relative flex flex-col overflow-hidden p-8 ${CARD} !rounded-[2rem] ${p.featured ? 'shadow-2xl shadow-neutral-950/10 lg:-translate-y-2' : ''}`}>
                  {p.featured && <span aria-hidden className="absolute inset-x-0 top-0 h-2 bg-[color:var(--brand)]" />}
                  <div className="flex items-start justify-between gap-3"><EditableElement targetId={`bookings.home.pricing.tier${i}.name`} label={`Package ${i + 1} Name`} defaultValue={p.name}>{(v) => <h3 className="text-2xl font-extrabold tracking-tight">{v}</h3>}</EditableElement>{p.featured && <span className="shrink-0 text-sm font-bold text-[color:var(--accent)]">Recommended</span>}</div>
                  {p.description && <p className={`mt-2 leading-relaxed ${MUTED}`}>{p.description}</p>}
                  <p className="mt-6 text-4xl font-black tracking-tight">{formatMoney(p.price, currency)}</p>{p.note && <p className={`mt-1 ${MUTED}`}>{p.note}</p>}
                  <ul className={`mb-8 mt-7 space-y-3 border-t pt-7 ${LINE}`}>{p.features.map((f, n) => <li key={n} className="flex gap-3"><CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--accent)]" aria-hidden />{f}</li>)}</ul>
                  <Link href={p.href} className={`mt-auto ${SOLID} ${p.featured ? '' : '!bg-neutral-200 !text-neutral-950 dark:!bg-neutral-800 dark:!text-white'}`}><EditableElement targetId={`bookings.home.pricing.tier${i}.cta`} label={`Package ${i + 1} Button`} inline defaultValue="See this package">{(v) => <span>{v}</span>}</EditableElement><ArrowRightIcon className="h-4 w-4" aria-hidden /></Link>
                </Reveal>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
