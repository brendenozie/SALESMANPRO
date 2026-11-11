"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeftIcon,
  HandThumbUpIcon,
  HandThumbDownIcon,
  EyeIcon,
  CalendarIcon,
  CheckCircleIcon,
  TagIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import MainLayout from "@/components/MainLayout";
import LiveSupportModal from "@/components/support/LiveSupportModal";

export default function ArticleDetailPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params?.slug as string;

  const [article, setArticle] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [voted, setVoted] = useState<"yes" | "no" | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    fetch(`/api/support/articles/${slug}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.article) {
          setArticle(data.article);
        } else {
          setArticle(null);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleVote = async (helpful: boolean) => {
    if (voted) return;
    try {
      setVoted(helpful ? "yes" : "no");
      await fetch(`/api/support/articles/${slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ helpful }),
      });
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <MainLayout>
      <div className="min-h-screen bg-[#fafafa] dark:bg-slate-950 pt-28 pb-20 px-6">
        <div className="max-w-4xl mx-auto">
          {/* Breadcrumb / Back */}
          <div className="flex items-center gap-2 mb-8 text-sm font-medium text-slate-500">
            <Link
              href="/help-center"
              className="inline-flex items-center gap-1.5 hover:text-orange-600 transition-colors"
            >
              <ArrowLeftIcon className="w-4 h-4" />
              Help Center
            </Link>
            <span>/</span>
            {article?.category?.name && (
              <>
                <span className="text-slate-600 dark:text-slate-300">
                  {article.category.name}
                </span>
                <span>/</span>
              </>
            )}
            <span className="text-orange-600 truncate max-w-xs">{article?.title || slug}</span>
          </div>

          {loading ? (
            <div className="p-16 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 animate-pulse">
              <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-full w-3/4 mx-auto mb-4" />
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-full w-1/2 mx-auto mb-8" />
              <div className="space-y-3">
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-full" />
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-5/6" />
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-4/6" />
              </div>
            </div>
          ) : !article ? (
            <div className="p-16 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
                Article Not Found
              </h2>
              <p className="text-slate-500 mb-6 text-sm">
                The help guide you are looking for may have been moved or updated.
              </p>
              <Link
                href="/help-center"
                className="px-6 py-3 bg-orange-600 text-white font-bold rounded-2xl hover:bg-orange-700 transition-colors inline-block text-sm"
              >
                Return to Help Center
              </Link>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] p-8 md:p-12 shadow-sm">
              {/* Category Pill */}
              {article.category?.name && (
                <span className="inline-block px-3.5 py-1.5 rounded-full text-xs font-bold bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 mb-4">
                  {article.category.name}
                </span>
              )}

              {/* Title */}
              <h1 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white mb-6">
                {article.title}
              </h1>

              {/* Metadata */}
              <div className="flex flex-wrap items-center gap-6 pb-8 mb-8 border-b border-slate-100 dark:border-slate-800 text-xs text-slate-400 font-medium">
                <span className="flex items-center gap-1.5">
                  <CalendarIcon className="w-4 h-4 text-slate-400" />
                  Updated {new Date(article.updatedAt || article.createdAt).toLocaleDateString()}
                </span>
                <span className="flex items-center gap-1.5">
                  <EyeIcon className="w-4 h-4 text-slate-400" />
                  {article.viewCount} views
                </span>
                {article.authorName && <span>By {article.authorName}</span>}
              </div>

              {/* Summary */}
              {article.summary && (
                <div className="p-5 rounded-2xl bg-orange-50/60 dark:bg-orange-950/20 border border-orange-200/50 dark:border-orange-900/30 text-slate-700 dark:text-slate-300 font-medium text-base mb-8">
                  {article.summary}
                </div>
              )}

              {/* Content Body */}
              <div className="prose dark:prose-invert max-w-none text-slate-700 dark:text-slate-300 leading-relaxed space-y-4 whitespace-pre-wrap font-sans text-base">
                {article.content}
              </div>

              {/* Tags */}
              {article.tags && article.tags.length > 0 && (
                <div className="mt-10 pt-6 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 flex-wrap">
                  <TagIcon className="w-4 h-4 text-slate-400" />
                  {article.tags.map((tag: string) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Feedback Section */}
              <div className="mt-12 p-8 rounded-3xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-6">
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-base">
                    Was this article helpful?
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Your feedback helps us continuously refine our documentation.
                  </p>
                </div>

                {voted ? (
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 rounded-2xl">
                    <CheckCircleIcon className="w-5 h-5" />
                    Thank you for your feedback!
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleVote(true)}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-orange-500 hover:text-orange-600 font-bold text-sm text-slate-700 dark:text-slate-200 transition-all shadow-sm"
                    >
                      <HandThumbUpIcon className="w-4 h-4 text-emerald-500" />
                      Yes
                    </button>
                    <button
                      onClick={() => handleVote(false)}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-rose-500 hover:text-rose-600 font-bold text-sm text-slate-700 dark:text-slate-200 transition-all shadow-sm"
                    >
                      <HandThumbDownIcon className="w-4 h-4 text-rose-500" />
                      No
                    </button>
                  </div>
                )}
              </div>

              {/* Escalation Banner */}
              <div className="mt-8 p-8 rounded-3xl bg-slate-900 text-white flex flex-col md:flex-row items-center justify-between gap-6">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <SparklesIcon className="w-5 h-5 text-orange-400" />
                    <h4 className="text-xl font-bold">Still need personalized assistance?</h4>
                  </div>
                  <p className="text-slate-400 text-sm max-w-md">
                    Our technical support team is online and ready to assist you right now.
                  </p>
                </div>
                <button
                  onClick={() => setIsModalOpen(true)}
                  className="px-6 py-3.5 bg-orange-600 text-white font-bold rounded-2xl hover:bg-orange-700 transition-colors shadow-lg shadow-orange-900/30 text-sm whitespace-nowrap"
                >
                  Start Live Chat
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <LiveSupportModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        initialTopic={article?.title}
      />
    </MainLayout>
  );
}

