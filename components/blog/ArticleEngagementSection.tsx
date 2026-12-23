"use client";

import React, { useEffect, useState } from "react";
import { formatArticleDate } from "@/components/blog/formatDate";
import { useSession } from "next-auth/react";
import NewsletterForm from "./NewsletterForm";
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
  /** Reader telemetry, sent when the reader adds a like or bookmark or shares. */
  onLike?: () => void;
  onBookmark?: () => void;
  onShare?: () => void;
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
  onLike,
  onBookmark,
  onShare,
}: ArticleEngagementProps) {
  const { data: session } = useSession();
  const [reactionsCount, setReactionsCount] = useState(initialLikes);
  const [hasReacted, setHasReacted] = useState(false);
  const [hasBookmarked, setHasBookmarked] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [authorName, setAuthorName] = useState("");
  const [content, setContent] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [authorEmail, setAuthorEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [reported, setReported] = useState<string[]>([]);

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
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(storeSlug)}/blog/${blogId}/engage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, visitorId: getVisitorId() }),
      });
      const data = await res.json();
      if (!data.success) throw new Error();
      if (action === "react") {
        setHasReacted(data.active);
        setReactionsCount(data.reactionsCount);
        if (data.active) onLike?.();
      } else {
        setHasBookmarked(data.active);
        if (data.active) onBookmark?.();
      }
    } catch {
      setFeedback({ ok: false, text: "That was not saved. Please try again." });
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(storeSlug)}/blog/${blogId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorName: authorName.trim() || undefined,
          authorEmail: authorEmail.trim() || undefined,
          content: content.trim(),
          parentId: replyTo,
          website,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || data.message);
      if (data.comment) setComments((prev) => [...prev, data.comment]);
      setFeedback({ ok: true, text: data.message });
      setContent("");
      setReplyTo(null);
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || "Your comment was not sent. Please try again." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReport = async (commentId: string) => {
    const res = await fetch(`/api/site/${encodeURIComponent(storeSlug)}/blog/${blogId}/comments`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId, reason: "Reader flagged" }),
    }).catch(() => null);
    if (res?.ok) setReported((prev) => [...prev, commentId]);
    else setFeedback({ ok: false, text: "The report was not sent. Please try again." });
  };

  // Set after mount so the server and the browser render the same links.
  const [currentUrl, setCurrentUrl] = useState("");
  useEffect(() => setCurrentUrl(window.location.href), []);
  const visibleIds = new Set(comments.map((c) => c.id));
  // A reply whose parent was hidden still shows, on its own.
  const rootComments = comments.filter((c) => !c.parentId || !visibleIds.has(c.parentId));
  const repliesByParent = new Map<string, CommentItem[]>();
  for (const c of comments) {
    if (c.parentId) {
      const arr = repliesByParent.get(c.parentId) || [];
      arr.push(c);
      repliesByParent.set(c.parentId, arr);
    }
  }

  return (
    <section className="mt-16 pt-8 border-t border-slate-200 dark:border-slate-800 space-y-10">
      {/* Action Bar: React, Bookmark, Share */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-pressed={hasReacted}
            onClick={() => toggleEngage("react")}
            className={`px-4 py-2 rounded-lg border text-xs font-mono flex items-center gap-2 transition ${
              hasReacted
                ? "bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300"
                : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
            }`}
          >
            <HandThumbUpIcon className="w-4 h-4" />
            {reactionsCount} {reactionsCount === 1 ? "Like" : "Likes"}
          </button>

          <button
            type="button"
            aria-pressed={hasBookmarked}
            onClick={() => toggleEngage("bookmark")}
            className={`px-4 py-2 rounded-lg border text-xs font-mono flex items-center gap-2 transition ${
              hasBookmarked
                ? "bg-indigo-500/15 border-indigo-500/40 text-indigo-700 dark:text-indigo-300"
                : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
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
            onClick={onShare}
            className="px-3 py-1.5 rounded bg-emerald-50/60 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/50"
          >
            WhatsApp
          </a>
          <a
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(blogTitle)}&url=${encodeURIComponent(currentUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onShare}
            className="px-3 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            X
          </a>
          <a
            href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(currentUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onShare}
            className="px-3 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            LinkedIn
          </a>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(currentUrl);
              onShare?.();
              setShareCopied(true);
              setTimeout(() => setShareCopied(false), 2000);
            }}
            className="px-3 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-1"
          >
            <ShareIcon className="w-3.5 h-3.5" />
            {shareCopied ? "Copied!" : "Copy"}
          </button>
        </div>
      </div>

      {/* Inline Newsletter Subscription */}
      <div className="rounded-2xl bg-slate-50/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-6">
        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">Get new articles by email</h3>
        <NewsletterForm source="article_footer" storeSlug={storeSlug} />
      </div>

      {/* Comments & Threaded Replies */}
      <div>
        <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <ChatBubbleLeftRightIcon className="w-5 h-5 text-amber-700 dark:text-amber-400" />
          Comments ({comments.length})
        </h3>

        <form onSubmit={handleCommentSubmit} className="space-y-3 mb-8 bg-slate-50/50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          {replyTo && (
            <div className="flex items-center justify-between text-xs text-amber-700 dark:text-amber-400">
              <span>Replying to {comments.find((c) => c.id === replyTo)?.authorName || "a comment"}</span>
              <button type="button" onClick={() => setReplyTo(null)} className="underline">
                Cancel reply
              </button>
            </div>
          )}
          {session?.user ? (
            <p className="text-xs text-slate-600 dark:text-slate-400">Commenting as {session.user.name || session.user.email}</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                maxLength={80}
                autoComplete="name"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Your name"
                aria-label="Your name"
                className="w-full rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
              />
              <input
                type="email"
                maxLength={120}
                autoComplete="email"
                value={authorEmail}
                onChange={(e) => setAuthorEmail(e.target.value)}
                placeholder="Email for replies (optional, not shown)"
                aria-label="Email for replies, optional and not shown"
                className="w-full rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
              />
            </div>
          )}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }}
          />
          <textarea
            required
            rows={3}
            maxLength={2000}
            aria-label="Your comment"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Share your thoughts..."
            className="w-full rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50"
          >
            {submitting ? "Sending..." : replyTo ? "Post reply" : "Post comment"}
          </button>
          {feedback && (
            <p role="status" className={`text-sm ${feedback.ok ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
              {feedback.text}
            </p>
          )}
        </form>

        <div className="space-y-4">
          {rootComments.length === 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">No comments yet. Be the first to join the discussion.</p>
          )}
          {rootComments.map((c) => (
            <div key={c.id} className="rounded-xl bg-slate-50/40 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800/80 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">{c.authorName}</span>
                <span className="text-slate-500 dark:text-slate-400 font-mono">{formatArticleDate(c.createdAt)}</span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{c.content}</p>
              <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <button type="button" onClick={() => setReplyTo(c.id)} className="hover:text-amber-700 dark:hover:text-amber-400">
                  Reply
                </button>
                <button
                  type="button"
                  disabled={reported.includes(c.id)}
                  onClick={() => handleReport(c.id)}
                  className="hover:text-rose-700 dark:hover:text-rose-400 flex items-center gap-1"
                >
                  <FlagIcon className="w-3.5 h-3.5" /> {reported.includes(c.id) ? "Reported" : "Report"}
                </button>
              </div>

              {(repliesByParent.get(c.id) || []).map((r) => (
                <div key={r.id} className="ml-6 pl-4 border-l border-slate-200 dark:border-slate-800 space-y-1 pt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{r.authorName}</span>
                    <span className="text-slate-500 dark:text-slate-400 font-mono">{formatArticleDate(r.createdAt)}</span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{r.content}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

