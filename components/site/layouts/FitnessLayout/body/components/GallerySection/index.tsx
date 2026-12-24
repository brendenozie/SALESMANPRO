'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, SectionHeading, SectionShell, type SectionProps } from '../../../shared';

const urlOf = (p: any): string | null => (typeof p === 'string' ? p : p?.url || p?.src || p?.imageUrl || null);

/** Photos chosen for this section in the website builder, or else the pictures of the gym's branches and categories. */
export default function GallerySection({ photos, images, items, title, subtitle }: SectionProps & { photos?: string[]; images?: any[]; items?: any[] }) {
  const { isEditorMode } = useEditableContent();
  const chosen = (images || items || []).map(urlOf).filter((u): u is string => Boolean(u));
  const shown = [...new Set(chosen.length ? chosen : photos || [])].slice(0, 8);
  // One or two pictures are not a gallery.
  if (shown.length < 3 && !isEditorMode) return null;
  return (
    <SectionShell>
      <SectionHeading id="gallery" title={title} subtitle={subtitle} defaults={{ title: 'Inside the gym' }} />
      {shown.length < 3 ? <EmptyInEditor>Add at least three photos of your branches or categories to show a gallery</EmptyInEditor> : (
        <ul className="columns-2 gap-4 lg:columns-3">
          {shown.map((src) => (
            <li key={src} className="mb-4 break-inside-avoid overflow-hidden rounded-3xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" loading="lazy" className="w-full" />
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}
