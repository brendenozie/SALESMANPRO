'use client';

import { useCallback, useEffect, useState } from 'react';
import useSWR from 'swr';
import { useSession } from 'next-auth/react';
import { useStoreContext } from '@/contexts/StoreContext';
import type { PublicVehicle, VehicleFacets } from '@/lib/automotive/publicVehicles';

/** The dealership whose website this is. */
export function useDealership() {
  const store = (useStoreContext()?.storeFormData || {}) as any;
  return { id: store.id as string | undefined, slug: (store.slug || store.id) as string | undefined, name: (store.name || 'the dealership') as string, currency: (store.currency || 'KES') as string, phone: (store.contactPhone || store.phone || '') as string, email: (store.contactEmail || '') as string, store };
}

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Vehicles could not be loaded');
  return (await res.json()).data;
};
export type VehicleResult = { items: PublicVehicle[]; total: number; page: number; pages: number; facets?: VehicleFacets };

/** Vehicles from the same public API for both themes. Pass null to wait. */
export function useVehicles(query: Record<string, string> | null) {
  const { slug } = useDealership();
  const { data, error } = useSWR<VehicleResult>(query && slug ? `/api/site/${slug}/automotive/vehicles?${new URLSearchParams(query)}` : null, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
  return { vehicles: data?.items || [], result: data, error, isLoading: !data && !error };
}

const SAVED = 'saved-vehicles';
const CHANGED = 'saved-vehicles-changed';
const read = (key: string): string[] => {
  try {
    const ids = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(ids) ? ids.filter((id) => /^[0-9a-f]{24}$/i.test(id)) : [];
  } catch {
    return [];
  }
};

/** Vehicles a visitor saved on this device, for this dealership. Signing in keeps them on the account as well. */
export function useSavedVehicles() {
  const { slug, id: companyId } = useDealership();
  const { status } = useSession();
  const key = `${SAVED}:${slug}`;
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const refresh = () => setIds(read(key));
    refresh();
    window.addEventListener(CHANGED, refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener(CHANGED, refresh); window.removeEventListener('storage', refresh); };
  }, [key]);

  const store = useCallback((next: string[]) => {
    try { localStorage.setItem(key, JSON.stringify(next.slice(0, 50))); } catch { /* private browsing */ }
    window.dispatchEvent(new Event(CHANGED));
  }, [key]);
  const account = useCallback((method: 'POST' | 'DELETE', vehicleId: string) => fetch(`/api/site/${slug}/me/automotive/saved`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vehicleId }) }), [slug]);

  useEffect(() => {
    if (status !== 'authenticated' || !slug) return;
    let active = true;
    fetch(`/api/site/${slug}/me/automotive/saved`).then((r) => (r.ok ? r.json() : null)).then((json) => {
      if (!active || !json?.data) return;
      const [here, there] = [read(key), json.data.ids as string[]];
      for (const id of here) if (!there.includes(id)) void account('POST', id).catch(() => {});
      if (there.some((id) => !here.includes(id))) store([...new Set([...here, ...there])]);
    }).catch(() => {});
    return () => { active = false; };
  }, [status, slug, key, store, account]);

  const toggle = useCallback((vehicleId: string) => {
    const now = read(key);
    const saved = now.includes(vehicleId);
    store(saved ? now.filter((id) => id !== vehicleId) : [vehicleId, ...now]);
    if (status === 'authenticated') void account(saved ? 'DELETE' : 'POST', vehicleId).catch(() => {});
  }, [key, status, store, account]);
  return { ids, companyId, isSaved: (vehicleId: string) => ids.includes(vehicleId), toggle };
}
