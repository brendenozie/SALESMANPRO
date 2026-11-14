"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import useSWR from "swr";
import { ThemeTokens } from "@/types/website-builder";
import { ArrowRightIcon, DocumentTextIcon } from "@heroicons/react/24/outline";

interface BlogFeedSectionProps {
  content: {
    title?: string;
    subtitle?: string;
    limit?: number;
    category?: string;
    viewAllText?: string;
    viewAllUrl?: string;
  };
  theme: ThemeTokens;
  companyId?: string;
  isEditorPreview?: boolean;
}

const fetcher = (url: string) => fetch(url).then((res) => res.json());

export default function BlogFeedSection({
  content,
  theme,
  companyId,
  isEditorPreview = false,
}: BlogFeedSectionProps) {
  const {
    title = "Latest Articles & Guides",
    subtitle = "Insights, updates, and stories from our editorial team.",
    limit = 3,
    category,
    viewAllText = "View All Articles",
    viewAllUrl = "/blog/listings",
  } = content || {};

  const apiUrl = companyId ? `/api/site/blogs?id=${encodeURIComponent(companyId)}` : null;
  const { data } = useSWR(apiUrl, fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 30000,
  });

  const articles = useMemo(() => {
    const raw = Array.isArray(data?.blogs) ? data.blogs : Array.isArray(data?.data) ? data.data : [];
    const filtered = category
      ? raw.filter((b: any) => Array.isArray(b.categories) && b.categories.includes(category))
      : raw;
    if (filtered.length > 0) return filtered.slice(0, limit);

    if (isEditorPreview) {
      return [
        {
          id: "preview-1",
          slug: "sample-article-1",
          title: "Sample Editorial Article",
          excerpt: "Published articles from your Blog CMS will automatically appear here.",
          categories: ["Insights"],
          publishedAt: new Date().toISOString(),
        },
        {
          id: "preview-2",
          slug: "sample-article-2",
          title: "Customer Success Guide",
          excerpt: "Connect your readers to product guides, news, and announcements.",
          categories: ["Guides"],
          publishedAt: new Date().toISOString(),
        },
        {
          id: "preview-3",
          slug: "sample-article-3",
          title: "Industry Trends & Updates",
          excerpt: "Keep your website visitors engaged with fresh stories.",
          categories: ["News"],
          publishedAt: new Date().toISOString(),
        },
      ].slice(0, limit);
    }
    return [];
  }, [data, category, limit, isEditorPreview]);

  if (articles.length === 0) return null;

  return (
    <section
      className="py-14 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto"
      style={{ color: theme?.textColor }}
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{title}</h2>
          {subtitle && (
            <p className="text-sm opacity-75 mt-1.5 max-w-2xl">{subtitle}</p>
          )}
        </div>
        <Link
          href={viewAllUrl}
          className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline shrink-0"
          style={{ color: theme?.primaryColor || "#F43F5E" }}
        >
          {viewAllText} <ArrowRightIcon className="w-4 h-4" />
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {articles.map((article: any) => (
          <Link
            key={article.id}
            href={`/blog/listings/${article.slug || article.id}`}
            className="group rounded-2xl border overflow-hidden flex flex-col transition-shadow hover:shadow-lg"
            style={{
              borderColor: theme?.borderColor || "#E2E8F0",
              backgroundColor: theme?.surfaceColor || "#F8FAFC",
            }}
          >
            <div className="aspect-[16/10] bg-slate-900/10 overflow-hidden flex items-center justify-center">
              {article.coverImage ? (
                <img
                  src={article.coverImage}
                  alt={article.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              ) : (
                <DocumentTextIcon className="w-10 h-10 opacity-30" />
              )}
            </div>
            <div className="p-5 flex-1 flex flex-col">
              {article.categories?.[0] && (
                <span
                  className="text-[11px] font-bold uppercase tracking-wider mb-1.5"
                  style={{ color: theme?.primaryColor || "#F43F5E" }}
                >
                  {article.categories[0]}
                </span>
              )}
              <h3 className="text-base font-bold leading-snug mb-2 group-hover:underline">
                {article.title}
              </h3>
              {article.excerpt && (
                <p className="text-xs opacity-75 line-clamp-2 mb-4">{article.excerpt}</p>
              )}
              <span className="mt-auto text-xs font-semibold inline-flex items-center gap-1 opacity-80 group-hover:opacity-100">
                Read Article <ArrowRightIcon className="w-3.5 h-3.5" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

