'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { EditableElement } from '@/components/website-builder/EditableElement';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { formatMoney } from '@/components/site/services/useServiceBooking';
import { useLiveStorePackages } from '@/hooks/useLiveStorePackages';
import { SALON_COPY } from '@/lib/website-builder/registry/booking-copy';
import SectionHead from '../SectionHead';

/** The price list, set like a printed treatment menu, followed by packages the salon sells. */
export default function TreatmentMenuSection({ pricingTiers, sectionContent }: { stats?: any[] | null; pricingTiers?: any[] | null; themeSettings?: any; sectionContent?: any }) {
  const { store, look, services, currency, page, url, editing } = useBookingSite();
  const { livePackages } = useLiveStorePackages(store.slug, currency);
  const groups = useMemo(() => {
    const by = new Map<string, typeof services>();
    services.forEach((s) => by.set(s.category || 'Treatments', [...(by.get(s.category || 'Treatments') || []), s]));
    return [...by];
  }, [services]);
  const packages = livePackages.length
    ? livePackages.map((p) => ({ name: p.name, price: p.price, description: p.description, features: p.features, href: url(`/packages/${p.slug}`) }))
    : (pricingTiers || []).map((t: any) => ({ name: t.name, price: Number(t.price || t.monthlyPrice || 0), description: t.description || '', features: Array.isArray(t.features) ? t.features : [], href: page('services') }));
  if (!services.length && !packages.length && !editing) return null;

  return (
    <section id="menu" className="scroll-mt-24 bg-white py-20 dark:bg-stone-900 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead center target="salon.home.pricing" label="Menu" title={sectionText(sectionContent, 'title', undefined, '', SALON_COPY.pricing.title)} description={sectionText(sectionContent, 'subtitle', undefined, '', SALON_COPY.pricing.subtitle)} descriptionKey="subtitle" />
        <div className={`mt-14 gap-x-16 ${groups.length > 1 ? 'md:columns-2' : 'mx-auto max-w-3xl'}`}>
          {groups.map(([category, list]) => (
            <div key={category} className="mb-12 break-inside-avoid">
              {groups.length > 1 && <h3 className="mb-4 font-serif text-2xl font-medium text-stone-900 dark:text-stone-50">{category}</h3>}
              <ul className="space-y-4">
                {list.map((s) => (
                  <li key={s.id}>
                    <Link href={page(`products/${s.id}`)} className="group flex items-baseline gap-3 text-lg text-stone-900 dark:text-stone-100">
                      <span className="min-w-0 group-hover:underline">{s.name}{s.duration && <span className="text-base text-stone-600 dark:text-stone-400">, {s.duration}</span>}</span>
                      <span aria-hidden className="min-w-4 flex-1 border-b border-dotted border-stone-400 dark:border-stone-600" />
                      <span className="shrink-0 font-semibold tabular-nums">{formatMoney(s.price, currency)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {packages.length > 0 && (
          <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {packages.map((p, i) => (
              <div key={i} className="flex flex-col rounded-[2rem] bg-stone-100 p-8 dark:bg-stone-800">
                <EditableElement targetId={`salon.home.pricing.tier${i}.name`} label={`Package ${i + 1} Name`} defaultValue={p.name}>{(v) => <h3 className="font-serif text-2xl font-medium text-stone-900 dark:text-stone-50">{v}</h3>}</EditableElement>
                <p className="mt-2 text-xl font-semibold text-stone-900 dark:text-stone-50">{formatMoney(p.price, currency)}</p>
                <EditableElement targetId={`salon.home.pricing.tier${i}.description`} label={`Package ${i + 1} Description`} type="textarea" defaultValue={p.description}>{(v) => (v ? <p className="mt-3 text-stone-700 dark:text-stone-300">{v}</p> : null)}</EditableElement>
                {p.features.length > 0 && <ul className="mt-4 list-disc space-y-1.5 pl-5 text-stone-800 dark:text-stone-200">{p.features.map((f: string, n: number) => <li key={n}>{f}</li>)}</ul>}
                <Link href={p.href} className="mt-6 self-start rounded-full px-6 py-3 font-semibold text-white" style={{ backgroundColor: look.primary }}>
                  <EditableElement targetId={`salon.home.pricing.tier${i}.cta`} label={`Package ${i + 1} Button`} inline defaultValue="View package">{(v) => <span>{v}</span>}</EditableElement>
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
