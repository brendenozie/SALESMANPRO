'use client';

import React from 'react';
import { EditableElement } from '@/contexts/EditableContentContext';
import { useGymColours } from './ui';

/** The frame of a gym page: room for the header, the site's light and dark colours, and wording the builder can edit. */
export default function GymPage({ id, title, intro, narrow, children }: { id: string; title: string; intro?: string; narrow?: boolean; children: React.ReactNode }) {
  return (
    <main style={useGymColours()} className="min-h-screen bg-white px-4 pb-24 pt-32 text-neutral-900 dark:bg-neutral-950 dark:text-white sm:px-6">
      <div className={`mx-auto ${narrow ? 'max-w-3xl' : 'max-w-7xl'}`}>
        <EditableElement targetId={`fitness.${id}.title`} label="Page title" defaultValue={title}>{(val) => <h1 className="text-4xl font-black uppercase italic tracking-tighter sm:text-6xl">{val}</h1>}</EditableElement>
        {intro && <EditableElement targetId={`fitness.${id}.intro`} label="Page introduction" type="textarea" defaultValue={intro}>{(val) => <p className="mt-4 max-w-2xl text-lg text-neutral-600 dark:text-neutral-300">{val}</p>}</EditableElement>}
        <div className="mt-10">{children}</div>
      </div>
    </main>
  );
}
