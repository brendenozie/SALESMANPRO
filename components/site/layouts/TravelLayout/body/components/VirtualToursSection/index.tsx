'use client';

import React, { useEffect, useState } from 'react';
import { PlayIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, SectionHeading, SectionShell, type SectionProps, type TravelHome } from '../../../shared';

/** A page that can be shown in a frame, or null when the address is a video file. */
function embedUrl(url: string): string | null {
  const youtube = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/.exec(url);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}?autoplay=1`;
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url);
  return vimeo ? `https://player.vimeo.com/video/${vimeo[1]}?autoplay=1` : null;
}

export default function VirtualTours({ videos = [], title, subtitle }: SectionProps & { videos?: TravelHome['videos'] }) {
  const { isEditorMode } = useEditableContent();
  const [open, setOpen] = useState<TravelHome['videos'][number] | null>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);
  if (videos.length === 0 && !isEditorMode) return null;
  const embed = open && embedUrl(open.videoUrl);
  return (
    <SectionShell tinted>
      <SectionHeading id="virtualTours" title={title} subtitle={subtitle} defaults={{ badge: 'Take a look', title: 'See it before you go' }} />
      {videos.length === 0 ? (
        <EmptyInEditor>Videos you publish under Virtual Tours appear here</EmptyInEditor>
      ) : (
        <div className="flex snap-x gap-6 overflow-x-auto pb-4">
          {videos.map((v) => (
            <button key={v.id} type="button" onClick={() => setOpen(v)} className="group relative h-[400px] w-[290px] flex-shrink-0 snap-start overflow-hidden rounded-[2rem] bg-slate-800 text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {v.thumbnail && <img src={v.thumbnail} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-110" />}
              <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <span className="absolute inset-0 flex items-center justify-center"><span className="rounded-full bg-black/60 p-5 text-white group-hover:bg-indigo-600"><PlayIcon className="h-6 w-6" aria-hidden="true" /></span></span>
              <span className="absolute inset-x-0 bottom-0 p-7 text-white">
                <span className="text-sm">{[v.location, v.duration ? `${v.duration} min` : ''].filter(Boolean).join(' · ')}</span>
                <span className="mt-1 block font-serif text-xl font-bold">{v.title}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {open && (
        <div role="dialog" aria-modal="true" aria-label={open.title} className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 p-4" onClick={() => setOpen(null)}>
          <div className="relative aspect-video w-full max-w-5xl overflow-hidden rounded-3xl bg-black" onClick={(e) => e.stopPropagation()}>
            {embed ? (
              <iframe src={embed} title={open.title} className="h-full w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
            ) : (
              <video src={open.videoUrl} controls autoPlay playsInline className="h-full w-full" />
            )}
          </div>
          <button type="button" autoFocus onClick={() => setOpen(null)} aria-label="Close video" className="absolute right-4 top-4 rounded-full bg-white/20 p-3 text-white hover:bg-white/40"><XMarkIcon className="h-6 w-6" /></button>
        </div>
      )}
    </SectionShell>
  );
}
