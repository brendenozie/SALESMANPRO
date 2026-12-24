'use client';

import { useMemo } from 'react';
import useSWR from 'swr';
import { useDealership, useVehicles } from './hooks';

/** What a dealership has to show on its landing page. Both themes read it from here. */
export function useShowroom() {
  const { result, isLoading, error } = useVehicles({ facets: '1', limit: '6', available: 'true' });
  return { latest: result?.items || [], facets: result?.facets, total: result?.facets?.total || 0, isLoading, error };
}

/** The vehicles the dealership featured, or its newest when it has featured none. */
export function useFeatured(kind: 'SALE' | 'RENT', limit = 6) {
  const query: Record<string, string> = { transactionType: kind, limit: String(limit) };
  const featured = useVehicles({ ...query, featured: 'true' });
  const none = Boolean(featured.result) && featured.vehicles.length === 0;
  const newest = useVehicles(none ? query : null);
  return { vehicles: none ? newest.vehicles : featured.vehicles, isLoading: featured.isLoading || (none && newest.isLoading), error: featured.error || newest.error };
}

const fetcher = (url: string) => fetch(url).then((r) => (r.ok ? r.json() : { data: [] }));
export function useStories() {
  const { id } = useDealership();
  const { data } = useSWR(id ? `/api/site/blogs?id=${id}` : null, fetcher, { revalidateOnFocus: false });
  const articles = (Array.isArray(data?.data) ? data.data : []) as any[];
  return { articles, videos: articles.filter((a) => a.videoAlbumId) };
}
export function useReviews(given?: any[]) {
  const { id } = useDealership();
  const { data } = useSWR(id ? `/api/site/testimonials?id=${id}` : null, fetcher, { revalidateOnFocus: false });
  return useMemo(() => {
    const rows = (Array.isArray(data?.data) && data.data.length ? data.data : given || []) as any[];
    return rows.filter((t) => t?.quote && (!t.status || String(t.status).toUpperCase() === 'APPROVED'));
  }, [data, given]);
}

/** The dealership's own branches, with how many vehicles each has. */
export function useBranches() {
  const { store } = useDealership();
  const { facets } = useShowroom();
  return ((store.CompanyLocation || []) as any[]).filter((l) => l?.name && String(l.status || 'active').toLowerCase() !== 'inactive').map((l) => ({
    id: String(l.id || l.name), name: String(l.name), place: [l.city, l.country].filter(Boolean).join(', '), image: (l.image || l.imageUrl || null) as string | null,
    count: facets?.locations.find((f) => f.name.toLowerCase() === String(l.name).trim().toLowerCase())?.count || 0,
  }));
}

export type HomeSection = 'hero' | 'featured' | 'steps' | 'categories' | 'locations' | 'popular' | 'videos' | 'insights' | 'testimonials';
const NAMES: [HomeSection, RegExp][] = [
  ['hero', /hero/], ['featured', /featured/], ['steps', /howitworks/], ['categories', /browse|categor/], ['locations', /location/], ['popular', /popular/], ['videos', /video/], ['insights', /insight/], ['testimonials', /testimonial/],
];
/** Which section of the page a saved builder section is, from its component or its id. */
export function sectionKind(section: any): HomeSection | null {
  for (const text of [section?.component, section?.id, section?.type]) {
    const name = String(text || '').toLowerCase().replace(/[^a-z]/g, '');
    const match = name && NAMES.find(([, test]) => test.test(name));
    if (match) return match[0];
  }
  return null;
}
