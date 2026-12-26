'use client';

import React from 'react';
import { EditableElement, useEditableContent } from '@/components/website-builder/EditableElement';
import { accentClass, accentStyle } from '@/components/site/services/accent';
import { sectionText, useBookingSite } from '@/components/site/services/useBookingSite';
import { HUB_COPY, withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';

/** The booking hub's own look: neutral paper, a dotted grid, rounded tickets and one brand colour. */
export const WRAP = 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8';
export const PAGE = 'bg-neutral-50 text-neutral-950 dark:bg-neutral-950 dark:text-white';
export const MUTED = 'text-neutral-600 dark:text-neutral-400';
export const LINE = 'border-neutral-200 dark:border-neutral-800';
export const CARD = `rounded-3xl border bg-white dark:bg-neutral-900 ${LINE}`;
export const SOLID = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[color:var(--btn)] px-6 py-3.5 text-base font-bold text-[color:var(--ink)] shadow-sm transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50';
export const FIELD = `w-full rounded-xl border bg-white px-4 py-3 text-base outline-none focus:border-[color:var(--accent)] dark:bg-neutral-950 ${LINE}`;

export const useTheme = () => {
  const { look } = useBookingSite();
  return { className: accentClass, style: accentStyle(look.primary) };
};

/** The end of a heading in the brand colour. */
export function Coloured({ text, words = 1 }: { text: string; words?: number }) {
  const all = String(text || '').trim().split(/\s+/);
  const tail = all.length > words ? all.splice(-words).join(' ') : '';
  return <>{all.join(' ')} {tail && <span className="text-[color:var(--accent-lg)]">{tail}</span>}</>;
}

export function Heading({ name, second = 'description', label, sectionContent: raw, words, center, className = '' }: { name: keyof typeof HUB_COPY; second?: string; label: string; sectionContent?: any; words?: number; center?: boolean; className?: string }) {
  const { isEditorMode, isPreviewMode } = useEditableContent();
  const content = withoutOldSamples(raw);
  const copy = HUB_COPY[name] as Record<string, string>;
  const at = `bookings.home.${name}`;
  return (
    <div className={`max-w-3xl ${center ? 'mx-auto text-center' : ''} ${className}`}>
      <EditableElement targetId={`${at}.badge`} label="Small Heading" defaultValue={content?.badge || label}>
        {(v) => (v || (isEditorMode && !isPreviewMode) ? <p className={`mb-4 inline-flex items-center gap-2 rounded-full border border-current/20 px-4 py-1.5 text-sm font-bold text-[color:var(--accent)]`}><span aria-hidden className="h-2 w-2 rounded-full bg-[color:var(--brand)]" />{v || 'Small heading (optional)'}</p> : null)}
      </EditableElement>
      <EditableElement targetId={`${at}.title`} label="Section Title" defaultValue={sectionText(content, 'title', undefined, '', copy.title)}>
        {(v) => <h2 className="text-balance text-4xl font-black leading-[1.1] tracking-tight sm:text-5xl"><Coloured text={v} words={words} /></h2>}
      </EditableElement>
      <EditableElement targetId={`${at}.${second}`} label="Section Text" type="textarea" defaultValue={sectionText(content, second, undefined, '', copy[second] || '')}>
        {(v) => (v ? <p className="mt-4 text-lg leading-relaxed opacity-75">{v}</p> : null)}
      </EditableElement>
    </div>
  );
}

/** A photo, or the first letter of the service on the brand colour. */
export function Picture({ src, name, className = '' }: { src?: string | null; name: string; className?: string }) {
  return src ? <img src={src} alt="" loading="lazy" className={`object-cover ${className}`} /> : <span aria-hidden className={`flex items-center justify-center bg-[color:var(--btn)] font-black text-[color:var(--ink)] ${className}`}>{name.charAt(0).toUpperCase()}</span>;
}
