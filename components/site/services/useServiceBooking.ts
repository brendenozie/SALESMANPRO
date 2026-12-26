'use client';

import { useCallback, useEffect, useState } from 'react';
import { useStoreContext } from '@/contexts/StoreContext';
import { buildTenantUrl } from '@/lib/tenant/tenant-router';

export interface LiveSlot {
  startTime: string;
  endTime: string;
  available: boolean;
  remainingCapacity: number;
}

export interface ServiceQuote {
  serviceId: string;
  name: string;
  image: string | null;
  isAvailable: boolean;
  currency: string;
  price: number;
  subtotal: number;
  discount: number;
  /** What the business charges to come to the chosen area. Part of the total. */
  areaFee: number;
  daysToReady: number;
  tax: number;
  total: number;
  promoApplied: boolean;
  durationMinutes: number;
  turnaround: string | null;
  packages: { id: string; name: string; price: number; description: string; features: string[] }[];
  addons: { id: string; name: string; description?: string | null; price: number; durationMinutes: number }[];
  deliveryMethod: string | null;
  requiredClientInfo: string[];
  /** The basket, when several services were priced together. */
  items: { id: string; name: string; quantity: number; price: number }[];
  terms: {
    allowPayOnSite: boolean;
    approvalNeeded: boolean;
    openTime: string;
    closeTime: string;
    allowCustomerReschedule: boolean;
    allowCustomerCancel: boolean;
    changeCutoffHours: number;
    places: ('ON_SITE' | 'CUSTOMER_LOCATION' | 'REMOTE')[];
    areas: { name: string; fee: number }[];
    freeAreaFeeOver: number;
  };
}

/** The message an API sent, whichever of the response shapes it used. */
export function apiError(body: any, fallback: string): string {
  const found = [body?.error, body?.error?.message, body?.message].find((v) => typeof v === 'string' && v.trim());
  return found || fallback;
}

export function localDate(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const formatDay = (iso: string) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';

export const formatMoney = (value: number, currency = 'KES') =>
  `${currency} ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} hr` : '', m ? `${m} min` : ''].filter(Boolean).join(' ') || '0 min';
}

/** Links that work on the store's own domain, its subdomain and /site/[slug] alike. */
export function useStoreUrl() {
  const { storeFormData } = useStoreContext();
  const slug = storeFormData?.slug || '';
  return useCallback((path: string, query?: Record<string, any>) => buildTenantUrl({ slug, path, query }), [slug]);
}

/** Real openings from the booking engine. There is no made-up fallback: no answer means no slots. */
export function useLiveSlots(input: {
  companyId?: string;
  serviceId?: string;
  staffId?: string;
  date?: string;
  durationMinutes?: number;
  refreshKey?: number;
}) {
  const { companyId, serviceId, staffId, date, durationMinutes, refreshKey } = input;
  const [state, setState] = useState<{
    loading: boolean;
    error: string;
    closedReason: string;
    slots: LiveSlot[];
    staff: { id: string; name: string; jobTitle?: string }[];
  }>({ loading: true, error: '', closedReason: '', slots: [], staff: [] }); // Not loaded yet is not the same as nothing free.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!companyId || !date) return;
    const abort = new AbortController();
    setState((s) => ({ ...s, loading: true, error: '', closedReason: '' }));
    const params = new URLSearchParams({ companyId, date });
    if (serviceId) params.set('serviceId', serviceId);
    if (staffId) params.set('staffId', staffId);
    if (durationMinutes) params.set('duration', String(durationMinutes));
    fetch(`/api/services/availability?${params}`, { signal: abort.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.success) throw new Error(apiError(body, 'We could not load available times.'));
        setState((s) => ({
          loading: false,
          error: '',
          closedReason: body.closedReason || '',
          slots: (body.slots || []).filter((slot: LiveSlot) => slot.available),
          // Keep every name on offer after one is chosen, so the choice can be changed.
          staff: body.staffMembers?.length ? body.staffMembers : s.staff,
        }));
      })
      .catch((err) => {
        if (abort.signal.aborted) return;
        setState((s) => ({ ...s, loading: false, slots: [], error: err?.message || 'We could not load available times.' }));
      });
    return () => abort.abort();
  }, [companyId, serviceId, staffId, date, durationMinutes, refreshKey, attempt]);

  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

/** Price, packages, extras and terms for a service, worked out by the server. */
export function useServiceQuote(input: {
  companyId?: string;
  serviceId?: string;
  tierId?: string;
  addons?: string[];
  promoCode?: string;
  /** `id:quantity,...` */
  items?: string;
  area?: string;
}) {
  const { companyId, serviceId, tierId, promoCode, items, area } = input;
  const addons = (input.addons || []).join(',');
  const [state, setState] = useState<{ loading: boolean; error: string; quote: ServiceQuote | null }>({ loading: true, error: '', quote: null });

  useEffect(() => {
    if (!companyId || !serviceId) return;
    const abort = new AbortController();
    setState((s) => ({ ...s, loading: true, error: '' }));
    const params = new URLSearchParams({ companyId, serviceId });
    if (tierId) params.set('tierId', tierId);
    if (addons) params.set('addons', addons);
    if (promoCode) params.set('promoCode', promoCode);
    if (items) params.set('items', items);
    if (area) params.set('area', area);
    fetch(`/api/services/quote?${params}`, { signal: abort.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.success) throw new Error(apiError(body, 'We could not load this service.'));
        setState({ loading: false, error: '', quote: body.data });
      })
      .catch((err) => {
        if (!abort.signal.aborted) setState((s) => ({ ...s, loading: false, error: err?.message || 'We could not load this service.' }));
      });
    return () => abort.abort();
  }, [companyId, serviceId, tierId, addons, promoCode, items, area]);

  return state;
}

/** A basket in a link: `id:quantity,id:quantity`. */
export const readBasket = (text?: string | null): Record<string, number> =>
  Object.fromEntries((text || '').split(',').map((p) => p.split(':')).filter(([id]) => /^[0-9a-f]{24}$/i.test(id)).map(([id, n]) => [id, Math.min(99, Math.max(1, Math.floor(Number(n)) || 1))]));
export const writeBasket = (basket: Record<string, number>) => Object.entries(basket).filter(([, n]) => n > 0).map(([id, n]) => `${id}:${n}`).join(',');

/** One key per booking attempt, so sending it again finds the first booking instead of making another. */
export const newAttemptKey = () =>
  typeof globalThis.crypto?.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** True when the server clearly said no. After a time-out the booking may exist, so the same key must be used again. */
export const bookingRefused = (status: number, body: any) => Boolean(body) && ![408, 500, 504].includes(status);
export const UNSURE = 'This is taking longer than usual. Please press the button again. You will not be booked twice.';
