'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, formatMoney, MUTED, SectionHeading, SectionShell, useStoreHref, type GymData, type SectionProps } from '../../../shared';

/** Training programmes, and the services the gym features. */
export default function ListingsGrid({ gym, slug, featured = [], title, subtitle }: SectionProps & { gym?: GymData | null; slug?: string; featured?: any[] }) {
  const href = useStoreHref(slug);
  const { isEditorMode } = useEditableContent();
  const cards = [
    ...(gym?.programs || []).map((p) => ({ id: p.id, name: p.title, text: p.description, image: p.image, price: p.price, currency: p.currency, note: [p.lessons ? `${p.lessons} lessons` : null, p.trainer].filter(Boolean).join(', '), to: `/fitness/listings/${p.id}` })),
    ...featured.map((l) => {
      const image = Array.isArray(l.images) ? l.images[0] : null;
      return { id: l.id, name: l.name, text: l.description || null, image: (typeof image === 'string' ? image : image?.url) || null, price: Number(l.finalPrice ?? l.sellingPrice ?? 0), currency: gym?.currency || 'KES', note: '', to: `/fitness/programs/${l.id}` };
    }),
  ].slice(0, 6);
  if (cards.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell id="programs">
      <SectionHeading id="listings" title={title} subtitle={subtitle} defaults={{ title: 'Training programmes', subtitle: 'Follow a plan at your own pace.' }}>
        <a href={href('/fitness/listings')} className="font-bold underline underline-offset-4">All programmes</a>
      </SectionHeading>
      {cards.length === 0 ? <EmptyInEditor>Programmes you publish under Classes, and services you feature, appear here</EmptyInEditor> : (
        <ul className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => (
            <li key={c.id}>
              <a href={href(c.to)} className="group block">
                <div className="aspect-[4/3] overflow-hidden rounded-3xl bg-neutral-200 dark:bg-neutral-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.image && <img src={c.image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none" />}
                </div>
                <h3 className="mt-5 text-2xl font-black uppercase italic tracking-tight group-hover:underline">{c.name}</h3>
                {c.note && <p className="text-sm font-semibold">{c.note}</p>}
                {c.text && <p className={`mt-2 line-clamp-2 ${MUTED}`}>{c.text}</p>}
                <p className="mt-2 font-black">{c.price > 0 ? formatMoney(c.currency, c.price) : 'Free'}</p>
              </a>
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}
