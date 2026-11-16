"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  BookOpenIcon,
  PlusIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";

export default function SupportKnowledgeBaseAdminPage() {
  const [articles, setArticles] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [artRes, catRes] = await Promise.all([
        fetch("/api/support/articles?limit=100"),
        fetch("/api/support/categories"),
      ]);
      const artData = await artRes.json();
      const catData = await catRes.json();
      if (artData.success) setArticles(artData.articles || []);
      if (catData.success) {
        setCategories(catData.categories || []);
        if (!categoryId && catData.categories?.[0]?.id) {
          setCategoryId(catData.categories[0].id);
        }
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load KB data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !slug || !content || !categoryId || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/support/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          slug,
          categoryId,
          summary,
          content,
          tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setTitle("");
        setSlug("");
        setSummary("");
        setContent("");
        setTags("");
        loadData();
      } else {
        setError(data.error || "Failed to publish article");
      }
    } catch (err: any) {
      setError(err?.message || "Failed to publish article");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (articleSlug: string) => {
    try {
      const res = await fetch(`/api/support/articles/${articleSlug}`, {
        method: "DELETE",
      });
      if (res.ok) loadData();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/super-admin/support"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-orange-600 mb-2"
        >
          <ArrowLeftIcon className="w-3.5 h-3.5" />
          Back to Support Desk
        </Link>
        <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2">
          <BookOpenIcon className="w-7 h-7 text-orange-600" />
          Knowledge Base CMS
        </h1>
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-bold">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
        >
          <h2 className="font-bold text-sm flex items-center gap-1.5">
            <PlusIcon className="w-4 h-4 text-orange-600" />
            Publish New Help Article
          </h2>

          <input
            type="text"
            required
            placeholder="Article Title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!slug) {
                setSlug(
                  e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/(^-|-$)/g, "")
                );
              }
            }}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs outline-none"
          />

          <input
            type="text"
            required
            placeholder="url-slug"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs font-mono outline-none"
          />

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs outline-none"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Short summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs outline-none"
          />

          <textarea
            rows={6}
            required
            placeholder="Markdown content..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs outline-none"
          />

          <input
            type="text"
            placeholder="Tags (comma-separated, e.g. pos, mpesa, receipt)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs outline-none"
          />

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 bg-orange-600 text-white text-xs font-bold rounded-xl hover:bg-orange-700 disabled:opacity-50"
          >
            {saving ? "Publishing..." : "Publish Article"}
          </button>
        </form>

        <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading articles...</div>
          ) : (
            articles.map((a) => (
              <div key={a.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <Link
                    href={`/help-center/${a.slug}`}
                    target="_blank"
                    className="font-bold text-sm hover:text-orange-600"
                  >
                    {a.title}
                  </Link>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    /{a.slug} • {a.category?.name} • {a.viewCount} views • {a.helpfulVotes} helpful
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(a.slug)}
                  className="p-2 text-slate-400 hover:text-rose-600"
                  title="Delete article"
                >
                  <TrashIcon className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
