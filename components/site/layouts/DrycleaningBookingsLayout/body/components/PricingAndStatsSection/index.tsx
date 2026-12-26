'use client';

import React from 'react';
import Link from 'next/link';
import { CheckIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import Reveal from '@/components/site/services/Reveal';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { useFigures, usePackages } from '@/components/site/services/usePackages';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { CARD, Heading, LINE, MUTED, SOLID, TINT, WRAP } from '../../../parts';

/** Figures counted from the business's own records, and the bundles it sells. */
export default function PricingAndStatsSection({ stats, pricingTiers, sectionContent }: { stats?: any[] | null; pricingTiers?: any[] | null; sectionContent?: any }) {
  const { currency, editing } = useBookingSite();
  const packs = usePackages(pricingTiers);
  const figures = useFigures(stats).map((f) => (f.label === 'Bookings completed' ? { ...f, label: 'Orders completed' } : f.label === 'Services on offer' ? { ...f, label: 'Garments and services' } : f));
  if (!packs.length && figures.length < 2 && !editing) return null;
  return (
    <section id="pricing" className={`scroll-mt-24 py-16 lg:py-24 ${TINT}`}>
      <div className={WRAP}>
        {figures.length >= 2 && (
          <dl className={`grid gap-px overflow-hidden bg-slate-200 dark:bg-slate-800 ${CARD} ${figures.length === 4 ? 'grid-cols-2 lg:grid-cols-4' : figures.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {figures.map((f, i) => (
              <div key={f.label} className="flex flex-col-reverse justify-end bg-white p-4 text-center sm:p-7 dark:bg-[#0c111d] lg:p-10">
                <EditableElement targetId={`drycleaning.home.pricing.stat${i}.label`} label={`Figure ${i + 1} Label`} defaultValue={f.label}>{(v) => <dt className={`mt-1.5 font-semibold ${MUTED}`}>{v}</dt>}</EditableElement>
                <EditableElement targetId={`drycleaning.home.pricing.stat${i}.value`} label={`Figure ${i + 1}`} defaultValue={f.value}>{(v) => <dd className="text-3xl font-extrabold tracking-tight text-[color:var(--accent-lg)] sm:text-4xl lg:text-5xl">{v}</dd>}</EditableElement>
              </div>
            ))}
          </dl>
        )}
        {(packs.length > 0 || editing) && (
          <div className="mt-20">
            <Heading name="pricing" second="subtitle" label="Bundles" center sectionContent={sectionContent} />
            {!packs.length && <p className={`mt-10 rounded-3xl border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Packages you publish appear here. Until then, visitors do not see this.</p>}
            <div className="mt-14 grid items-stretch gap-7 lg:grid-cols-3">
              {packs.map((p, i) => (
                <Reveal key={i} className={`relative flex flex-col p-8 ${CARD} ${p.featured ? '!border-[color:var(--accent)] shadow-2xl lg:-translate-y-2' : ''}`}>
                  {p.featured && <span className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-full bg-[color:var(--btn)] px-5 py-1.5 text-sm font-extrabold text-[color:var(--ink)]">Recommended</span>}
                  <EditableElement targetId={`drycleaning.home.pricing.tier${i}.name`} label={`Bundle ${i + 1} Name`} defaultValue={p.name}>{(v) => <h3 className="text-xl font-extrabold">{v}</h3>}</EditableElement>
                  <p className="mt-4 text-4xl font-extrabold tracking-tight">{formatMoney(p.price, currency)}</p>
                  {p.note && <p className={`mt-1 ${MUTED}`}>{p.note}</p>}
                  {p.description && <p className={`mt-4 leading-relaxed ${MUTED}`}>{p.description}</p>}
                  <ul className={`mb-8 mt-6 space-y-3 border-t pt-6 ${LINE}`}>{p.features.map((f, n) => <li key={n} className="flex gap-3"><CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--accent)]" aria-hidden />{f}</li>)}</ul>
                  <Link href={p.href} className={`mt-auto ${SOLID} ${p.featured ? '' : '!bg-slate-900 !text-white dark:!bg-white dark:!text-slate-900'}`}><EditableElement targetId={`drycleaning.home.pricing.tier${i}.cta`} label={`Bundle ${i + 1} Button`} inline defaultValue="See this bundle">{(v) => <span>{v}</span>}</EditableElement><ChevronRightIcon className="h-5 w-5" aria-hidden /></Link>
                </Reveal>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
