'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, MUTED, SectionHeading, SectionShell, type GymData, type SectionProps } from '../../../shared';

const embed = (url: string) => {
  const yt = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(url)?.[1];
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url)?.[1];
  return yt ? `https://www.youtube-nocookie.com/embed/${yt}` : vimeo ? `https://player.vimeo.com/video/${vimeo}` : null;
};

/** Published videos from Virtual Tours in the admin. */
export default function VirtualTours({ gym, title, subtitle }: SectionProps & { gym?: GymData | null }) {
  const { isEditorMode } = useEditableContent();
  const videos = (gym?.videos || []).filter((v) => /^https?:\/\//.test(v.videoUrl)).slice(0, 4);
  if (videos.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell tinted>
      <SectionHeading id="virtualTours" title={title} subtitle={subtitle} defaults={{ title: 'Look around' }} />
      {videos.length === 0 ? <EmptyInEditor>Videos you publish under Virtual Tours appear here</EmptyInEditor> : (
        <ul className="grid gap-8 md:grid-cols-2">
          {videos.map((v) => {
            const frame = embed(v.videoUrl);
            return (
              <li key={v.id}>
                <div className="aspect-video overflow-hidden rounded-3xl bg-black">
                  {frame ? <iframe src={frame} title={v.title} loading="lazy" allowFullScreen className="h-full w-full" /> : <video controls preload="none" poster={v.thumbnailUrl || undefined} src={v.videoUrl} className="h-full w-full" />}
                </div>
                <h3 className="mt-4 text-xl font-bold">{v.title}</h3>
                {v.description && <p className={MUTED}>{v.description}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </SectionShell>
  );
}
