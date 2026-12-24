"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { MediaCard, useMediaHref, type MediaCardData } from "@/components/site/layouts/MediaLayout/shared";

interface Props {
  items: MediaCardData[];
  total: number;
  page: number;
  pages: number;
  search: string;
  category: string;
  type: string;
  tabs: Array<{ key: string; label: string }>;
}

export default function CatalogueView({ items, total, page, pages, search, category, type, tabs }: Props) {
  const href = useMediaHref();
  const router = useRouter();
  const [text, setText] = useState(search);
  const link = (change: Partial<Record<"type" | "search" | "category" | "page", string>>) => {
    const q = new URLSearchParams();
    for (const [key, value] of Object.entries({ type, search, category, page: "", ...change })) if (value && value !== "ALL") q.set(key, value);
    return href(`/media/products${q.size ? `?${q}` : ""}`);
  };

  return (
    <main className="min-h-screen bg-white pb-16 pt-28 dark:bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{category || "Browse"}</h1>
            <p className="mt-1 text-slate-600 dark:text-slate-400">
              {total} {total === 1 ? "item" : "items"}
              {search && ` for “${search}”`}
            </p>
          </div>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(link({ search: text.trim() }));
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1 md:w-72">
              <MagnifyingGlassIcon aria-hidden="true" className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={100}
                aria-label="Search"
                placeholder="Search"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <button type="submit" className="rounded-lg bg-slate-900 px-5 font-semibold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">
              Search
            </button>
          </form>
        </div>

        <nav aria-label="Type" className="mt-6 flex gap-2 overflow-x-auto pb-2">
          {tabs.map((tab) => {
            const active = tab.key === type;
            return (
              <a
                key={tab.key}
                href={link({ type: tab.key })}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                    : "border-slate-300 text-slate-700 hover:border-slate-500 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                {tab.label}
              </a>
            );
          })}
          {(search || category) && (
            <a href={href("/media/products")} className="shrink-0 px-3 py-2 text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
              Clear filters
            </a>
          )}
        </nav>

        {items.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-slate-300 p-12 text-center dark:border-slate-700">
            <p className="font-semibold text-slate-900 dark:text-white">{search || category || type !== "ALL" ? "Nothing matches" : "Nothing published yet"}</p>
            <p className="mt-1 text-slate-600 dark:text-slate-400">
              {search || category || type !== "ALL" ? "Try another word, or clear the filters." : "Please check back soon."}
            </p>
          </div>
        ) : (
          <ul className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((item) => (
              <li key={`${item.contentType}-${item.id}`}>
                <MediaCard item={item} href={href(item.path)} />
              </li>
            ))}
          </ul>
        )}

        {pages > 1 && (
          <nav aria-label="Pages" className="mt-10 flex items-center justify-center gap-4 text-sm">
            {page > 1 ? (
              <a href={link({ page: String(page - 1) })} className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300">
                Previous
              </a>
            ) : null}
            <span className="text-slate-600 dark:text-slate-400">
              Page {page} of {pages}
            </span>
            {page < pages ? (
              <a href={link({ page: String(page + 1) })} className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300">
                Next
              </a>
            ) : null}
          </nav>
        )}
      </div>
    </main>
  );
}
