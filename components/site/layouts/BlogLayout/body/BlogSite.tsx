'use client';

import React from 'react';
import useSWR from 'swr';
import { ThemeSectionContainer } from '@/lib/website-builder/createThemeSectionAdapter';
import { StoreForm } from '@/types/typings';
import HeroSection from './components/HeroSection';
import FeaturedCategoriesSection from './components/FeaturedCategoriesSection';
import LatestNewsSection from './components/LatestNewsSection';
import OfferingsSection from './components/OfferingsSection';
import StaffWritersSection from './components/StaffWritersSection';
import PopularBlogsSection from './components/PopularBlogsSection';
import LatestPodcastSection from './components/LatestPodcastSection';
import CtaSection from './components/CtaSection';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load articles");
  return res.json();
};

export default function BlogSite({ pageData, companyId }: { pageData: StoreForm, companyId: string }) {
  // Recent articles come with the page, so readers and search engines see them at once.
  // The request adds the rest of the list with view counts.
  const { data } = useSWR(companyId ? `${apiBaseUrl}/site/blogs?id=${companyId}` : null, fetcher);
  const blogs: any[] = Array.isArray(data?.data) ? data.data : (pageData.blogs as any[]) || [];
  const theme = pageData.themeSettings;

  // Keys are the ids in the website builder registry (lib/website-builder/registry/content.ts).
  const sections: Array<[key: string, component: string, node: React.ReactNode]> = [
    ['hero', 'HeroSection', <HeroSection heroSlides={pageData.heroSlides} />],
    ['latest-news', 'LatestNewsSection', <LatestNewsSection blogs={blogs} themeSettings={theme} />],
    ['featured-categories', 'FeaturedCategoriesSection', <FeaturedCategoriesSection blogs={blogs} />],
    [
      'offerings',
      'OfferingsSection',
      <OfferingsSection
        marketplaceListings={pageData.marketplaceListings as any[]}
        services={(pageData as any).services}
        currency={(pageData as any).currency}
      />,
    ],
    ['popular-blogs', 'PopularBlogsSection', <PopularBlogsSection blogs={blogs} themeSettings={theme} />],
    ['staff-writers', 'StaffWritersSection', <StaffWritersSection Writer={pageData.Writer} blogs={blogs} />],
    ['latest-podcast', 'LatestPodcastSection', <LatestPodcastSection Podcast={pageData.Podcast} />],
    ['cta', 'CtaSection', <CtaSection themeSettings={theme} />],
  ];

  return (
    <div className="font-sans">
      <ThemeSectionContainer
        sections={(pageData as any)?.sections}
        sectionMap={Object.fromEntries(sections.map(([key, , node]) => [key, node]))}
        staticFallback={
          <>
            {sections.map(([key, component, node]) => (
              <div key={key} id={`section-${key}`} data-editor-section={key} data-editor-component={component}>
                {node}
              </div>
            ))}
          </>
        }
      />
    </div>
  );
}
