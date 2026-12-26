'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useBookingSite, type SiteService } from './useBookingSite';
import { localDate, useLiveSlots } from './useServiceBooking';

/**
 * Choosing a day, a person and a time on a home page: live from the diary, then on to the shared
 * checkout. It has no appearance. Each theme draws it in its own way.
 */
export function useQuickBook(service?: SiteService | null, input: { staffId?: string; active?: boolean } = {}) {
  const { store, page } = useBookingSite();
  const router = useRouter();
  // "Today" depends on where the visitor is, which the server cannot know.
  const [date, pickDate] = useState('');
  const [time, setTime] = useState('');
  const [staffId, pickStaff] = useState(input.staffId || '');
  useEffect(() => pickDate(localDate()), []);
  useEffect(() => setTime(''), [service?.id]);
  const live = useLiveSlots({ companyId: input.active === false ? undefined : store.id, serviceId: service?.id, staffId, date });
  return {
    ...live,
    ready: Boolean(date),
    date,
    time,
    staffId,
    setTime,
    setDate: (d: string) => { pickDate(d); setTime(''); },
    setStaffId: (id: string) => { pickStaff(id); setTime(''); },
    go: (extra: Record<string, any> = {}) => router.push(page('checkout', { ...(service ? { listingId: service.id } : {}), date, ...(time ? { timeSlot: time } : {}), ...(staffId ? { staffId } : {}), ...extra })),
  };
}
export type QuickBook = ReturnType<typeof useQuickBook>;

/** Dates travel as YYYY-MM-DD. The calendar control works with Date objects on the visitor's own clock. */
export const toDate = (iso: string) => (iso ? new Date(`${iso}T00:00:00`) : null);
export const fromDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
