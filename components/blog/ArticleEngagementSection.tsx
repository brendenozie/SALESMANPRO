"use client";

import React, { useEffect, useState } from "react";
import {
  HandThumbUpIcon,
  BookmarkIcon,
  ChatBubbleLeftRightIcon,
  FlagIcon,
  ShareIcon,
} from "@heroicons/react/24/outline";

interface CommentItem {
  id: string;
  parentId: string | null;
  authorName: string;
  content: string;
  likes: number;
  createdAt: string;
}

interface ArticleEngagementProps {
  blogId: string;
  blogTitle: string;
  storeSlug: string;
  initialLikes?: number;
}

function getVisitorId(): string {
  if (typeof window === "undefined") return "ssr";
  const key = "salesmanpro_reader_vid";
  let id = localStorage.getItem(key);
  if (!id) {
    id = `vid_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export default function ArticleEngagementSection({
  blogId,
  blogTitle,
  storeSlug,
  initialLikes = 0,
}: ArticleEngagementProps) {
  const [reactionsCount, setReactionsCount] = useState(initialLikes);
  const [hasReacted, setHasReacted] = useState(false);
  const [hasBookmarked, setHasBookmarked] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [authorName, setAuthorName] = useState("");
  const [content, setContent] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterStatus, setNewsletterStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!storeSlug || !blogId) return;
    const vid = getVisitorId();

    fetch(`/api/site/${encodeURIComponent(storeSlug)}/blog/${blogId}/engage?visitorId=${encodeURIComponent(vid)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setReactionsCount(d.reactionsCount ?? initialLikes);
          setHasReacted(Boolean(d.hasReacted));
          setHasBookmarked(Boolean(d.hasBookmarked));
        }
      })
      .catch(() => {});

    fetch(`/api/site/${encodeURIComponent(storeSlug)}/blog/${blogId}/comments`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.comments)) setComments(d.comments);
      })
      .catch(() => {});
  }, [blogId, storeSlug, initialLikes]);

  const toggleEngage = async (action: "react" | "bookmark") => {
    const vid = getVisitorId();
    const res = await fetch(`/api/site/${encodeURIComponent(storeSlug)}/blog/${blogId}/engage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, visitorId: vid, type: "LIKE" }),
    });
    const data = await res.json();
    if (data.success) {
      if (action === "react") {
        setHasReacted(data.active);
        setReactionsCount(data.reactionsCount);
      } else {
        setHasBookmarked(data.active);
      }
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(storeSlug)}/blog/${blogId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorName: authorName.trim() || "Guest Reader",
          content: content.trim(),
          parentId: replyTo,
        }),
      });
      const data = await res.json();
      if (data.success && data.comment) {
        setComments((prev) => [...prev, data.comment]);
        setContent("");
        setReplyTo(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReport = async (commentId: string) => {
    await fetch(`/api/site/${encodeURIComponent(storeSlug)}/blog/${blogId}/comments`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId, reason: "Reader flagged" }),
    });
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    const res = await fetch(`/api/site/${encodeURIComponent(storeSlug)}/newsletter/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: newsletterEmail.trim(), consentSource: "article_footer" }),
    });
    const data = await res.json();
    setNewsletterStatus(res.ok ? "Subscribed to future articles!" : data.error || "Failed to subscribe");
    if (res.ok) setNewsletterEmail("");
  };

  const currentUrl = typeof window !== "undefined" ? window.location.href : "";
  const rootComments = comments.filter((c) => !c.parentId);
  const repliesByParent = new Map<string, CommentItem[]>();
  for (const c of comments) {
    if (c.parentId) {
      const arr = repliesByParent.get(c.parentId) || [];
      arr.push(c);
      repliesByParent.set(c.parentId, arr);
    }
  }

  return (
    <section className="mt-16 pt-8 border-t border-slate-800 space-y-10">
      {/* Action Bar: React, Bookmark, Share */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => toggleEngage("react")}
            className={`px-4 py-2 rounded-lg border text-xs font-mono flex items-center gap-2 transition ${
              hasReacted
                ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700"
            }`}
          >
            <HandThumbUpIcon className="w-4 h-4" />
            {reactionsCount} {reactionsCount === 1 ? "Like" : "Likes"}
          </button>

          <button
            type="button"
            onClick={() => toggleEngage("bookmark")}
            className={`px-4 py-2 rounded-lg border text-xs font-mono flex items-center gap-2 transition ${
              hasBookmarked
                ? "bg-indigo-500/15 border-indigo-500/40 text-indigo-300"
                : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700"
            }`}
          >
            <BookmarkIcon className="w-4 h-4" />
            {hasBookmarked ? "Bookmarked" : "Bookmark"}
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`${blogTitle} ${currentUrl}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded bg-emerald-950/60 border border-emerald-800/50 text-emerald-300 hover:bg-emerald-900/50"
          >
            WhatsApp
          </a>
          <a
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(blogTitle)}&url=${encodeURIComponent(currentUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
          >
            X
          </a>
          <a
            href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(currentUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
          >
            LinkedIn
          </a>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(currentUrl);
              setShareCopied(true);
              setTimeout(() => setShareCopied(false), 2000);
            }}
            className="px-3 py-1.5 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white flex items-center gap-1"
          >
            <ShareIcon className="w-3.5 h-3.5" />
            {shareCopied ? "Copied!" : "Copy"}
          </button>
        </div>
      </div>

      {/* Inline Newsletter Subscription */}
      <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-6">
        <h3 className="text-base font-bold text-white mb-1">Subscribe to the Newsletter</h3>
        <p className="text-xs text-slate-400 mb-4">Get new articles and updates delivered directly to your inbox.</p>
        <form onSubmit={handleNewsletter} className="flex flex-col sm:flex-row gap-2">
          <input
            type="email"
            required
            value={newsletterEmail}
            onChange={(e) => setNewsletterEmail(e.target.value)}
            placeholder="you@example.com"
            className="flex-1 rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs uppercase tracking-wider"
          >
            Subscribe
          </button>
        </form>
        {newsletterStatus && <p className="mt-2 text-xs text-emerald-400">{newsletterStatus}</p>}
      </div>

      {/* Comments & Threaded Replies */}
      <div>
        <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
          <ChatBubbleLeftRightIcon className="w-5 h-5 text-amber-400" />
          Discussion ({comments.length})
        </h3>

        <form onSubmit={handleCommentSubmit} className="space-y-3 mb-8 bg-slate-900/50 border border-slate-800 rounded-xl p-4">
          {replyTo && (
            <div className="flex items-center justify-between text-xs text-amber-400">
              <span>Replying to comment</span>
              <button type="button" onClick={() => setReplyTo(null)} className="underline">
                Cancel reply
              </button>
            </div>
          )}
          <input
            type="text"
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder="Your name (optional if signed in)"
            className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500"
          />
          <textarea
            required
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Share your thoughts..."
            className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500"
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50"
          >
            {submitting ? "Posting..." : replyTo ? "Post Reply" : "Post Comment"}
          </button>
        </form>

        <div className="space-y-4">
          {rootComments.length === 0 && (
            <p className="text-xs text-slate-500 font-mono">No comments yet. Be the first to join the discussion.</p>
          )}
          {rootComments.map((c) => (
            <div key={c.id} className="rounded-xl bg-slate-900/40 border border-slate-800/80 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">{c.authorName}</span>
                <span className="text-slate-500 font-mono">{new Date(c.createdAt).toLocaleDateString()}</span>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">{c.content}</p>
              <div className="flex items-center gap-4 text-xs text-slate-500">
                <button type="button" onClick={() => setReplyTo(c.id)} className="hover:text-amber-400">
                  Reply
                </button>
                <button
                  type="button"
                  onClick={() => handleReport(c.id)}
                  className="hover:text-rose-400 flex items-center gap-1"
                >
                  <FlagIcon className="w-3.5 h-3.5" /> Report
                </button>
              </div>

              {(repliesByParent.get(c.id) || []).map((r) => (
                <div key={r.id} className="ml-6 pl-4 border-l border-slate-800 space-y-1 pt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">{r.authorName}</span>
                    <span className="text-slate-500 font-mono">{new Date(r.createdAt).toLocaleDateString()}</span>
                  </div>
                  <p className="text-sm text-slate-400">{r.content}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

