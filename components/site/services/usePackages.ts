'use client';

import { useLiveStorePackages } from '@/hooks/useLiveStorePackages';
import { useBookingSite } from './useBookingSite';

export interface Pack { name: string; price: number; note: string; description: string; features: string[]; featured: boolean; href: string }

/** Packages the business sells, or else the price tiers in its settings. Empty when it has neither. */
export function usePackages(pricingTiers?: any[] | null): Pack[] {
  const { store, currency, url, page } = useBookingSite();
  const { livePackages } = useLiveStorePackages(store.slug, currency);
  return livePackages.length
    ? livePackages.map((p) => ({ name: p.name, price: p.price, note: p.durationLabel || (p.frequency === 'One-time' ? '' : p.frequency), description: p.description, features: p.features, featured: p.isFeatured, href: url(`/packages/${p.slug}`) }))
    : (pricingTiers || []).map((t: any) => ({ name: t.name, price: Number(t.monthlyPrice ?? t.price ?? 0), note: '', description: t.description || t.subtitle || '', features: Array.isArray(t.features) ? t.features : [], featured: Boolean(t.isFeatured), href: page('services') }));
}

/** Figures the business entered itself, or else ones counted from its records. */
export function useFigures(stats?: any[] | null, people = 'People on the team'): { value: string; label: string }[] {
  const { info, services } = useBookingSite();
  if (stats?.length) return stats.slice(0, 4).map((s: any) => ({ value: `${s.value}${s.suffix || ''}`, label: s.label }));
  return [
    ...(info.stats.completed >= 10 ? [{ value: info.stats.completed.toLocaleString('en'), label: 'Bookings completed' }] : []),
    ...(info.reviews.average && info.reviews.count >= 2 ? [{ value: `${info.reviews.average}/5`, label: `From ${info.reviews.count} reviews` }] : []),
    ...(info.team.length > 1 ? [{ value: String(info.team.length), label: people }] : []),
    ...(services.length > 1 ? [{ value: String(services.length), label: 'Services on offer' }] : []),
  ].slice(0, 4);
}

/** Photos the business has put in its galleries, each with the gallery it came from. */
export function useWork(galleries?: any[] | null): { src: string; title: string; group: string }[] {
  const { store } = useBookingSite();
  return ((galleries?.length ? galleries : store.galleries) || []).flatMap((g: any) =>
    (g.items || []).filter((it: any) => it.imageUrl).map((it: any) => ({ src: it.imageUrl, title: it.caption || it.altText || '', group: g.title || '' }))
  );
}
