'use client';

import React, { useState } from 'react';
import { PlayCircleIcon } from '@heroicons/react/24/solid';
import { useStories } from '@/components/site/automotive/home';
import { FormDialog } from '@/components/site/automotive/VehicleView';
import { Section } from '../../../shared';

const WORDS = { id: 'home.video-showcase', badge: 'Watch', title: 'Our videos' };

/** Articles the dealership published with a video. Hidden when there are none. */
export default function VideoShowcase({ title, subtitle }: { title?: string; subtitle?: string }) {
  const { videos } = useStories();
  const [open, setOpen] = useState<any>(null);
  if (!videos.length) return null;
  return (
    <Section words={WORDS} title={title} subtitle={subtitle}>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{videos.slice(0, 6).map((v) => (
        <li key={v.id}><button type="button" onClick={() => setOpen(v)} className="group block w-full overflow-hidden text-left rounded-3xl border border-gray-200 bg-white p-6 transition hover:-translate-y-1 hover:border-blue-500 hover:shadow-xl dark:border-gray-800 dark:bg-gray-900">
          <span className="relative -mx-6 -mt-6 mb-5 block aspect-video overflow-hidden bg-slate-800">{v.coverImage && <img src={v.coverImage} alt="" loading="lazy" className="h-full w-full object-cover" />}<PlayCircleIcon className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 text-white drop-shadow-lg" /></span>
          <span className="block text-lg font-bold">{v.title}</span>{v.excerpt && <span className="mt-1 line-clamp-2 text-sm text-gray-600 dark:text-gray-400">{v.excerpt}</span>}
        </button></li>
      ))}</ul>
      {open && <FormDialog title={open.title} onClose={() => setOpen(null)}><iframe className="aspect-video w-full rounded-xl" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(open.videoAlbumId)}?autoplay=1&rel=0`} title={open.title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /></FormDialog>}
    </Section>
  );
}
