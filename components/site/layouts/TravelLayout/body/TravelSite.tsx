'use client';

import React, { useState } from 'react';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import type { StoreForm } from '@/types/typings';
import { tripQuery } from '@/components/site/travel/TripFilters';
import Hero, { type SearchFilters } from './components/HeroSection';
import FilterBar from './components/FilterBarSection';
import Listings from './components/ListingsSection';
import TrendingLocations from './components/TrendingLocationsSection';
import MeetAgents from './components/MeetAgentsSection';
import MarketInsights from './components/MarketInsightsSection';
import VirtualTours from './components/VirtualToursSection';
import Testimonials from './components/TestimonialsSection';
import MobileAppPromo from './components/MobileAppPromoSection';
import NewsletterSignup from './components/NewsletterSignupSection';
import { useStoreHref, useTravelHome } from '../shared';

/** Everything here is the store's own. A section without records stays hidden, and shows a hint in the website builder. */
export default function TravelSite({ pageData, companyId }: { pageData: StoreForm; companyId: string }) {
  const store = (pageData || {}) as any;
  const slug: string = store.slug || companyId;
  const { home } = useTravelHome(slug);
  const href = useStoreHref(slug);
  const [filters, setFilters] = useState<SearchFilters>({});

  const search = (f: SearchFilters) =>
    window.location.assign(href(`/travel/listings${tripQuery({ destination: f.destination, search: f.location, category: f.category, date: f.date, guests: f.guests ? String(f.guests) : undefined })}`));

  // Ids are those of the website builder registry (lib/website-builder/registry/lifestyle.ts). The other
  // names find sections that sites saved earlier.
  const sections: Array<[id: string, names: string[], component: string, node: React.ReactElement, onDefaultPage?: false]> = [
    ['travel-hero', ['hero'], 'Hero', <Hero storeFormData={store} filters={filters} setFilters={setFilters} onSearch={search} destinations={home?.destinations || []} categories={home?.categories || []} />],
    ['travel-filter', ['filter'], 'FilterBar', <FilterBar home={home} />, false],
    ['travel-listings', ['listings'], 'Listings', <Listings listings={home?.packages} />],
    ['travel-locations', ['travel-trending-locations', 'trending-locations', 'trending'], 'TrendingLocations', <TrendingLocations destinations={home?.destinations} />],
    ['travel-agents', ['travel-meet-agents', 'meet-agents', 'agents', 'experts'], 'MeetAgents', <MeetAgents experts={store.Expert} />],
    ['travel-insights', ['travel-market-insights', 'market-insights', 'insights'], 'MarketInsights', <MarketInsights blogPosts={store.blogs} />],
    ['travel-virtual-tours', ['virtual-tours', 'tours'], 'VirtualTours', <VirtualTours videos={home?.videos} />],
    ['travel-testimonials', ['testimonials'], 'Testimonials', <Testimonials testimonials={store.testimonials} />],
    ['travel-mobile-app', ['travel-mobile-app-promo', 'mobile-app-promo', 'app-promo'], 'MobileAppPromo', <MobileAppPromo promo={store.appPromos?.[0]} />],
    ['travel-newsletter', ['newsletter-signup', 'newsletter', 'contact'], 'NewsletterSignup', <NewsletterSignup />],
  ];

  return (
    <div className="font-sans">
      <ThemeSectionContainer
        sections={store.sections}
        sectionMap={Object.fromEntries(sections.flatMap(([id, names, , node]) => [id, ...names].map((name) => [name, node])))}
        staticFallback={
          <>
            {sections.filter(([, , , , shown]) => shown !== false).map(([id, , component, node]) => (
              <div key={id} id={`section-${id}`} data-editor-section={id} data-editor-component={component}>{node}</div>
            ))}
          </>
        }
      />
    </div>
  );
}
