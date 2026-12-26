'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { inkOn } from './accent';
import { XMarkIcon } from '@heroicons/react/24/outline';
import type { BookingSiteInfo } from '@/lib/services/bookingSite';

/** Small pieces both booking themes use. They carry no style of their own beyond what is passed in. */

export interface Place { label: string; address: string; phone: string; email: string }

/** Where the business is. Only what it has saved: there is no made-up address. */
export function placesOf(store: any): Place[] {
  const list = Array.isArray(store?.addresses) && store.addresses.length ? store.addresses : [{ address: store?.address }];
  return list
    .map((a: any) => ({ label: a?.label || '', address: a?.address || '', phone: a?.contactPhone || a?.phone || store?.contactPhone || '', email: a?.contactEmail || store?.contactEmail || '' }))
    .filter((p: Place) => p.address || p.phone || p.email)
    .slice(0, 3);
}

export const mapsUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
export const mapsEmbed = (address: string) => `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`;

export function whatsAppUrl(phone?: string | null, text = ''): string | null {
  const digits = String(phone || '').replace(/\D/g, '').replace(/^0(?=[17]\d{8}$)/, '254');
  return digits.length >= 9 ? `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}` : null;
}

export function socialsOf(store: any): { name: string; url: string }[] {
  return (Array.isArray(store?.socialLinks) ? store.socialLinks : [])
    .map((s: any) => ({ name: String(s?.channel || s?.platform || ''), url: String(s?.url || '') }))
    .filter((s: any) => s.name && /^https?:\/\//.test(s.url))
    .map((s: any) => ({ ...s, name: s.name.charAt(0).toUpperCase() + s.name.slice(1).toLowerCase() }));
}

/** The booking engine's own opening hours, with today marked. */
export function OpeningHours({ info, className = '' }: { info: BookingSiteInfo; className?: string }) {
  if (!info.hours.length) return null;
  const week = [1, 2, 3, 4, 5, 6, 0].map((i) => ({ i, ...info.hours[i] }));
  return (
    <dl className={`space-y-1.5 text-sm ${className}`}>
      {week.map((d) => (
        <div key={d.day} className={`flex justify-between gap-6 ${d.i === info.today ? 'font-semibold' : 'opacity-80'}`}>
          <dt>{d.day}{d.i === info.today ? ' (today)' : ''}</dt>
          <dd className="tabular-nums">{d.open ? `${d.open} to ${d.close}` : 'Closed'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Stars({ value, className = 'h-4 w-4' }: { value: number; className?: string }) {
  return (
    <span className="inline-flex text-amber-500" role="img" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 20 20" className={className} fill="currentColor" opacity={n <= Math.round(value) ? 1 : 0.25} aria-hidden>
          <path d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L1.6 7.7l5.8-.8z" />
        </svg>
      ))}
    </span>
  );
}

/** Newsletter sign-up that is really saved. */
export function FooterSignup({ slug, inputClass, buttonClass, color }: { slug: string; inputClass: string; buttonClass: string; color: string }) {
  const [email, setEmail] = useState('');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/newsletter/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, consentSource: 'booking_site_footer' }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error((typeof body?.error === 'string' && body.error) || 'That did not work. Please try again.');
      setEmail('');
      setNote({ ok: true, text: 'Thank you. You are on the list.' });
    } catch (err: any) {
      setNote({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={send} className="space-y-2.5">
      <label className="block">
        <span className="sr-only">Email address</span>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" autoComplete="email" className={inputClass} />
      </label>
      <button type="submit" disabled={busy} className={buttonClass} style={{ backgroundColor: color, color: inkOn(color) }}>{busy ? 'Sending…' : 'Sign up'}</button>
      {note && <p role="status" className={`text-sm ${note.ok ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>{note.text}</p>}
    </form>
  );
}

/** A dialog that closes with Escape or a click outside, and gives the focus back. */
export function Dialog({ label, onClose, className, children, side = false, style }: { label: string; onClose: () => void; className: string; children: React.ReactNode; /** A drawer on the right instead of a box in the middle. */ side?: boolean; style?: React.CSSProperties }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !box.current) return;
      const stops = [...box.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea')].filter((el) => el.offsetParent !== null);
      if (!stops.length) return;
      const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === edge || document.activeElement === box.current && e.shiftKey) {
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      document.body.style.overflow = scroll;
      before?.focus?.();
    };
  }, []);
  // On the page itself, so no section, header or floating button can cover it.
  return createPortal(
    <div className={`fixed inset-0 z-[900] flex bg-black/60 ${side ? 'justify-end' : 'items-end justify-center sm:items-center sm:p-6'}`} style={style} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className={`relative w-full overflow-y-auto outline-none ${side ? 'h-[100dvh]' : 'max-h-[92dvh]'} ${className}`}>
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-10 rounded-full bg-white/90 p-2 text-gray-800 shadow-sm dark:bg-gray-800/90 dark:text-gray-100">
          <XMarkIcon className="h-5 w-5" />
        </button>
        {children}
      </div>
    </div>,
    document.body
  );
}

/** Moves through slides on its own, unless someone is editing or prefers less motion. */
export function useSlides(count: number, paused: boolean): [number, (i: number) => void] {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (count < 2 || paused || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % count), 7000);
    return () => clearInterval(t);
  }, [count, paused, index]);
  return [count ? index % count : 0, setIndex];
}

export interface Quote { id: string; quote: string; name: string; note: string; rating: number | null; image?: string; own?: number }

/** Reviews customers left after a completed booking, then quotes the business added itself. Never samples. */
export function quotesOf(reviews: any[], testimonials?: any[] | null): Quote[] {
  return [
    ...reviews.map((r) => ({ id: r.id, quote: r.comment, name: r.name, note: r.service ? `Booked ${r.service}` : 'Verified booking', rating: r.rating })),
    ...(testimonials || []).map((t: any, i: number) => ({ id: t.id || `t${i}`, own: i, quote: t.quote || t.content || '', name: t.authorName || t.author?.name || (typeof t.author === 'string' ? t.author : '') || 'Client', note: t.authorTitle || '', rating: t.rating ?? null, image: t.avatarUrl })),
  ].filter((q) => q.quote);
}

/** Slides for a hero: what was published in the builder, otherwise the business's own. */
export function heroSlidesOf(input: { heroSlides?: any[] | null; own?: any[] | null; sectionContent?: any }): any[] {
  const published = Array.isArray(input.sectionContent?.slides) && input.sectionContent.slides.length > 0;
  const list = (published ? input.heroSlides : input.own?.length ? input.own : input.sectionContent ? [] : input.heroSlides) || [];
  // The builder seeds a photo of a clothes shop when a business has none.
  const photo = (u?: string) => (u && !u.includes('photo-1441986300917') ? u : '');
  return list
    .filter(Boolean)
    .map((s: any) => ({ ...s, imageUrl: photo(s.imageUrl), productImageUrl: photo(s.productImageUrl) }))
    .filter((s: any) => s.headline || s.title || s.imageUrl || s.productImageUrl);
}
/** Seeded by the builder for shops. It says nothing about appointments. */
export const shopBadge = (text?: string | null) => (!text || /official collection/i.test(text) ? '' : text);
