'use client';

import React from 'react';
import { EditableElement } from '@/contexts/EditableContentContext';

/** Colours for every page under this theme, and the height of its fixed header. */
export const THEME_VARS = '[--accent:#f59e0b] [--accent-ink:#0f172a] [--accent-text:#b45309] dark:[--accent-text:#fbbf24] [--auto-top:96px] sm:[--auto-top:128px]';
export const BUTTON = 'inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-8 py-4 text-sm font-black text-slate-950 transition hover:bg-amber-400';

interface Words { id: string; badge?: string; title: string; subtitle?: string; badgeId?: string; subtitleId?: string }
/** A landing page section in this theme: squared, ruled, with amber accents. */
export function Section({ words, title, subtitle, children, aside }: { words: Words; title?: string; subtitle?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="border-t border-slate-200 bg-slate-50 py-16 text-slate-900 dark:border-slate-800 dark:bg-[#080B10] dark:text-white md:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col gap-6 border-b border-slate-200 pb-8 dark:border-slate-800 md:mb-12 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl border-l-4 border-amber-500 pl-5">
            {words.badge && <EditableElement targetId={`${words.id}.${words.badgeId || 'badge'}`} label="Small heading" defaultValue={words.badge} inline>{(val) => <span className="mb-1 block text-sm font-bold text-amber-700 dark:text-amber-400">{val}</span>}</EditableElement>}
            <EditableElement targetId={`${words.id}.title`} label="Section title" defaultValue={title || words.title} inline>{(val) => <h2 className="text-3xl font-black tracking-tight md:text-5xl">{val}</h2>}</EditableElement>
            {(subtitle || words.subtitle) && <EditableElement targetId={`${words.id}.${words.subtitleId || 'description'}`} label="Section description" type="textarea" defaultValue={subtitle || words.subtitle} inline>{(val) => <p className="mt-3 text-slate-600 dark:text-slate-400">{val}</p>}</EditableElement>}
          </div>
          {aside}
        </div>
        {children}
      </div>
    </section>
  );
}
