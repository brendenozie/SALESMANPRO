'use client';

import React from 'react';
import { EditableElement } from '@/contexts/EditableContentContext';
import { sectionText } from '@/components/site/layouts/BlogLayout/body/components/sectionText';

/** What the sections of this theme share: headings the builder can edit, spacing, and hints for empty sections. */
export { useStoreHref, useGym, useGymColours, formatMoney, formatDate, PRIMARY, SECONDARY, MUTED, type GymData } from '@/components/site/fitness/ui';

/** Titles the website builder used to give this theme. They promise things a gym may not have, so the default is shown instead. */
const TEMPLATE_TEXT = [/^Get a Free 7-Day Workout Guide$/i, /^Download Our Member App$/i, /^Virtual Facility Tour$/i, /^Certified Personal Trainers$/i];
export const gymText = (value: unknown, fallback: string) => (TEMPLATE_TEXT.some((re) => re.test(String(value ?? '').trim())) ? fallback : sectionText(value, fallback));

export interface SectionProps {
  /** Set in the website builder's section panel. Clicking the text in the builder edits it too. */
  title?: string;
  subtitle?: string;
}

export function SectionHeading({ id, title, subtitle, defaults, children }: SectionProps & {
  /** The section's part of the editing address, for example "classes". */
  id: string;
  defaults: { title: string; subtitle?: string };
  children?: React.ReactNode;
}) {
  const heading = gymText(title, defaults.title);
  return (
    <div className="mb-12 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        <EditableElement targetId={`fitness.home.${id}.title`} label="Section title" defaultValue={heading}>
          {(val) => <h2 className="text-4xl font-black uppercase italic leading-[0.95] tracking-tighter text-neutral-900 dark:text-white sm:text-6xl">{val}</h2>}
        </EditableElement>
        <EditableElement targetId={`fitness.home.${id}.description`} label="Section text" type="textarea" defaultValue={gymText(subtitle, defaults.subtitle || '')}>
          {(val) => (val ? <p className="mt-4 max-w-2xl text-lg text-neutral-600 dark:text-neutral-300">{val}</p> : null)}
        </EditableElement>
      </div>
      {children}
    </div>
  );
}

export function SectionShell({ id, tinted, children }: { id?: string; tinted?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-24 px-4 py-20 text-neutral-900 dark:text-white sm:px-6 sm:py-24 ${tinted ? 'bg-neutral-100 dark:bg-neutral-900' : 'bg-white dark:bg-neutral-950'}`}>
      <div className="mx-auto max-w-7xl">{children}</div>
    </section>
  );
}

/** Shown in the website builder only, so an empty section can still be found and edited. */
export function EmptyInEditor({ children }: { children: React.ReactNode }) {
  return <p className="rounded-3xl border-2 border-dashed border-neutral-300 p-10 text-center text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">{children}</p>;
}
