'use client';

import React from 'react';
import { useEditableContent } from '@/components/site/EditableElement';
import { MediaCard, SectionHeading, SectionShell, sampleItems, useMediaHref, type MediaCardData, type SectionTextProps } from '../../shared';

/** A titled grid of the store's items. Hidden from visitors while it is empty. */
export default function ItemsSection({
  id,
  component,
  items,
  sample,
  defaults,
  action,
  more,
  tinted,
  title,
  subtitle,
}: SectionTextProps & {
  id: string;
  component: string;
  items: MediaCardData[];
  sample: MediaCardData['contentType'];
  defaults: { title: string; subtitle: string };
  action: { label: string; path: string };
  /** A second link under the items, already built for this site. */
  more?: { label: string; href: string };
  tinted?: boolean;
}) {
  const href = useMediaHref();
  const { isEditorMode } = useEditableContent();
  const list = items.length > 0 ? items : isEditorMode ? sampleItems(sample, 3) : [];
  if (list.length === 0) return null;
  return (
    <SectionShell tinted={tinted}>
      <SectionHeading id={id} component={component} title={title} subtitle={subtitle} defaults={defaults} action={{ label: action.label, href: href(action.path) }} />
      <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((item) => (
          <li key={`${item.contentType}-${item.id}`}>
            <MediaCard item={item} href={href(item.path)} />
          </li>
        ))}
      </ul>
      {more && (
        <p className="mt-6">
          <a href={more.href} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">{more.label} →</a>
        </p>
      )}
    </SectionShell>
  );
}
