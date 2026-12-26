'use client';

import React from 'react';
import Link from 'next/link';
import { CheckIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import Reveal from '@/components/site/services/Reveal';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { useFigures, usePackages } from '@/components/site/services/usePackages';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { Heading, LINE, MUTED, PAGE, SOLID, WRAP } from '../../../parts';

/** The scoreboard, counted from the shop's own records, and the packages it sells. */
export default function PricingAndStatsSection({ stats, pricingTiers, sectionContent }: { stats?: any[] | null; pricingTiers?: any[] | null; sectionContent?: any }) {
  const { currency, editing } = useBookingSite();
  const packs = usePackages(pricingTiers);
  const figures = useFigures(stats, 'Barbers in the shop');
  if (!packs.length && figures.length < 2 && !editing) return null;
  return (
    <section id="pricing" className={`relative scroll-mt-20 overflow-hidden py-16 lg:py-24 ${PAGE}`}>
      <div className={WRAP}>
        {figures.length >= 2 && (
          <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-[2rem] border bg-zinc-200 dark:bg-white/10 ${LINE} ${figures.length === 4 ? 'lg:grid-cols-4' : figures.length === 3 ? 'sm:grid-cols-3' : ''}`}>
            {figures.map((f, i) => (
              <div key={f.label} className="flex flex-col-reverse justify-end bg-white p-7 text-center dark:bg-[#0a0a0a] lg:p-12">
                <EditableElement targetId={`barbershop.home.pricing.stat${i}.label`} label={`Figure ${i + 1} Label`} defaultValue={f.label}>{(v) => <dt className={`mt-2 text-sm font-semibold ${MUTED}`}>{v}</dt>}</EditableElement>
                <EditableElement targetId={`barbershop.home.pricing.stat${i}.value`} label={`Figure ${i + 1}`} defaultValue={f.value}>{(v) => <dd className="text-4xl font-black tracking-tighter lg:text-6xl">{String(v).split('/')[0]}<span className="text-[color:var(--accent-lg)]">{String(v).includes('/') ? `/${String(v).split('/')[1]}` : ''}</span></dd>}</EditableElement>
              </div>
            ))}
          </dl>
        )}
        {(packs.length > 0 || editing) && (
          <div className="mt-20">
            <Heading name="pricing" second="subtitle" label="Packages" sectionContent={sectionContent} />
            {!packs.length && <p className={`mt-10 border border-dashed p-10 text-center ${LINE} ${MUTED}`}>Packages you publish appear here. Until then, visitors do not see this.</p>}
            <div className="mt-14 grid gap-8 lg:grid-cols-3">
              {packs.map((p, i) => (
                <Reveal key={i} className={`relative flex flex-col rounded-[2.5rem] border p-9 ${p.featured ? 'border-[color:var(--brand)] bg-zinc-50 dark:bg-[#111]' : LINE}`}>
                  {p.featured && <span className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-full bg-[color:var(--btn)] px-6 py-2 text-xs font-black uppercase tracking-widest text-[color:var(--ink)]">Recommended</span>}
                  <EditableElement targetId={`barbershop.home.pricing.tier${i}.name`} label={`Package ${i + 1} Name`} defaultValue={p.name}>{(v) => <h3 className="text-lg font-black uppercase tracking-wide text-[color:var(--accent)]">{v}</h3>}</EditableElement>
                  <p className="mt-4 text-4xl font-black tracking-tighter">{formatMoney(p.price, currency)}</p>
                  {p.note && <p className="mt-1 font-serif text-lg italic">{p.note}</p>}
                  {p.description && <p className={`mt-4 leading-relaxed ${MUTED}`}>{p.description}</p>}
                  <ul className="mb-9 mt-7 space-y-3">{p.features.map((f, n) => <li key={n} className="flex gap-3"><CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--accent)]" aria-hidden />{f}</li>)}</ul>
                  <Link href={p.href} className={`mt-auto ${p.featured ? SOLID : `${SOLID} !bg-zinc-100 !text-zinc-950 dark:!bg-white/10 dark:!text-white`}`}>
                    <EditableElement targetId={`barbershop.home.pricing.tier${i}.cta`} label={`Package ${i + 1} Button`} inline defaultValue="See this package">{(v) => <span>{v}</span>}</EditableElement><ChevronRightIcon className="h-4 w-4" aria-hidden />
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
