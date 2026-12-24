'use client';

/** Shared by the gym's pages and sections, whichever theme shows them. */
import React, { useCallback, useEffect, useRef } from 'react';
import useSWR from 'swr';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { useStoreContext } from '@/contexts/StoreContext';
import { useBlogHref } from '@/components/blog/useBlogHref';
import type { GymHome } from '@/lib/fitness/publicFitness';

export const FIELD = 'w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-white dark:focus:ring-white/20';
export const LABEL = 'mb-1 block text-sm font-semibold text-neutral-700 dark:text-neutral-200';
export const PRIMARY = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--gym)] px-6 py-3 font-bold text-[color:var(--gym-ink)] transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gym)] disabled:cursor-not-allowed disabled:opacity-60';
export const SECONDARY = 'inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-300 px-6 py-3 font-bold text-neutral-900 transition hover:bg-neutral-100 disabled:opacity-60 dark:border-neutral-700 dark:text-white dark:hover:bg-neutral-800';
export const CARD = 'rounded-3xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900 sm:p-8';
export const ERROR = 'rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300';
export const MUTED = 'text-neutral-600 dark:text-neutral-300';

/** Black or white, whichever can be read on the store's own colour. */
export function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const full = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.25 ? '#0a0a0a' : '#ffffff';
}
export function useGymColours(): React.CSSProperties {
  const colour = (useStoreContext()?.storeFormData as any)?.themeSettings?.primaryColor || '#f97316';
  return { '--gym': colour, '--gym-ink': inkOn(colour) } as React.CSSProperties;
}

/** Links that work on the store's own address, in previews under /site/[slug], and inside the website builder. */
export function useStoreHref(slug?: string) {
  const href = useBlogHref(slug);
  const { buildUrl, isEditorMode } = useEditableContent();
  return useCallback((path: string) => (isEditorMode ? buildUrl(path) : href(path)), [isEditorMode, buildUrl, href]);
}

export type GymData = GymHome & { methods: { card: boolean; mpesa: boolean } };
export function useGym(slug?: string) {
  const { data, isLoading, error, mutate } = useSWR(
    slug ? `/api/site/${encodeURIComponent(slug)}/fitness/home` : null,
    (url: string) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not load the gym')))),
    { revalidateOnFocus: false },
  );
  return { gym: (data?.data || null) as GymData | null, loading: isLoading, failed: Boolean(error), refresh: mutate };
}

/** Calls one of the gym's APIs and gives back its answer, or an error worth showing. */
export async function send<T = any>(url: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, body === undefined ? { method } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('We could not reach the server. Check your connection and try again.');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw Object.assign(new Error(json?.message || 'Something went wrong. Please try again.'), { status: res.status });
  return json;
}

export const formatMoney = (currency: string | null | undefined, amount: number) => `${currency || 'KES'} ${Number(amount || 0).toLocaleString('en-US')}`;
const ZONE = 'Africa/Nairobi';
export const formatDay = (value: string | Date) => new Date(value).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: ZONE });
export const formatDate = (value: string | Date) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONE });
export const formatTime = (value: string | Date) => new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: ZONE });
export function planLength(p: { durationDays: number; credits?: number | null }) {
  const days = p.durationDays;
  const length = days === 1 ? '1 day' : days % 365 === 0 ? (days === 365 ? 'year' : `${days / 365} years`) : days >= 28 && days <= 31 ? 'month' : days % 30 === 0 ? `${days / 30} months` : days % 7 === 0 ? (days === 7 ? 'week' : `${days / 7} weeks`) : `${days} days`;
  return p.credits ? `${p.credits} classes, valid ${length === 'month' ? '1 month' : length}` : `per ${length}`;
}

export function goToSignIn(kind: 'signin' | 'signup' = 'signin') {
  const local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  const target = new URL(local ? `/${kind}` : `https://auth.salesmanpro.store/${kind}`, window.location.origin);
  target.searchParams.set('callbackUrl', window.location.href);
  window.location.href = target.toString();
}

/** A dialog that holds the keyboard while it is open and gives it back afterwards. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close.current();
      if (e.key !== 'Tab' || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea')].filter((el) => el.offsetParent);
      if (!items.length) return;
      const [first, last] = [items[0], items[items.length - 1]];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = scroll; before?.focus?.(); };
  }, []);
  const colours = useGymColours();
  return (
    <div style={colours} className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 text-neutral-900 shadow-2xl outline-none dark:bg-neutral-900 dark:text-white sm:rounded-3xl sm:p-8">
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-2xl font-black tracking-tight">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"><XMarkIcon className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
