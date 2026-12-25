'use client';

import { useEffect, useMemo, useState } from 'react';
import { useStoreContext } from '@/contexts/StoreContext';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { useStoreUrl } from '@/components/site/services/useServiceBooking';

export interface LogisticsInfo {
  currency: string;
  services: Array<{ id: string; name: string; description: string; timing: string; moving: boolean }>;
  zones: Array<{ id: string; name: string; areas: string[]; fee: number | null; timing: string }>;
  rates: { baseFee: number; includedKm: number; perKmRate: number; includedKg: number; perKgRate: number; taxPercent: number };
  payment: { onDelivery: boolean; online: Array<'MPESA' | 'PAYSTACK'> };
}

const loaded = new Map<string, Promise<LogisticsInfo | null>>();

/** What this business offers, from Services and rates in its admin. Undefined while loading, null when unavailable. */
export function useLogisticsInfo(): LogisticsInfo | null | undefined {
  const { storeFormData } = useStoreContext();
  const slug = (storeFormData as any)?.slug || '';
  const [info, setInfo] = useState<LogisticsInfo | null | undefined>(undefined);
  useEffect(() => {
    if (!slug) return;
    let current = true;
    if (!loaded.has(slug)) {
      loaded.set(slug, fetch(`/api/site/${encodeURIComponent(slug)}/logistics-info`).then((r) => r.json()).then((j) => {
        if (j?.success) return j as LogisticsInfo;
        loaded.delete(slug);
        return null;
      }).catch(() => { loaded.delete(slug); return null; }));
    }
    loaded.get(slug)!.then((x) => current && setInfo(x));
    return () => { current = false; };
  }, [slug]);
  return info;
}

/**
 * The live website shows only what the business has entered. In the website builder, empty sections keep their
 * example text so that they can be found and filled in.
 */
export function useThemeContent() {
  const { isEditorMode, componentOverrides } = useEditableContent();
  const storeUrl = useStoreUrl();
  return useMemo(() => ({
    isEditor: Boolean(isEditorMode),
    storeUrl,
    /** Whether the business has written anything of its own under this part of the page. */
    hasOwn: (prefix: string) => Object.entries(componentOverrides || {}).some(([k, v]) => k.includes(prefix) && Boolean((v as any)?.value ?? v)),
  }), [isEditorMode, componentOverrides, storeUrl]);
}

/** Text saved from the first version of the builder's sections. It described no business, so it counts as empty. */
const PLACEHOLDER = /^(About & Brand Story|Our Team|Our Services|Online Booking|Our Work & Portfolio|Process & Milestones Timeline|Social Proof & Partners|Coverage Network Map|Articles & Industry Insights|Get in Touch|Built with passion and dedication to excellence\.|Reach out to our specialist team for inquiries and bookings\.|Discover how our Courier & Food Delivery experience delivers the highest standards of quality\.)$/;
/** Wording every store starts with, whatever it does. On a logistics website it is as good as empty. */
const SHARED_DEFAULT = /^(Why Choose Our Consultancy Services|Empowering Success Through Proven Expertise|Trusted Worldwide|Trusted by .*)$/i;
export const ownText = (v?: string | null): string | undefined => (v && !SHARED_DEFAULT.test(v.trim()) ? v : undefined);

export function realConfig<T extends Record<string, any>>(content: T | null | undefined): Partial<T> {
  return Object.fromEntries(Object.entries(content || {}).filter(([, v]) => v !== '' && v !== null && !(typeof v === 'string' && PLACEHOLDER.test(v.trim())))) as Partial<T>;
}
