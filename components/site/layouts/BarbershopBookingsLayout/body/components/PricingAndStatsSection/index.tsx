'use client';

import React from 'react';
import { KitPackages, type Pack } from '@/components/site/services/themeKit';
import { useBookingSite } from '@/components/site/services/useBookingSite';
import { useLiveStorePackages } from '@/hooks/useLiveStorePackages';
import { BARBER } from '../../../skin';

/** Packages the business sells, then the price tiers in its settings. Nothing is shown when it has neither. */
export default function PricingAndStatsSection({ stats, pricingTiers, sectionContent }: { stats?: any[] | null; pricingTiers?: any[] | null; sectionContent?: any }) {
  const { store, currency, url, page } = useBookingSite();
  const { livePackages } = useLiveStorePackages(store.slug, currency);
  const packs: Pack[] = livePackages.length
    ? livePackages.map((p) => ({ name: p.name, price: p.price, note: p.durationLabel || (p.frequency === 'One-time' ? '' : p.frequency), description: p.description, features: p.features, featured: p.isFeatured, href: url(`/packages/${p.slug}`) }))
    : (pricingTiers || []).map((tier: any) => ({ name: tier.name, price: Number(tier.monthlyPrice ?? tier.price ?? 0), note: '', description: tier.description || '', features: Array.isArray(tier.features) ? tier.features : [], featured: Boolean(tier.isFeatured), href: page('services') }));
  return <KitPackages skin={BARBER} packs={packs} stats={stats} sectionContent={sectionContent} />;
}
