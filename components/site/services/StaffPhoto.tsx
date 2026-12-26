'use client';

import React, { useState } from 'react';
import { inkOn } from './accent';

/** A person's photo, or their initials when there is none or it does not load. */
export default function StaffPhoto({ name, image, color, className = '' }: { name: string; image: string | null; color: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (image && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt={name} loading="lazy" onError={() => setBroken(true)} className={`shrink-0 rounded-full object-cover ${className}`} />;
  }
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${className}`} style={{ backgroundColor: color, color: inkOn(color) }}>
      {initials}
    </span>
  );
}
