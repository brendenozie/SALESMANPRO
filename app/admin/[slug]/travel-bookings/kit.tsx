'use client';

import React, { useEffect } from 'react';

/** Small pieces shared by the bookings and departures screens. */
export const INPUT = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-white';
export const BUTTON = 'inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800';
export const PRIMARY = 'inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50';
export const DANGER = 'inline-flex items-center justify-center rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40';
export const PANEL = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';

export interface Abilities { manage: boolean; operate: boolean; takePayment: boolean; refund: boolean }
export type Team = Array<{ id: string; name: string }>;

export const money = (currency: string, n: number) => `${currency} ${Number(n || 0).toLocaleString('en-US')}`;
export const day = (value?: string | null) => (value ? new Date(value).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'No date');
export const moment = (value: string) => new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export async function api<T = any>(path: string, companyId: string, method = 'GET', body?: unknown): Promise<{ data: T; message?: string }> {
  const res = await fetch(`/api/admin/${path}${path.includes('?') ? '&' : '?'}companyId=${encodeURIComponent(companyId)}`, {
    method, credentials: 'include', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new Error(json?.message || 'That did not work. Please try again.');
  return json;
}

const TONES: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  CONFIRMED: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  COMPLETED: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  CANCELLED: 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200',
  NO_SHOW: 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-slate-100',
};
Object.assign(TONES, { OPEN: TONES.CONFIRMED, FULL: TONES.PENDING, CLOSED: TONES.NO_SHOW, IN_PROGRESS: TONES.COMPLETED });
export const STATUS_WORDS: Record<string, string> = {
  PENDING: 'To confirm', CONFIRMED: 'Confirmed', COMPLETED: 'Completed', CANCELLED: 'Cancelled', NO_SHOW: 'No-show',
  OPEN: 'Open', FULL: 'Full', CLOSED: 'Closed', IN_PROGRESS: 'On the road',
};
export const Badge = ({ status, label }: { status: string; label?: string }) => <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[status] || TONES.NO_SHOW}`}>{label || STATUS_WORDS[status] || status}</span>;

export const Field = ({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) => (
  <label className={`block ${wide ? 'sm:col-span-2' : ''}`}><span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>{children}</label>
);

/** A panel over the page. Escape and a click outside close it. */
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[1200] flex justify-end bg-black/50 print:static print:bg-white" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`h-full w-full overflow-y-auto bg-slate-50 p-5 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:p-6 ${wide ? 'max-w-3xl' : 'max-w-xl'}`}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <button type="button" onClick={onClose} className={`${BUTTON} print:hidden`}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}
