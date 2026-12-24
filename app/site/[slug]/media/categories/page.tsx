"use client";

import React from "react";
import { useStoreContext } from "@/contexts/StoreContext";
import { mediaCategories } from "@/components/site/layouts/MediaLayout/body/components/EnhancedCategoriesSection";
import { useMediaCatalogue, useMediaHref } from "@/components/site/layouts/MediaLayout/shared";

export default function MediaCategoriesPage() {
  const { storeFormData } = useStoreContext();
  const store = (storeFormData || {}) as any;
  const href = useMediaHref();
  const { items, loading } = useMediaCatalogue(store.slug);
  const categories = mediaCategories(store.StoreCategory, items);

  return (
    <main className="min-h-screen bg-white pb-16 pt-28 text-slate-900 dark:bg-slate-950 dark:text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Categories</h1>
        {categories.length === 0 ? (
          <p className="mt-6 text-slate-600 dark:text-slate-400">
            {loading ? "Loading..." : <>No categories yet. <a className="font-semibold underline" href={href("/media/products")}>Browse everything</a></>}
          </p>
        ) : (
          <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => (
              <li key={c.name}>
                <a href={href(`/media/products?category=${encodeURIComponent(c.name)}`)} className="group relative flex aspect-video items-end overflow-hidden rounded-xl bg-slate-700">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.image && <img src={c.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                  <span className="relative p-5 text-lg font-semibold text-white">{c.name}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
