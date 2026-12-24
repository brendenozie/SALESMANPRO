'use client';

import React, { useCallback } from 'react';
import useSWR from 'swr';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import { useBlogHref } from '@/components/blog/useBlogHref';
import { sectionText } from '@/components/site/layouts/BlogLayout/body/components/sectionText';

/** Titles the website builder used to give this theme. They promise things a store may not have, so the default is shown instead. */
const TEMPLATE_TEXT = [/^Sign Up for Secret Flight/i, /^Carry Your Trip Itinerary/i, /^360. Destination Tours$/i, /^Top Destinations This Month$/i];
export const travelText = (value: unknown, fallback: string) => (TEMPLATE_TEXT.some((re) => re.test(String(value ?? '').trim())) ? fallback : sectionText(value, fallback));
import type { PublicPackage } from '@/lib/travel/publicTravel';

/** What the travel sections share: the store's own records, links, prices and headings. */

export type TravelPackage = PublicPackage & Record<string, any>;
export interface TravelHome {
  packages: TravelPackage[];
  categories: string[];
  destinations: Array<{ id: string; name: string; country: string; slug: string; image: string; packages: number }>;
  videos: Array<{ id: string; title: string; location: string | null; duration: number | null; category: string | null; videoUrl: string; thumbnail: string | null }>;
}

/** Links that work on the store's own address, in previews under /site/[slug], and inside the website builder. */
export function useStoreHref(slug?: string) {
  const href = useBlogHref(slug);
  const { buildUrl, isEditorMode } = useEditableContent();
  return useCallback((path: string) => (isEditorMode ? buildUrl(path) : href(path)), [isEditorMode, buildUrl, href]);
}

export function useTravelHome(slug?: string) {
  const { data, isLoading } = useSWR(
    slug ? `/api/site/${encodeURIComponent(slug)}/travel/packages?home=1` : null,
    (url: string) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not load trips')))),
    { revalidateOnFocus: false },
  );
  return { home: (data?.data || null) as TravelHome | null, loading: isLoading };
}

export const formatMoney = (currency: string | null | undefined, amount: number) => `${currency || 'KES'} ${Number(amount || 0).toLocaleString('en-US')}`;
/** Travel dates are days without a time zone, so they read the same everywhere. */
export const formatDay = (value: string | Date) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export interface SectionProps {
  /** Set in the website builder's section panel. Clicking the text in the builder edits it too. */
  title?: string;
  subtitle?: string;
}

export function SectionHeading({ id, title, subtitle, defaults, centered, children }: SectionProps & {
  /** The section's part of the editing address, for example "listings". */
  id: string;
  defaults: { badge: string; title: string; subtitle?: string };
  centered?: boolean;
  children?: React.ReactNode;
}) {
  const heading = travelText(title, defaults.title);
  const intro = travelText(subtitle, defaults.subtitle || '');
  return (
    <div className={`mb-12 flex flex-col gap-6 ${centered ? 'mx-auto max-w-3xl items-center text-center' : 'md:flex-row md:items-end md:justify-between'}`}>
      <div className="max-w-2xl">
        <EditableElement targetId={`travel.home.${id}.badge`} label="Section badge" defaultValue={defaults.badge} inline>
          {(val) => <span className="mb-2 block text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">{val}</span>}
        </EditableElement>
        <EditableElement targetId={`travel.home.${id}.title`} label="Section title" defaultValue={heading}>
          {(val) => <h2 className="font-serif text-3xl font-bold leading-tight text-slate-900 dark:text-white sm:text-4xl md:text-5xl">{val}</h2>}
        </EditableElement>
        {intro && (
          <EditableElement targetId={`travel.home.${id}.description`} label="Section text" type="textarea" defaultValue={intro}>
            {(val) => <p className="mt-4 text-lg leading-relaxed text-slate-600 dark:text-slate-300">{val}</p>}
          </EditableElement>
        )}
      </div>
      {children}
    </div>
  );
}

export function SectionShell({ id, tinted, children }: { id?: string; tinted?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-20 px-4 py-20 sm:px-6 ${tinted ? 'bg-slate-50 dark:bg-slate-900' : 'bg-white dark:bg-slate-950'}`}>
      <div className="mx-auto max-w-7xl">{children}</div>
    </section>
  );
}

/** Shown in the website builder only, so an empty section can still be found and edited. */
export function EmptyInEditor({ children }: { children: React.ReactNode }) {
  return <p className="rounded-3xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-500 dark:border-slate-700 dark:text-slate-400">{children}</p>;
}
