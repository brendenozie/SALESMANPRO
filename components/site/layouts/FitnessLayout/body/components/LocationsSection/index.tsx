'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, MUTED, SectionHeading, SectionShell, type GymData, type SectionProps } from '../../../shared';

/** The gym's own branches: where they are and when they are open. */
export default function LocationsSection({ gym, title, subtitle }: SectionProps & { gym?: GymData | null }) {
  const { isEditorMode } = useEditableContent();
  const branches = gym?.branches || [];
  if (branches.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell id="locations" tinted>
      <SectionHeading id="locations" title={title} subtitle={subtitle} defaults={{ title: branches.length === 1 ? 'Find us' : 'Our branches' }} />
      {branches.length === 0 ? <EmptyInEditor>Branches you add under Locations &amp; Facilities appear here</EmptyInEditor> : (
        <ul className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          {branches.map((b) => (
            <li key={b.id} className="overflow-hidden rounded-3xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {b.image && <img src={b.image} alt="" loading="lazy" className="h-56 w-full object-cover" />}
              <div className="space-y-2 p-6">
                <h3 className="text-2xl font-black uppercase italic tracking-tight">{b.name}</h3>
                {b.description && <p className={MUTED}>{b.description}</p>}
                {b.openHours && <p><span className="font-bold">Open</span> {b.openHours}</p>}
                {b.phone && <p><a className="underline underline-offset-4" href={`tel:${b.phone}`}>{b.phone}</a></p>}
                {b.address && <p>{b.address}. <a className="font-bold underline underline-offset-4" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address)}`}>Directions</a></p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}
