'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, formatDay, SectionHeading, SectionShell, useStoreHref, type SectionProps } from '../../../shared';

/** The store's own articles. */
export default function MarketInsights({ blogPosts, title, subtitle }: SectionProps & { blogPosts?: any[] | null }) {
  const href = useStoreHref();
  const { isEditorMode } = useEditableContent();
  const posts = (blogPosts || []).filter((p) => p?.title && p?.slug).slice(0, 3);
  if (posts.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell>
      <SectionHeading id="marketInsights" title={title} subtitle={subtitle} defaults={{ badge: 'Travel notes', title: 'Guides and stories' }}>
        <a href={href('/blog')} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">All articles →</a>
      </SectionHeading>
      {posts.length === 0 ? (
        <EmptyInEditor>Articles you publish under Blog &amp; Content appear here</EmptyInEditor>
      ) : (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {posts.map((p) => (
            <a key={p.id} href={href(`/blog/${p.slug}`)} className="group overflow-hidden rounded-[2rem] border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="h-52 overflow-hidden bg-slate-200 dark:bg-slate-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.coverImage && <img src={p.coverImage} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />}
              </div>
              <div className="p-6">
                {p.publishedAt && <p className="text-sm text-slate-500 dark:text-slate-400">{formatDay(p.publishedAt)}</p>}
                <h3 className="mt-1 line-clamp-2 font-serif text-xl font-bold text-slate-900 dark:text-white">{p.title}</h3>
                {p.excerpt && <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{p.excerpt}</p>}
              </div>
            </a>
          ))}
        </div>
      )}
    </SectionShell>
  );
}
