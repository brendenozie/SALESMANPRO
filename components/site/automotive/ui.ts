/**
 * components/site/automotive/ui.ts
 *
 * Looks and helpers shared by the dealership pages of both themes. Each theme's layout sets the colours
 * (--accent, --accent-ink, --accent-text) and the height of its fixed header (--auto-top).
 */
export const FIELD = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)] dark:border-slate-700 dark:bg-slate-950 dark:text-white';
export const LABEL = 'text-sm font-medium text-slate-700 dark:text-slate-300';
export const PRIMARY = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[color:var(--accent)] px-5 py-3 text-sm font-bold text-[color:var(--accent-ink)] transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-offset-slate-950';
export const SECONDARY = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-900 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800';
export const ERROR = 'rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200';
export const CARD = 'rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
export const PAGE = 'min-h-screen bg-slate-50 pt-[var(--auto-top)] text-slate-900 dark:bg-slate-950 dark:text-white';
export const WIDTH = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';

export const listingsUrl = (query: Record<string, string | number | undefined | null> = {}) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && String(v).trim() !== '') q.set(k, String(v));
  const text = q.toString();
  return `/automotive/listings${text ? `?${text}` : ''}`;
};

export const formatPrice = (amount: number | null | undefined, currency = 'KES') => (amount ? `${currency} ${Math.round(amount).toLocaleString('en-US')}` : 'Price on request');

export async function send(url: string, body: unknown) {
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('You seem to be offline. Check your connection and try again.');
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.success === false) throw new Error(json?.message || 'That did not go through. Please try again.');
  return json as { data: any; message?: string };
}

/** A number for wa.me, or null when the dealership has none. Local Kenyan numbers get their country code. */
export function whatsappUrl(phone: string | null | undefined, text: string) {
  const digits = String(phone || '').replace(/\D/g, '').replace(/^0(?=[17]\d{8}$)/, '254');
  return digits.length >= 9 ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;
}
