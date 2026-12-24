'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, SectionHeading, SectionShell, useStoreHref, type SectionProps } from '../../../shared';

/** The gym's own categories, as set under Categories in the admin. */
export default function CategorySection({ store, title, subtitle }: SectionProps & { store?: any }) {
  const href = useStoreHref(store?.slug);
  const { isEditorMode } = useEditableContent();
  const categories = ((store?.StoreCategory || []) as any[]).filter((c) => (c.visible ?? true) && (c.displayName || c.category?.name)).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)).slice(0, 8);
  if (categories.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell id="disciplines">
      <SectionHeading id="category" title={title} subtitle={subtitle} defaults={{ title: 'Ways to train' }} />
      {categories.length === 0 ? <EmptyInEditor>Categories you add appear here</EmptyInEditor> : (
        <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {categories.map((c) => {
            const image = c.category?.image || c.imageUrl;
            return (
              <li key={c.id}>
                <a href={href(`/fitness/programs?category=${encodeURIComponent(c.category?.id || c.categoryId || '')}`)} className={`group relative flex aspect-square items-end overflow-hidden rounded-3xl p-5 ${image ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-900 dark:bg-neutral-900 dark:text-white'}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {image && <><img src={image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /><span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" /></>}
                  <span className="relative text-xl font-black uppercase italic leading-tight tracking-tight group-hover:underline sm:text-2xl">{c.displayName || c.category?.name}</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </SectionShell>
  );
}
