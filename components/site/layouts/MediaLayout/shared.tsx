'use client';

import React from 'react';
import useSWR from 'swr';
import { PlayIcon, LockClosedIcon, PhotoIcon, DocumentTextIcon, MicrophoneIcon, FilmIcon } from '@heroicons/react/24/solid';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/components/site/EditableElement';
import { useBlogHref } from '@/components/blog/useBlogHref';
import { sectionText } from '@/components/site/layouts/BlogLayout/body/components/sectionText';

/** What the media pages share: the store's items, how one is shown, and section headings. */

export interface MediaCardData {
  id: string;
  contentType: 'VIDEO' | 'PHOTO_ALBUM' | 'CONTENT' | 'BLOG' | 'PODCAST';
  title: string;
  description: string;
  thumbnailUrl: string;
  duration: number | null;
  category: string;
  isFeatured: boolean;
  isPremium: boolean;
  price: number;
  currency: string;
  views: number | null;
  publishedAt: string | Date;
  path: string;
}
export interface PublicSponsor {
  id: string;
  name: string;
  logoUrl: string | null;
  websiteUrl: string;
}

/** Wording older versions of the builder saved for this theme. It says nothing about the store, so the default is used instead. */
const TEMPLATE_TEXT = [
  /^Premium Media & Entertainment$/i,
  /^Authentic quality, curated selections/i,
  /^Find answers to common questions about our/i,
  /^Subscribe for exclusive updates, drops/i,
  /^Join Our VIP List$/i,
  /^(Shop Now|Explore Collection|Explore|Official Collection|Official Store)$/i,
  /^Experience exceptional quality and service/i,
];
export const mediaText = (value: unknown, fallback: string) =>
  TEMPLATE_TEXT.some((re) => re.test(String(value ?? '').trim())) ? fallback : sectionText(value, fallback);

export const useMediaHref = useBlogHref;

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not load this section');
  return res.json();
};

export function useMediaCatalogue(slug?: string) {
  const { data, isLoading, error } = useSWR(slug ? `/api/site/${encodeURIComponent(slug)}/media?limit=24` : null, fetcher, { revalidateOnFocus: false });
  return {
    items: (data?.data || []) as MediaCardData[],
    sponsors: (data?.sponsors || []) as PublicSponsor[],
    modules: data?.mediaProfile?.enabledModules as Record<string, boolean> | undefined,
    loading: isLoading,
    failed: Boolean(error),
  };
}

export const usePrimaryColor = () => {
  const { storeFormData } = useStoreContext() || {};
  return (storeFormData as any)?.themeSettings?.primaryColor || '#4f46e5';
};

const KIND = {
  VIDEO: { label: 'Video', action: 'Watch', Icon: FilmIcon },
  CONTENT: { label: 'Feature', action: 'Open', Icon: FilmIcon },
  PHOTO_ALBUM: { label: 'Gallery', action: 'View', Icon: PhotoIcon },
  BLOG: { label: 'Article', action: 'Read', Icon: DocumentTextIcon },
  PODCAST: { label: 'Podcast', action: 'Listen', Icon: MicrophoneIcon },
} as const;
export const kindOf = (type: string) => KIND[type as keyof typeof KIND] || KIND.CONTENT;

export function formatDuration(seconds?: number | null) {
  if (!seconds || seconds < 1) return '';
  const s = Math.round(seconds);
  const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** Dates read the same on the server and in the browser. */
export const formatDate = (value: string | Date) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const formatPrice = (currency: string, price: number) => `${currency} ${price.toLocaleString('en-US')}`;

export function MediaCard({ item, href }: { item: MediaCardData; href: string }) {
  const kind = kindOf(item.contentType);
  const plays = item.contentType === 'VIDEO' || item.contentType === 'PODCAST';
  return (
    <a
      href={href}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="relative aspect-video overflow-hidden bg-slate-100 dark:bg-slate-800">
        {item.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-400 dark:text-slate-600">
            <kind.Icon className="h-12 w-12" aria-hidden="true" />
          </div>
        )}
        {plays && (
          <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <span className="rounded-full bg-black/60 p-3 text-white transition-transform group-hover:scale-110">
              <PlayIcon className="h-6 w-6" />
            </span>
          </span>
        )}
        {item.duration ? (
          <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs font-medium text-white">{formatDuration(item.duration)}</span>
        ) : null}
        {item.isPremium && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded bg-amber-400 px-2 py-0.5 text-xs font-semibold text-slate-900">
            <LockClosedIcon className="h-3 w-3" aria-hidden="true" />
            {formatPrice(item.currency, item.price)}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {kind.label} · {formatDate(item.publishedAt)}
          {item.views ? ` · ${item.views.toLocaleString('en-US')} views` : ''}
        </p>
        <h3 className="mt-1 line-clamp-2 font-semibold text-slate-900 dark:text-white">{item.title}</h3>
        {item.description && <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{item.description}</p>}
      </div>
    </a>
  );
}

/** Shown only inside the website builder, where an empty section would otherwise be impossible to find. */
export function sampleItems(contentType: MediaCardData['contentType'], count: number): MediaCardData[] {
  return Array.from({ length: count }, (_, n) => ({
    id: `sample-${contentType}-${n}`,
    contentType,
    title: `Sample ${kindOf(contentType).label.toLowerCase()} ${n + 1}. What you publish appears here`,
    description: '',
    thumbnailUrl: '',
    duration: null,
    category: 'Sample',
    isFeatured: false,
    isPremium: false,
    price: 0,
    currency: 'KES',
    views: null,
    publishedAt: '2026-01-01T00:00:00Z',
    path: '/media/products',
  }));
}

/** Text the builder's section panel may set. Clicking the text in the builder edits it too. */
export interface SectionTextProps {
  title?: string;
  subtitle?: string;
}

export function SectionHeading({
  id,
  component,
  title,
  subtitle,
  defaults,
  action,
}: SectionTextProps & {
  id: string;
  component: string;
  defaults: { title: string; subtitle: string };
  action?: { label: string; href: string };
}) {
  const heading = mediaText(title, defaults.title);
  const intro = mediaText(subtitle, defaults.subtitle);
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <EditableElement targetId={`home.${id}.title`} componentKey={component} elementKey="title" label="Section title" defaultValue={heading}>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">{heading}</h2>
        </EditableElement>
        <EditableElement targetId={`home.${id}.subtitle`} componentKey={component} elementKey="subtitle" label="Section text" type="textarea" defaultValue={intro}>
          <p className="mt-2 text-slate-600 dark:text-slate-400">{intro}</p>
        </EditableElement>
      </div>
      {action && (
        <a href={action.href} className="shrink-0 text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
          {action.label} →
        </a>
      )}
    </div>
  );
}

export function SectionShell({ tinted, children }: { tinted?: boolean; children: React.ReactNode }) {
  return (
    <section className={tinted ? 'bg-slate-50 dark:bg-slate-900/40' : 'bg-white dark:bg-slate-950'}>
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">{children}</div>
    </section>
  );
}
