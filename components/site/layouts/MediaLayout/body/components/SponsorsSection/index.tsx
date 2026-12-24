'use client';

import React from 'react';
import { useEditableContent } from '@/components/site/EditableElement';
import { SectionHeading, SectionShell, type PublicSponsor, type SectionTextProps } from '../../../shared';

const SAMPLE: PublicSponsor[] = [{ id: 'sample', name: 'Active sponsors appear here', logoUrl: null, websiteUrl: '#' }];

/** Active sponsors from Sponsors & Partnerships. Hidden until there is one. */
export default function SponsorsSection({ sponsors = [], title, subtitle }: SectionTextProps & { sponsors?: PublicSponsor[] }) {
  const { isEditorMode } = useEditableContent();
  const list = sponsors.length > 0 ? sponsors : isEditorMode ? SAMPLE : [];
  if (list.length === 0) return null;
  return (
    <SectionShell>
      <SectionHeading id="sponsors" component="SponsorsSection" title={title} subtitle={subtitle} defaults={{ title: 'Our partners', subtitle: 'The organisations that support our work.' }} />
      <ul className="flex flex-wrap items-center gap-4">
        {list.map((s) => (
          <li key={s.id}>
            <a
              href={s.websiteUrl}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="flex h-20 min-w-[9rem] items-center justify-center rounded-xl border border-slate-200 bg-white px-6 font-semibold text-slate-700 hover:border-slate-400 dark:border-slate-800"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {s.logoUrl ? <img src={s.logoUrl} alt={s.name} loading="lazy" className="max-h-12 max-w-[10rem] object-contain" /> : s.name}
            </a>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}
