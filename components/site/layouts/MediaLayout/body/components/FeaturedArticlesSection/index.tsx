'use client';

import React from 'react';
import type { MediaCardData, SectionTextProps } from '../../../shared';
import ItemsSection from '../ItemsSection';

/** The newest articles. */
export default function FeaturedArticlesSection({ items = [], title, subtitle }: SectionTextProps & { items?: MediaCardData[] }) {
  return (
    <ItemsSection
      id="featuredarticles"
      component="FeaturedArticlesSection"
      items={items.filter((i) => i.contentType === 'BLOG').slice(0, 3)}
      sample="BLOG"
      defaults={{ title: 'Read', subtitle: 'Stories, interviews and news from our team.' }}
      action={{ label: 'All articles', path: '/media/products?type=ARTICLE' }}
      tinted
      title={title}
      subtitle={subtitle}
    />
  );
}
