'use client';

import React from 'react';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import type { StoreForm } from '@/types/typings';
import { useMediaCatalogue } from '../shared';
import HeroSection from './components/HeroSection';
import EnhancedCategoriesSection from './components/EnhancedCategoriesSection';
import TopPicksCarousel from './components/TopPicksCarouselSection';
import LatestReleasesSection from './components/LatestReleasesSection';
import LatestVideosSection from './components/LatestVideosSection';
import FeaturedArticlesSection from './components/FeaturedArticlesSection';
import MembershipsSection from './components/MembershipsSection';
import TestimonialsSlider from './components/TestimonialsSliderSection';
import SponsorsSection from './components/SponsorsSection';
import NewsletterSignup from './components/NewsletterSignupSection';
import FAQsSection from './components/FAQsSection';
import { SkeletonGrid } from './components/SkeletonGrid/SkeletonGrid';

export default function MediaSite({ pageData, companyId }: { pageData: StoreForm; companyId: string }) {
  const store = (pageData || {}) as any;
  const slug: string = store.slug || companyId;
  const { items, sponsors, loading } = useMediaCatalogue(slug);

  // Ids are those of the website builder registry (lib/website-builder/registry/content.ts).
  // The short name also finds sections that older sites saved under another id.
  const sections: Array<[id: string, name: string, component: string, node: React.ReactElement]> = [
    ['media-mediaherosection', 'media-hero', 'MediaHeroSection', <HeroSection heroSlides={store.heroSlides} items={items} />],
    ['media-enhancedcategoriessection', 'categories', 'EnhancedCategoriesSection', <EnhancedCategoriesSection categories={store.StoreCategory} items={items} />],
    ['media-toppickscarousel', 'top-picks', 'TopPicksCarousel', <TopPicksCarousel items={items} />],
    ['media-latestreleasessection', 'latest-releases', 'LatestReleasesSection', <LatestReleasesSection items={items} />],
    ['media-latestvideossection', 'latest-videos', 'LatestVideosSection', <LatestVideosSection items={items} />],
    ['media-featuredarticlessection', 'featured-articles', 'FeaturedArticlesSection', <FeaturedArticlesSection items={items} />],
    ['media-membershipssection', 'memberships', 'MembershipsSection', <MembershipsSection slug={slug} />],
    ['media-testimonialsslider', 'testimonials', 'TestimonialsSlider', <TestimonialsSlider testimonials={store.testimonials} />],
    ['media-sponsorssection', 'sponsors', 'SponsorsSection', <SponsorsSection sponsors={sponsors} />],
    ['media-newslettersignup', 'newsletter', 'NewsletterSignup', <NewsletterSignup slug={slug} />],
    ['media-faqssection', 'faqs', 'FAQsSection', <FAQsSection faqs={store.faqs} />],
  ];

  return (
    <div className="font-sans">
      <ThemeSectionContainer
        sections={store.sections}
        sectionMap={Object.fromEntries([
          ...sections.map(([id, , , node]) => [id, node]),
          ...sections.map(([, name, , node]) => [name, node]),
          ['hero', sections[0][3]],
        ])}
        staticFallback={
          <>
            {sections.map(([id, , component, node]) => (
              <div key={id} id={`section-${id}`} data-editor-section={id} data-editor-component={component}>
                {node}
              </div>
            ))}
          </>
        }
      />
      {loading && items.length === 0 && (
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8" role="status" aria-label="Loading">
          <SkeletonGrid />
        </div>
      )}
    </div>
  );
}
