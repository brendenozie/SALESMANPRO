'use client';

import React from 'react';
import { EditableElement } from '@/contexts/EditableContentContext';

/** Colours for every page under this theme, and the height of its fixed header. */
export const THEME_VARS = '[--accent:#2563eb] [--accent-ink:#ffffff] [--accent-text:#1d4ed8] dark:[--accent-text:#93c5fd] [--auto-top:100px]';
export const BUTTON = 'inline-flex items-center justify-center rounded-full bg-blue-600 px-8 py-4 text-sm font-bold text-white shadow-lg transition hover:bg-blue-700';

interface Words { id: string; badge?: string; title: string; subtitle?: string; badgeId?: string; subtitleId?: string }
/** A landing page section in this theme: light, rounded and centred. */
export function Section({ words, title, subtitle, children, aside, tint = false }: { words: Words; title?: string; subtitle?: string; children: React.ReactNode; aside?: React.ReactNode; tint?: boolean }) {
  return (
    <section className={`${tint ? 'bg-white dark:bg-gray-900' : 'bg-gray-50 dark:bg-gray-950'} py-16 text-gray-900 dark:text-white md:py-24`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className={`mb-10 flex flex-col gap-6 md:mb-14 ${aside ? 'md:flex-row md:items-end md:justify-between' : 'items-center text-center'}`}>
          <div className="max-w-2xl">
            {words.badge && <EditableElement targetId={`${words.id}.${words.badgeId || 'badgeText'}`} label="Small heading" defaultValue={words.badge} inline>{(val) => <span className="mb-2 block text-sm font-bold text-blue-700 dark:text-blue-300">{val}</span>}</EditableElement>}
            <EditableElement targetId={`${words.id}.title`} label="Section title" defaultValue={title || words.title} inline>{(val) => <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">{val}</h2>}</EditableElement>
            {(subtitle || words.subtitle) && <EditableElement targetId={`${words.id}.${words.subtitleId || 'subtitle'}`} label="Section subtitle" type="textarea" defaultValue={subtitle || words.subtitle} inline>{(val) => <p className="mt-3 text-lg text-gray-600 dark:text-gray-400">{val}</p>}</EditableElement>}
          </div>
          {aside}
        </div>
        {children}
      </div>
    </section>
  );
}
