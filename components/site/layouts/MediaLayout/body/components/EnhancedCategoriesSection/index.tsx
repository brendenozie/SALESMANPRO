'use client';

import React from 'react';
import { useEditableContent } from '@/components/site/EditableElement';
import { SectionHeading, SectionShell, useMediaHref, type MediaCardData, type SectionTextProps } from '../../../shared';

/** The store's own categories, or the topics of what it has published. */
export function mediaCategories(categories: any[] = [], items: MediaCardData[] = []) {
  const own = categories
    .filter((c) => c?.visible !== false)
    .map((c) => ({ name: c.displayName || c.category?.name || c.name || '', image: c.image || c.category?.image || '' }))
    .filter((c) => c.name);
  if (own.length > 0) return own;
  const topics = new Map<string, string>();
  for (const item of items) if (item.category && (!topics.has(item.category) || !topics.get(item.category))) topics.set(item.category, item.thumbnailUrl);
  return [...topics].map(([name, image]) => ({ name, image }));
}

export default function EnhancedCategoriesSection({ categories, items, title, subtitle }: SectionTextProps & { categories?: any[]; items?: MediaCardData[] }) {
  const href = useMediaHref();
  const { isEditorMode } = useEditableContent();
  let list = mediaCategories(categories, items).slice(0, 8);
  if (list.length === 0 && isEditorMode) list = ['Your categories', 'appear', 'here'].map((name) => ({ name, image: '' }));
  if (list.length === 0) return null;
  return (
    <SectionShell tinted>
      <SectionHeading
        id="categories"
        component="EnhancedCategoriesSection"
        title={title}
        subtitle={subtitle}
        defaults={{ title: 'Browse by category', subtitle: 'Find what you are in the mood for.' }}
        action={{ label: 'All categories', href: href('/media/categories') }}
      />
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {list.map((c) => (
          <li key={c.name}>
            <a
              href={href(`/media/products?category=${encodeURIComponent(c.name)}`)}
              className="group relative flex aspect-[4/3] items-end overflow-hidden rounded-xl bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c.image && <img src={c.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}
              <span className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
              <span className="relative p-4 font-semibold text-white">{c.name}</span>
            </a>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}
