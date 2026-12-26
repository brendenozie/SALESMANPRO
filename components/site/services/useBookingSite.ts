'use client';

import { useMemo } from 'react';
import useSWR from 'swr';
import { useStoreContext } from '@/contexts/StoreContext';
import { useEditableContent } from '@/contexts/EditableContentContext';
import type { BookingSiteInfo } from '@/lib/services/bookingSite';
import { listingImage } from './ServiceCard';
import { useServiceLook } from './look';
import { useStoreUrl } from './useServiceBooking';

export interface SiteService {
  id: string;
  name: string;
  description: string;
  image: string | null;
  price: number;
  duration: string;
  category: string;
  open: boolean;
}

const EMPTY: BookingSiteInfo = {
  hours: [], today: 0, openNow: false, closedDates: [], team: [],
  reviews: { average: null, count: 0, latest: [] },
  stats: { completed: 0, customers: 0 },
  terms: { approvalNeeded: false, allowPayOnSite: true, allowCustomerCancel: false, allowCustomerReschedule: false, changeCutoffHours: 0, places: ['ON_SITE'], areas: [], freeAreaFeeOver: 0 },
};

const load = async (url: string): Promise<BookingSiteInfo> => {
  const body = await fetch(url).then((r) => r.json());
  if (!body?.success) throw new Error('booking info');
  return body.data;
};

/**
 * Everything a booking theme shows about the business, from real records: services, hours, people,
 * reviews and terms. Sections hide themselves when there is nothing real to show, except in the
 * builder (`editing`), where they stay visible so they can be edited.
 */
export function useBookingSite(listings?: any[] | null) {
  const { storeFormData } = useStoreContext();
  const { isEditorMode, isPreviewMode } = useEditableContent();
  const look = useServiceLook();
  const url = useStoreUrl();
  const store = (storeFormData || {}) as any;
  const { data, error, isLoading } = useSWR(store.slug ? `/api/site/${encodeURIComponent(store.slug)}/booking-info` : null, load, { revalidateOnFocus: false, dedupingInterval: 60_000, fallbackData: store.bookingInfo || undefined });

  const source = listings?.length ? listings : store.marketplaceListings;
  const services: SiteService[] = useMemo(
    () =>
      ((source || []) as any[]).map((l) => ({
        id: String(l.id),
        name: l.name || 'Service',
        description: l.description || '',
        image: listingImage(l),
        price: Number(l.finalPrice || l.sellingPrice || 0),
        duration: l.duration || '',
        category: l.category || '',
        open: l.isAvailable !== false,
      })),
    [source]
  );

  return {
    store,
    look,
    url,
    services,
    info: data || EMPTY,
    loadingInfo: isLoading && !error,
    currency: store.currency || 'KES',
    editing: isEditorMode && !isPreviewMode,
    page: (name: string, query?: Record<string, any>) => url(`${look.base}/${name}`, query),
  };
}

/**
 * Text for a section. What the owner typed in the builder wins; the template's own sample text does not
 * replace something real about the business.
 */
export function sectionText(content: any, key: string, sample: string | undefined, own: string | null | undefined, fallback: string): string {
  const typed = typeof content?.[key] === 'string' ? content[key].trim() : '';
  if (typed && typed !== sample) return typed;
  return (own || '').trim() || typed || fallback;
}

/** How cancelling works here, in words. Taken from the saved booking rules. */
export function changeTerms(t: BookingSiteInfo['terms']): string {
  const can = [t.allowCustomerReschedule && 'move', t.allowCustomerCancel && 'cancel'].filter(Boolean).join(' or ');
  if (!can) return 'To change a booking, contact us.';
  return `You can ${can} online${t.changeCutoffHours ? ` up to ${t.changeCutoffHours} hours before` : ' any time before your appointment'}.`;
}
