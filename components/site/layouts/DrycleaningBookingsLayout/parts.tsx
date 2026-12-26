'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';
import { MinusIcon, PlusIcon, SparklesIcon } from '@heroicons/react/24/outline';
import { EditableElement, useEditableContent } from '@/components/website-builder/EditableElement';
import { accentClass, accentStyle } from '@/components/site/services/accent';
import { sectionText, useBookingSite, type SiteService } from '@/components/site/services/useBookingSite';
import { DRY_COPY, withoutOldSamples } from '@/lib/website-builder/registry/booking-copy';

/** The dry cleaner's own look: cool slate, soft white cards, one fresh colour and a serif italic word. */
export const WRAP = 'mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10';
export const PLAIN = 'bg-white text-slate-900 dark:bg-[#070a12] dark:text-white';
export const TINT = 'bg-slate-50 text-slate-900 dark:bg-[#0a0e18] dark:text-white';
export const LABEL = 'text-xs font-extrabold uppercase tracking-[0.2em] text-[color:var(--accent)]';
export const MUTED = 'text-slate-600 dark:text-slate-300';
export const LINE = 'border-slate-200 dark:border-slate-800';
export const CARD = `rounded-3xl border bg-white dark:bg-[#0e1420] ${LINE}`;
export const SOLID = 'inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[color:var(--btn)] px-7 py-4 text-base font-bold text-[color:var(--ink)] shadow-lg shadow-slate-900/10 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50';
export const FIELD = `w-full rounded-xl border bg-slate-50 px-4 py-3.5 text-base outline-none focus:border-[color:var(--accent)] dark:bg-slate-900 ${LINE}`;

export const useTheme = () => {
  const { look } = useBookingSite();
  return { className: accentClass, style: accentStyle(look.primary) };
};

/** The last words of a heading in the serif italic: "What we *clean*". */
export function Accented({ text, words = 1 }: { text: string; words?: number }) {
  const all = String(text || '').trim().split(/\s+/);
  const tail = all.length > words ? all.splice(-words).join(' ') : '';
  return <>{all.join(' ')} {tail && <span className="font-serif font-normal italic text-[color:var(--accent-lg)]">{tail}</span>}</>;
}

export function Heading({ name, second = 'description', label, sectionContent: raw, words, center }: { name: keyof typeof DRY_COPY; second?: string; label: string; sectionContent?: any; words?: number; center?: boolean }) {
  const { isEditorMode, isPreviewMode } = useEditableContent();
  const content = withoutOldSamples(raw);
  const copy = DRY_COPY[name] as Record<string, string>;
  const at = `drycleaning.home.${name}`;
  return (
    <div className={`max-w-2xl ${center ? 'mx-auto text-center' : ''}`}>
      <EditableElement targetId={`${at}.badge`} label="Small Heading" defaultValue={content?.badge || label}>
        {(v) => (v || (isEditorMode && !isPreviewMode) ? <p className={`mb-4 flex items-center gap-3 ${center ? 'justify-center' : ''} ${LABEL}`}><span aria-hidden className="h-0.5 w-8 rounded-full bg-[color:var(--brand)]" />{v || 'Small heading (optional)'}</p> : null)}
      </EditableElement>
      <EditableElement targetId={`${at}.title`} label="Section Title" defaultValue={sectionText(content, 'title', undefined, '', copy.title)}>
        {(v) => <h2 className="text-balance text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl"><Accented text={v} words={words} /></h2>}
      </EditableElement>
      <EditableElement targetId={`${at}.${second}`} label="Section Text" type="textarea" defaultValue={sectionText(content, second, undefined, '', copy[second] || '')}>
        {(v) => (v ? <p className={`mt-5 text-lg leading-relaxed ${MUTED}`}>{v}</p> : null)}
      </EditableElement>
    </div>
  );
}

/** "2 days" is how long until the clothes are ready, not how long somebody waits at the counter. */
export const readyIn = (duration: string) => (/day|week/i.test(duration) ? `Ready in ${duration}` : /hour|hr/i.test(duration) ? `Ready in ${duration}` : duration);

interface Order {
  basket: Record<string, number>;
  set: (id: string, quantity: number) => void;
  lines: { service: SiteService; quantity: number }[];
  count: number;
  total: number;
  collect: boolean;
  setCollect: (v: boolean) => void;
}
const OrderContext = createContext<Order | null>(null);

/** The order a visitor is putting together. The hero card, the price list and the order bar all show the same one. */
export function OrderProvider({ listings, children }: { listings?: any[] | null; children: React.ReactNode }) {
  const { services } = useBookingSite(listings);
  const [basket, setBasket] = useState<Record<string, number>>({});
  const [collect, setCollect] = useState<boolean | null>(null);
  const { info } = useBookingSite();
  const canCollect = info.terms.places.includes('CUSTOMER_LOCATION');
  const mustCollect = canCollect && !info.terms.places.includes('ON_SITE');
  const value = useMemo<Order>(() => {
    const lines = services.filter((s) => s.open && basket[s.id]).map((service) => ({ service, quantity: basket[service.id] }));
    return {
      basket,
      set: (id, n) => setBasket((b) => { const next = { ...b, [id]: Math.min(99, Math.max(0, n)) }; if (!next[id]) delete next[id]; return next; }),
      lines,
      count: lines.reduce((n, l) => n + l.quantity, 0),
      total: lines.reduce((n, l) => n + l.quantity * l.service.price, 0),
      collect: mustCollect || (canCollect && (collect ?? true)),
      setCollect,
    };
  }, [basket, services, collect, canCollect, mustCollect]);
  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>;
}
export const useOrder = () => useContext(OrderContext) as Order;

export function Stepper({ service, compact = false }: { service: SiteService; compact?: boolean }) {
  const { basket, set } = useOrder();
  const n = basket[service.id] || 0;
  if (!service.open) return <span className={`text-sm ${MUTED}`}>Not available now</span>;
  const round = `flex items-center justify-center rounded-full transition active:scale-95 ${compact ? 'h-10 w-10' : 'h-11 w-11'}`;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {n > 0 && (
        <>
          <button type="button" onClick={() => set(service.id, n - 1)} aria-label={`One less ${service.name}`} className={`${round} border ${LINE}`}><MinusIcon className="h-4 w-4 stroke-[2.5]" /></button>
          <span className="w-7 text-center font-extrabold tabular-nums" aria-live="polite">{n}</span>
        </>
      )}
      <button type="button" onClick={() => set(service.id, n + 1)} aria-label={n ? `One more ${service.name}` : `Add ${service.name}`} className={`${round} bg-[color:var(--btn)] text-[color:var(--ink)]`}><PlusIcon className="h-4 w-4 stroke-[2.5]" /></button>
    </span>
  );
}

/** A photo, or a calm panel when the business has not added one. */
export function Photo({ src, className = '' }: { src?: string | null; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-slate-100 dark:bg-slate-900 ${className}`}>
      {src ? <img src={src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" /> : <SparklesIcon aria-hidden className="absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 text-[color:var(--accent)] opacity-40" />}
    </div>
  );
}
