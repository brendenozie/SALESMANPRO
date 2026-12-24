'use client';

import React from 'react';
import { useMediaHref, type MediaCardData, type SectionTextProps } from '../../../shared';
import ItemsSection from '../ItemsSection';

/** The newest videos. */
export default function LatestVideosSection({ items = [], title, subtitle }: SectionTextProps & { items?: MediaCardData[] }) {
  const buildUrl = useMediaHref();
  return (
    <ItemsSection
      id="latestvideos"
      component="LatestVideosSection"
      items={items.filter((i) => i.contentType === 'VIDEO').slice(0, 6)}
      sample="VIDEO"
      defaults={{ title: 'Watch', subtitle: 'Our latest videos.' }}
      action={{ label: 'All videos', path: '/media/products?type=VIDEO' }}
      more={{ label: 'Short videos', href: buildUrl("/feed") }}
      title={title}
      subtitle={subtitle}
    />
  );
}
