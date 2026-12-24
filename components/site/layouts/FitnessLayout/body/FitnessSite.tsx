'use client';

import React, { useMemo } from 'react';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import type { StoreForm } from '@/types/typings';
import HeroSection from './components/heroSection';
import CategorySection from './components/CategorySection';
import MembershipPlansSection from './components/MembershipPlansSection';
import ClassesGrid from './components/classesGridSection';
import ExpertsSection from './components/ExpertsSection';
import ListingsGrid from './components/ListingsGridSection';
import LocationsSection from './components/LocationsSection';
import VirtualTours from './components/VirtualToursSection';
import GallerySection from './components/GallerySection';
import MarketInsights from './components/MarketInsightsSection';
import TestimonialsSection from './components/TestimonialsSection';
import AppPromotionSection from './components/AppPromotionSection';
import FaqsSection from './components/FAQsSection';
import NewsletterSection from './components/NewsletterSection';
import { useGym, useGymColours, useStoreHref } from '../shared';

/** Everything here is the gym's own. A section without records stays hidden, and shows a hint in the website builder. */
export default function FitnessSite({ pageData, companyId }: { pageData: StoreForm; companyId: string }) {
  const store = (pageData || {}) as any;
  const slug: string = store.slug || companyId;
  const { gym, refresh } = useGym(slug);
  const href = useStoreHref(slug);
  const colours = useGymColours();
  const featured = useMemo(() => ((store.marketplaceListings || []) as any[]).filter((l) => l?.isFeatured), [store.marketplaceListings]);
  const photos = useMemo(
    () => [...(gym?.branches || []).map((b) => b.image), ...((store.StoreCategory || []) as any[]).map((c) => c.category?.image)].filter((u): u is string => Boolean(u)),
    [gym, store.StoreCategory],
  );

  // Ids are those of the website builder registry (lib/website-builder/registry/lifestyle.ts). The other
  // names find sections that sites saved earlier.
  const sections: Array<[id: string, names: string[], component: string, node: React.ReactElement]> = [
    ['fitness-hero', ['hero'], 'HeroSection', <HeroSection store={store} gym={gym} onSearch={(text) => window.location.assign(href(`/fitness/classes${text ? `?q=${encodeURIComponent(text)}` : ''}`))} />],
    ['fitness-memberships', ['membership-plans'], 'MembershipPlansSection', <MembershipPlansSection gym={gym} slug={slug} />],
    ['classes-grid', ['fitness-classes'], 'ClassesGrid', <ClassesGrid gym={gym} slug={slug} onBooked={() => void refresh()} />],
    ['fitness-category', ['category'], 'CategorySection', <CategorySection store={store} />],
    ['fitness-experts', ['experts'], 'ExpertsSection', <ExpertsSection gym={gym} slug={slug} />],
    ['fitness-listings', ['listings-grid'], 'ListingsGrid', <ListingsGrid gym={gym} slug={slug} featured={featured} />],
    ['fitness-locations', ['locations'], 'LocationsSection', <LocationsSection gym={gym} />],
    ['virtual-tours', ['fitness-virtual-tours'], 'VirtualTours', <VirtualTours gym={gym} />],
    ['fitness-gallery', ['gallery'], 'GallerySection', <GallerySection photos={photos} />],
    ['fitness-testimonials', ['testimonials'], 'TestimonialsSection', <TestimonialsSection testimonials={store.testimonials} />],
    ['fitness-insights', ['market-insights'], 'MarketInsights', <MarketInsights blogs={store.blogs} />],
    ['app-promotion', ['fitness-app-promotion'], 'AppPromotionSection', <AppPromotionSection promo={store.appPromos?.[0]} />],
    ['fitness-faqs', ['faqs'], 'FaqsSection', <FaqsSection faqs={store.faqs} />],
    ['fitness-newsletter', ['newsletter'], 'NewsletterSection', <NewsletterSection />],
  ];

  return (
    <div style={colours} className="relative w-full overflow-x-clip bg-white text-neutral-900 dark:bg-neutral-950 dark:text-white">
      <ThemeSectionContainer
        sections={store.sections}
        sectionMap={Object.fromEntries(sections.flatMap(([id, names, , node]) => [id, ...names].map((name) => [name, node])))}
        staticFallback={
          <>
            {sections.map(([id, , component, node]) => (
              <div key={id} id={`section-${id}`} data-editor-section={id} data-editor-component={component}>{node}</div>
            ))}
          </>
        }
      />
    </div>
  );
}
