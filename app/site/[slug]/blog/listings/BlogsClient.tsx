"use client";

import React, { useState } from "react";
import { formatArticleDate } from "@/components/blog/formatDate";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { 
  EyeIcon, 
  HandThumbUpIcon, 
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowLongRightIcon
} from "@heroicons/react/24/outline";
import Link from "next/link";

export type BlogItem = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  coverImage: string | null;
  categories: string[];
  category: string | null;
  subCategory: string | null;
  tags: string[];
  author: { name: string; profileImage?: string } | null;
  publishedAt: string | null;
  views: number;
  likes: number;
  createdAt: string;
  updatedAt: string;
};

interface BlogsClientProps {
  companyId: string;
  blogs: BlogItem[];
  categoriesData: any[];
  initialSearch?: string;
  initialCategory?: string;
  initialTag?: string;
  initialAuthor?: string;
  storeName?: string;
  totalItems: number;
  totalPages: number;
  currentPage: number;
  perPage: number;
}

export default function BlogsClient({
  companyId,
  blogs,
  categoriesData = [],
  initialSearch = "",
  initialCategory = "",
  initialTag = "",
  initialAuthor = "",
  storeName = "",
  totalItems,
  totalPages,
  currentPage,
}: BlogsClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState(initialSearch);
  const articleBasePath = (pathname || "/blog/listings").replace(/\/$/, "");

  const updateFilters = (updates: { q?: string; category?: string; tag?: string; author?: string }) => {
    const params = new URLSearchParams(searchParams.toString());
    if (updates.q !== undefined) {
      if (updates.q.trim()) params.set("q", updates.q.trim());
      else params.delete("q");
    }
    if (updates.category !== undefined) {
      if (updates.category) params.set("category", updates.category);
      else params.delete("category");
    }
    if (updates.tag !== undefined) {
      if (updates.tag) params.set("tag", updates.tag);
      else params.delete("tag");
    }
    if (updates.author !== undefined) {
      if (updates.author) params.set("author", updates.author);
      else params.delete("author");
    }
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  };

  const handlePageChange = (pageNumber: number) => {
    if (pageNumber < 1 || pageNumber > totalPages) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", pageNumber.toString());
    router.push(`${pathname}?${params.toString()}`);
  };

  // Extract the top featured article if present on page 1 to create an immediate focal point
  const featuredBlog = currentPage === 1 && blogs.length > 0 ? blogs[0] : null;
  const gridBlogs = featuredBlog ? blogs.slice(1) : blogs;

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 py-20 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-6xl mx-auto">
        
        {/* ===== VISITOR VIEWPORT HEADER ===== */}
        <div className="flex flex-col items-start pb-12 mb-12 border-b border-slate-200 dark:border-slate-900">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-1 h-1 rounded-full bg-slate-200 dark:bg-slate-700" />
            <span className="text-[10px] font-mono tracking-widest text-slate-500 dark:text-slate-400 uppercase">
              {storeName}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
            Articles
          </h1>

          {/* Search & Category Discovery Bar */}
          <div className="w-full mt-6 flex flex-col gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateFilters({ q: searchInput });
              }}
              className="flex flex-col sm:flex-row gap-2 max-w-xl"
            >
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search articles"
                maxLength={200}
                placeholder="Search articles, topics, or keywords..."
                className="flex-1 px-4 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold uppercase tracking-wider transition-colors"
              >
                Search
              </button>
              {(initialSearch || initialCategory || initialTag || initialAuthor) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    updateFilters({ q: "", category: "", tag: "", author: "" });
                  }}
                  className="px-4 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  Clear
                </button>
              )}
            </form>

            {(initialSearch || initialTag || initialAuthor || initialCategory) && (
              <p role="status" className="text-sm text-slate-600 dark:text-slate-400">
                {totalItems} {totalItems === 1 ? "article" : "articles"}
                {initialSearch ? ` matching “${initialSearch}”` : ""}
                {initialCategory ? ` in ${initialCategory}` : ""}
                {initialTag ? ` tagged ${initialTag}` : ""}
                {initialAuthor ? ` by ${initialAuthor}` : ""}
              </p>
            )}

            {categoriesData.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateFilters({ category: "" })}
                  className={`px-3 py-1 rounded-full text-xs font-mono uppercase tracking-wider border transition-colors ${
                    !initialCategory
                      ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white font-bold"
                      : "bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  All
                </button>
                {categoriesData.map((cat: any) => {
                  const label = typeof cat === "string" ? cat : cat.displayName || cat.name || "";
                  if (!label) return null;
                  const active = initialCategory.toLowerCase() === label.toLowerCase();
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => updateFilters({ category: active ? "" : label })}
                      className={`px-3 py-1 rounded-full text-xs font-mono uppercase tracking-wider border transition-colors ${
                        active
                          ? "bg-amber-500 text-slate-950 border-amber-500 font-bold"
                          : "bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
                {initialTag && (
                  <button
                    type="button"
                    onClick={() => updateFilters({ tag: "" })}
                    className="px-3 py-1 rounded-full text-xs font-mono bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40"
                  >
                    #{initialTag} ✕
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ===== MASTER FEED CONTENT MATRIX ===== */}
        {blogs.length === 0 ? (
          <div className="py-24 text-center border border-slate-200 dark:border-slate-900 bg-white dark:bg-slate-950 rounded">
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tracking-wide uppercase">
              {initialSearch || initialCategory || initialTag || initialAuthor
                ? "No articles match. Try a different search."
                : "No articles published yet. Check back soon."}
            </p>
          </div>
        ) : (
          <div className="space-y-16">
            
            {/* --- HERO LEADING HIGHLIGHT (Only on Page 1) --- */}
            {featuredBlog && (
              <div
                className="group grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pb-16 border-b border-slate-200 dark:border-slate-900"
              >
                {featuredBlog.coverImage && (
                  <Link href={`${articleBasePath}/${featuredBlog.slug || featuredBlog.id}`} className="lg:col-span-7 aspect-[16/10] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-900 rounded overflow-hidden block relative">
                    <img
                      src={featuredBlog.coverImage}
                      alt={featuredBlog.title}
                      className="w-full h-full object-cover transition-all duration-500"
                    />
                  </Link>
                )}

                <div className={`${featuredBlog.coverImage ? "lg:col-span-5" : "lg:col-span-12"} flex flex-col items-start`}>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-3 block">
                    {featuredBlog.categories?.[0] || ''}
                  </div>
                  <Link href={`${articleBasePath}/${featuredBlog.slug || featuredBlog.id}`} className="block group-hover:text-slate-800 dark:group-hover:text-slate-200">
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white mb-4 leading-snug transition-colors">
                      {featuredBlog.title}
                    </h2>
                  </Link>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-6 line-clamp-3">
                    {featuredBlog.excerpt}
                  </p>
                  
                  <div className="w-full flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 pt-4 border-t border-slate-200 dark:border-slate-900/60">
                    <span className="flex items-center gap-1">
                      <CalendarIcon className="h-3.5 w-3.5" />
                      {formatArticleDate(featuredBlog.publishedAt || featuredBlog.createdAt)}
                    </span>
                    <Link 
                      href={`${articleBasePath}/${featuredBlog.slug || featuredBlog.id}`}
                      className="text-slate-900 dark:text-white flex items-center gap-1.5 font-bold tracking-wider uppercase group-hover:gap-2.5 transition-all"
                    >
                      Read Article <ArrowLongRightIcon className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {/* --- GRID GRID REPOSITORIES --- */}
            {gridBlogs.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                {gridBlogs.map((blog) => (
                  <article
                    key={blog.id}
                    className="group flex flex-col items-start"
                  >
                    {blog.coverImage && (
                      <Link href={`${articleBasePath}/${blog.slug || blog.id}`} className="w-full aspect-[16/10] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-900 rounded overflow-hidden mb-4 block relative">
                        <img
                          src={blog.coverImage}
                          alt={blog.title}
                          className="w-full h-full object-cover transition-all duration-300"
                        />
                      </Link>
                    )}

                    <div className="text-[9px] font-mono uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-2">
                      {blog.categories?.[0] || ''}
                    </div>

                    <Link href={`${articleBasePath}/${blog.slug || blog.id}`} className="block">
                      <h3 className="text-sm font-bold tracking-wide text-slate-800 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white transition-colors line-clamp-2 mb-2 leading-snug">
                        {blog.title}
                      </h3>
                    </Link>

                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-4 line-clamp-2">
                      {blog.excerpt}
                    </p>

                    <div className="w-full flex items-center justify-between mt-auto pt-3 border-t border-slate-200 dark:border-slate-900 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1">
                        <CalendarIcon className="h-3.5 w-3.5" />
                        {formatArticleDate(blog.publishedAt || blog.createdAt)}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-0.5"><EyeIcon className="h-3 w-3" aria-label="Views" /> {blog.views}</span>
                        <span className="flex items-center gap-0.5"><HandThumbUpIcon className="h-3 w-3" aria-label="Likes" /> {blog.likes}</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

          </div>
        )}

        {/* ===== STRUCTURAL PAGINATION CONTROL BAR ===== */}
        {totalPages > 1 && (
          <div className="mt-20 flex justify-between items-center bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-900 rounded p-4">
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className="h-8 px-3 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 disabled:pointer-events-none flex items-center gap-1 transition-colors"
            >
              <ChevronLeftIcon className="h-3.5 w-3.5" /> Back
            </button>
            
            <div className="hidden sm:flex items-center gap-1">
              {Array.from({ length: totalPages }).map((_, idx) => {
                const pageNumber = idx + 1;
                const isActive = currentPage === pageNumber;
                return (
                  <button
                    key={idx}
                    onClick={() => handlePageChange(pageNumber)}
                    disabled={isActive}
                    className={`w-8 h-8 rounded text-xs font-mono transition-all border ${
                      isActive
                        ? "bg-slate-100 text-slate-950 border-transparent font-bold"
                        : "bg-white dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-900 hover:border-slate-200 dark:hover:border-slate-800 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {pageNumber}
                  </button>
                );
              })}
            </div>

            <div className="sm:hidden text-xs font-mono text-slate-500 dark:text-slate-400">
              {currentPage} / {totalPages}
            </div>

            <button
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="h-8 px-3 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 disabled:pointer-events-none flex items-center gap-1 transition-colors"
            >
              Next <ChevronRightIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}