'use client';

import React from 'react';
import type { MediaCardData, SectionTextProps } from '../../../shared';
import ItemsSection from '../ItemsSection';

/** Items marked in Featured & Top Picks. */
export default function TopPicksCarousel({ items = [], title, subtitle }: SectionTextProps & { items?: MediaCardData[] }) {
  return (
    <ItemsSection
      id="toppicks"
      component="TopPicksCarousel"
      items={items.filter((i) => i.isFeatured).slice(0, 6)}
      sample="VIDEO"
      defaults={{ title: 'Editor’s picks', subtitle: 'Hand-picked by our team.' }}
      action={{ label: 'See everything', path: '/media/products' }}
      title={title}
      subtitle={subtitle}
    />
  );
}
