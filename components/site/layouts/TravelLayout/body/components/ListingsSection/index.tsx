'use client';

import React from 'react';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import TravelCard from '../TravelCard';
import { EmptyInEditor, SectionHeading, SectionShell, useStoreHref, type SectionProps, type TravelPackage } from '../../../shared';

export default function ListingsSection({ listings = [], title, subtitle }: SectionProps & { listings?: TravelPackage[] }) {
  const href = useStoreHref();
  const { isEditorMode } = useEditableContent();
  if (listings.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell id="tours" tinted>
      <SectionHeading id="listings" centered title={title} subtitle={subtitle} defaults={{ badge: 'Our trips', title: 'Find your next great adventure', subtitle: 'See what is included, choose a date and book online.' }} />
      {listings.length === 0 ? (
        <EmptyInEditor>Packages you publish under Packages &amp; Tours appear here</EmptyInEditor>
      ) : (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">{listings.slice(0, 6).map((p) => <TravelCard key={p.id} listing={p} />)}</div>
      )}
      <div className="mt-12 text-center">
        <a href={href('/travel/listings')} className="inline-flex rounded-full bg-slate-900 px-8 py-3 font-medium text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
          <EditableElement targetId="travel.home.listings.viewAll" label="View all button" defaultValue="See all trips" inline>{(val) => <>{val}</>}</EditableElement>
        </a>
      </div>
    </SectionShell>
  );
}
