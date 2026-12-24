'use client';

import React from 'react';
import type { MediaCardData, SectionTextProps } from '../../../shared';
import ItemsSection from '../ItemsSection';

/** The newest items of every kind. */
export default function LatestReleasesSection({ items = [], title, subtitle }: SectionTextProps & { items?: MediaCardData[] }) {
  return (
    <ItemsSection
      id="latestreleases"
      component="LatestReleasesSection"
      items={items.slice(0, 6)}
      sample="VIDEO"
      defaults={{ title: 'Latest releases', subtitle: 'The newest from us, all in one place.' }}
      action={{ label: 'See everything', path: '/media/products' }}
      tinted
      title={title}
      subtitle={subtitle}
    />
  );
}
