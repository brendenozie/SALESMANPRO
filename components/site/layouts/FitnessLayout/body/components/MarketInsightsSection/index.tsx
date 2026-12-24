'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, formatDate, MUTED, SectionHeading, SectionShell, useStoreHref, type SectionProps } from '../../../shared';

/** The gym's own articles. */
export default function MarketInsights({ blogs, title, subtitle }: SectionProps & { blogs?: any[] | null }) {
  const href = useStoreHref();
  const { isEditorMode } = useEditableContent();
  const posts = (blogs || []).filter((p) => p?.title && p?.slug).slice(0, 3);
  if (posts.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell>
      <SectionHeading id="insights" title={title} subtitle={subtitle} defaults={{ title: 'Training tips' }}>
        <a href={href('/blog')} className="font-bold underline underline-offset-4">All articles</a>
      </SectionHeading>
      {posts.length === 0 ? <EmptyInEditor>Articles you publish under Blogs appear here</EmptyInEditor> : (
        <ul className="grid gap-8 md:grid-cols-3">
          {posts.map((p) => (
            <li key={p.id}>
              <a href={href(`/blog/${p.slug}`)} className="group block">
                <div className="aspect-video overflow-hidden rounded-3xl bg-neutral-200 dark:bg-neutral-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.coverImage && <img src={p.coverImage} alt="" loading="lazy" className="h-full w-full object-cover" />}
                </div>
                {p.publishedAt && <p className="mt-4 text-sm text-neutral-500 dark:text-neutral-400">{formatDate(p.publishedAt)}</p>}
                <h3 className="mt-1 text-xl font-bold group-hover:underline">{p.title}</h3>
                {p.excerpt && <p className={`mt-2 line-clamp-2 ${MUTED}`}>{p.excerpt}</p>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}
