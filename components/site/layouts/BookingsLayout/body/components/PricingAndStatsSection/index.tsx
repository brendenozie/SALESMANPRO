'use client';

import React from 'react';
import Link from 'next/link';
import { CheckIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { useLiveStorePackages } from '@/hooks/useLiveStorePackages';
import { HUB_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

/** Packages the business sells, and figures counted from its own bookings. */
export default function PricingAndStatsSection({ stats, pricingTiers, sectionContent }: { stats?: any[] | null; pricingTiers?: any[] | null; themeSettings?: any; sectionContent?: any }) {
  const { store, look, info, currency, page, url, editing } = useBookingSite();
  const { livePackages } = useLiveStorePackages(store.slug, currency);
  const tiers = livePackages.length
    ? livePackages.map((p) => ({ name: p.name, price: p.price, note: p.frequency === 'One-time' ? p.durationLabel || '' : p.frequency, description: p.description, features: p.features, featured: p.isFeatured, href: url(`/packages/${p.slug}`) }))
    : (pricingTiers || []).map((t: any) => ({ name: t.name, price: Number(t.price || t.monthlyPrice || 0), note: '', description: t.description || '', features: Array.isArray(t.features) ? t.features : [], featured: Boolean(t.isFeatured), href: page('services') }));
  const figures = stats?.length
    ? stats.slice(0, 4).map((s: any) => ({ value: `${s.value}${s.suffix || ''}`, label: s.label }))
    : [
        ...(info.stats.completed >= 10 ? [{ value: info.stats.completed.toLocaleString(), label: 'Appointments completed' }] : []),
        ...(info.stats.customers >= 10 ? [{ value: info.stats.customers.toLocaleString(), label: 'Clients served' }] : []),
        ...(info.reviews.average && info.reviews.count >= 3 ? [{ value: `${info.reviews.average}/5`, label: `From ${info.reviews.count} reviews` }] : []),
        ...(info.team.length > 1 ? [{ value: String(info.team.length), label: 'People to choose from' }] : []),
      ];
  const showFigures = figures.length >= 2;
  if (!tiers.length && !showFigures && !editing) return null;

  return (
    <section id="pricing" className="scroll-mt-24 border-b border-neutral-200 bg-white py-16 dark:border-neutral-800 dark:bg-neutral-900 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {showFigures && (
          <dl className={`grid grid-cols-2 gap-6 lg:grid-cols-4 ${tiers.length || editing ? 'mb-14' : ''}`}>
            {figures.map((f, i) => (
              <div key={i} className="flex flex-col-reverse">
                <EditableElement targetId={`bookings.home.pricing.stat${i}.label`} label={`Figure ${i + 1} Label`} defaultValue={f.label}>
                  {(v) => <dt className="mt-1 text-neutral-700 dark:text-neutral-300">{v}</dt>}
                </EditableElement>
                <EditableElement targetId={`bookings.home.pricing.stat${i}.value`} label={`Figure ${i + 1}`} defaultValue={f.value}>
                  {(v) => <dd className="text-4xl font-extrabold tracking-tight tabular-nums text-neutral-950 dark:text-white">{v}</dd>}
                </EditableElement>
              </div>
            ))}
          </dl>
        )}
        {(tiers.length > 0 || editing) && (
          <>
            <SectionHead target="bookings.home.pricing" label="Pricing" title={sectionText(sectionContent, 'title', undefined, '', HUB_COPY.pricing.title)} description={sectionText(sectionContent, 'subtitle', undefined, '', HUB_COPY.pricing.subtitle)} descriptionKey="subtitle" />
            {!tiers.length && <p className="mt-8 rounded-2xl border border-dashed border-neutral-300 p-10 text-center text-neutral-700 dark:border-neutral-700 dark:text-neutral-300">Packages you publish appear here. Until then, visitors do not see this section.</p>}
            <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {tiers.map((t, i) => (
                <div key={i} className={`flex flex-col rounded-2xl border bg-white p-6 dark:bg-neutral-950 ${t.featured ? 'border-2' : 'border-neutral-200 dark:border-neutral-800'}`} style={t.featured ? { borderColor: look.primary } : undefined}>
                  <EditableElement targetId={`bookings.home.pricing.tier${i}.name`} label={`Package ${i + 1} Name`} defaultValue={t.name}>
                    {(v) => <h3 className="text-xl font-bold text-neutral-950 dark:text-white">{v}</h3>}
                  </EditableElement>
                  <p className="mt-3 text-3xl font-extrabold tabular-nums text-neutral-950 dark:text-white">{formatMoney(t.price, currency)}</p>
                  {t.note && <p className="text-sm text-neutral-600 dark:text-neutral-400">{t.note}</p>}
                  {t.description && <p className="mt-3 text-neutral-700 dark:text-neutral-300">{t.description}</p>}
                  <ul className="mt-5 space-y-2 text-neutral-800 dark:text-neutral-200">
                    {t.features.map((f: string, n: number) => <li key={n} className="flex gap-2"><CheckIcon className="mt-0.5 h-5 w-5 shrink-0" style={{ color: look.primary }} aria-hidden /> {f}</li>)}
                  </ul>
                  <Link href={t.href} className="mt-6 block rounded-xl py-3 text-center font-bold text-white" style={{ backgroundColor: look.primary }}>Choose {t.name}</Link>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
