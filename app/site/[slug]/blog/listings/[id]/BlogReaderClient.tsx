"use client";

import React, { useState, useEffect, useMemo } from "react";
import { formatArticleDate } from "@/components/blog/formatDate";
import { motion, useScroll, useSpring } from "framer-motion";
import {
  CalendarIcon,
  EyeIcon,
  ChevronLeftIcon,
  LockClosedIcon,
  SparklesIcon,
  ShareIcon,
  CheckCircleIcon,
  ArrowPathIcon
} from "@heroicons/react/24/outline";
import Link from "next/link";
import { resolveBlogMedia } from "@/lib/media/content-media-resolver";
import { useContentTelemetry } from "@/hooks/useContentTelemetry";
import ArticleEngagementSection from "@/components/blog/ArticleEngagementSection";
import { sanitizeArticleHtml } from "@/lib/blog/sanitize";
import { useBlogHref } from "@/components/blog/useBlogHref";

interface BlogReaderClientProps {
  storeSlug?: string;
  /** Members-only article opened without signing in. The body is not in the page. */
  needsSignIn?: boolean;
  signedIn?: boolean;
  relatedBlogs?: Array<{
    id: string;
    title: string;
    slug: string;
    excerpt?: string | null;
    coverImage?: string | null;
    categories?: string[];
    publishedAt?: string | null;
  }>;
  blog: {
    id: string;
    title: string;
    slug: string;
    excerpt: string | null;
    content?: string | null;
    coverImage: string | null;
    categories: string[];
    publishedAt: string | null;
    createdAt: string;
    updatedAt?: string | null;
    tags?: string[];
    readingTimeMinutes?: number | null;
    media?: any;
    views: number;
    likes: number;
    isPremium?: boolean;
    price?: number;
    currency?: string;
    previewExcerpt?: string | null;
    companyId?: string;
    blocks?: Array<{
      id?: string;
      type: string;
      itemType?: "PRODUCT" | "LISTING" | "SERVICE";
      productId?: string;
      title?: string;
      price?: number;
      currency?: string;
      image?: string | null;
      subtitle?: string | null;
      href?: string | null;
      ctaLabel?: string;
    }> | null;
    author: { name: string; profileImage?: string } | null;
  };
}

interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

function buildTocAndInjectIds(sanitizedHtml: string): { htmlWithIds: string; tocItems: TocItem[] } {
  const tocItems: TocItem[] = [];
  const usedIds = new Set<string>();
  const htmlWithIds = sanitizedHtml.replace(
    /<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi,
    (fullMatch, levelStr: string, attrs: string, innerHtml: string) => {
      const text = innerHtml.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      if (!text) return fullMatch;

      const existingIdMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
      let id = existingIdMatch ? existingIdMatch[1] : text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
      if (!id) id = `section-${tocItems.length + 1}`;
      if (usedIds.has(id)) {
        let n = 2;
        while (usedIds.has(`${id}-${n}`)) n++;
        id = `${id}-${n}`;
      }
      usedIds.add(id);

      tocItems.push({ id, text, level: levelStr === "3" ? 3 : 2 });

      if (existingIdMatch) {
        return `<h${levelStr}${attrs}>${innerHtml}</h${levelStr}>`;
      }
      return `<h${levelStr}${attrs} id="${id}" class="scroll-mt-20">${innerHtml}</h${levelStr}>`;
    }
  );
  return { htmlWithIds, tocItems };
}

function ArticleContentWithToc({ rawHtml }: { rawHtml: string }) {
  const { htmlWithIds, tocItems } = useMemo(() => {
    const sanitized = sanitizeArticleHtml(rawHtml);
    return buildTocAndInjectIds(sanitized);
  }, [rawHtml]);

  return (
    <>
      {tocItems.length >= 2 && (
        <aside
          aria-label="Table of Contents"
          className="mb-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-5"
        >
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-3">
            On this page
          </p>
          <ul className="space-y-1.5 text-xs">
            {tocItems.map((item) => (
              <li key={item.id} className={item.level === 3 ? "pl-4" : ""}>
                <a
                  href={`#${item.id}`}
                  className="text-slate-700 dark:text-slate-300 hover:text-amber-700 dark:hover:text-amber-400 transition-colors"
                >
                  {item.text}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      )}
      <article
        className="prose dark:prose-invert prose-slate max-w-none text-slate-700 dark:text-slate-300
          prose-headings:text-slate-900 dark:prose-headings:text-white prose-headings:font-bold
          prose-h2:text-xl prose-h2:border-b prose-h2:border-slate-200 dark:prose-h2:border-slate-900 prose-h2:pb-2 prose-h2:mt-12
          prose-h3:text-lg
          prose-p:text-base prose-p:leading-relaxed prose-p:mb-6 prose-p:text-slate-700 dark:prose-p:text-slate-300
          prose-a:text-amber-700 dark:prose-a:text-amber-400 prose-a:underline hover:prose-a:text-amber-700 dark:hover:prose-a:text-amber-300 prose-a:transition-colors
          prose-code:text-slate-800 dark:prose-code:text-slate-200 prose-code:bg-slate-50 dark:prose-code:bg-slate-900 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-xs prose-code:font-mono
          prose-pre:bg-slate-50 dark:prose-pre:bg-slate-900 prose-pre:border prose-pre:border-slate-200 dark:prose-pre:border-slate-800 prose-pre:rounded-xl prose-pre:p-4
          prose-blockquote:border-l-amber-500 prose-blockquote:text-slate-600 dark:prose-blockquote:text-slate-400 prose-blockquote:italic
          prose-ul:list-disc prose-ol:list-decimal prose-li:text-base prose-li:text-slate-700 dark:prose-li:text-slate-300"
        dangerouslySetInnerHTML={{ __html: htmlWithIds }}
      />
    </>
  );
}

export default function BlogReaderClient({
  blog,
  storeSlug = "",
  relatedBlogs = [],
  needsSignIn = false,
  signedIn = false,
}: BlogReaderClientProps) {
  const media = resolveBlogMedia(blog);
  const href = useBlogHref(storeSlug);
  const goToSignIn = () => {
    window.location.href = `https://auth.salesmanpro.store/signin?callbackUrl=${encodeURIComponent(window.location.href)}`;
  };
  const isPremium = Boolean(blog.isPremium && (blog.price || 0) > 0);

  // Paywall & Access State
  const [hasAccess, setHasAccess] = useState(!isPremium && !needsSignIn);
  const [unlockedContent, setUnlockedContent] = useState<string | null>(
    isPremium ? null : blog.content || null
  );
  const [phone, setPhone] = useState("");
  const [purchasing, setPurchasing] = useState(false);
  const [shareNote, setShareNote] = useState("");
  const [purchaseMessage, setPurchaseMessage] = useState<string | null>(null);
  const [unlockedBlocks, setUnlockedBlocks] = useState<BlogReaderClientProps["blog"]["blocks"]>(blog.blocks);

  // Telemetry Engine Hook
  const {
    recordScrollDepth,
    recordBlogLike,
    recordBlogShare,
    recordBlogBookmark,
    recordBlogPaywallView,
  } = useContentTelemetry({
    blogId: blog.id,
    companyId: blog.companyId,
    channel: "STORE",
  });

  // Reading progress
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001,
  });

  // Check scroll progress for telemetry
  useEffect(() => {
    return scrollYProgress.on("change", (v) => {
      recordScrollDepth(v);
    });
  }, [scrollYProgress, recordScrollDepth]);

  // Check Content Access
  useEffect(() => {
    if (!isPremium) return;

    const checkAccess = async () => {
      try {
        const res = await fetch(`/api/content/access?contentType=BLOG&contentId=${blog.id}`);
        const data = await res.json();
        if (data.hasAccess) {
          if (data.content) setUnlockedContent(data.content);
          if (data.blocks) setUnlockedBlocks(data.blocks);
          setHasAccess(true);
        } else {
          setHasAccess(false);
          recordBlogPaywallView(blog.price);
        }
      } catch {
        setHasAccess(false);
      }
    };

    checkAccess();
  }, [blog.id, isPremium, blog.price, recordBlogPaywallView]);

  // Handle Paywall Unlock
  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blog.companyId) return;

    setPurchasing(true);
    setPurchaseMessage(null);

    try {
      const res = await fetch("/api/content/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentType: "BLOG",
          contentId: blog.id,
          companyId: blog.companyId,
          phoneNumber: phone,
          paymentMethod: "MPESA",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to initiate payment");
      }

      if (data.hasAccess) {
        const accessRes = await fetch(`/api/content/access?contentType=BLOG&contentId=${blog.id}`);
        const accessData = await accessRes.json();
        if (accessData.content) setUnlockedContent(accessData.content);
        if (accessData.blocks) setUnlockedBlocks(accessData.blocks);
        setHasAccess(true);
        setPurchaseMessage("Access granted! Enjoy the full article.");
        return;
      }

      // Async M-Pesa STK Push: poll /api/content/access until callback confirms payment
      setPurchaseMessage("M-Pesa prompt sent to your phone. Waiting for confirmation...");
      for (let attempt = 0; attempt < 20; attempt++) {
        await new Promise((r) => setTimeout(r, 3000));
        const accessRes = await fetch(`/api/content/access?contentType=BLOG&contentId=${blog.id}`);
        const accessData = await accessRes.json();
        if (accessData.hasAccess) {
          if (accessData.content) setUnlockedContent(accessData.content);
          if (accessData.blocks) setUnlockedBlocks(accessData.blocks);
          setHasAccess(true);
          setPurchaseMessage("Payment confirmed! Enjoy the full article.");
          return;
        }
      }
      setPurchaseMessage("Payment prompt sent. If you already paid, refresh in a few seconds.");
    } catch (err: any) {
      setPurchaseMessage(err.message || "Failed to initiate payment");
    } finally {
      setPurchasing(false);
    }
  };

  const handleShare = async () => {
    try {
      if (navigator.share) await navigator.share({ title: blog.title, url: window.location.href });
      else {
        await navigator.clipboard.writeText(window.location.href);
        setShareNote("Link copied");
        setTimeout(() => setShareNote(""), 2500);
      }
      recordBlogShare();
    } catch {
      // The reader closed the share sheet
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 pb-32 pt-20 font-sans relative">
      {/* Reading Progress Bar */}
      <motion.div
        className="fixed top-0 left-0 right-0 h-0.5 bg-amber-500 origin-left z-50 opacity-90 shadow-sm shadow-amber-500/50"
        style={{ scaleX }}
      />

      {/* Nav Context */}
      <nav className="w-full border-b border-slate-200 dark:border-slate-900 bg-white/80 dark:bg-slate-950/80 backdrop-blur sticky top-16 z-30 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto h-14 flex items-center justify-between">
          <Link
            href={href("/blog/listings")}
            className="flex items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors uppercase tracking-wider group"
          >
            <ChevronLeftIcon className="h-3.5 w-3.5 group-hover:-translate-x-0.5 transition-transform" />
            Back to Articles
          </Link>
          <div className="flex items-center gap-4 text-xs font-mono text-slate-500 dark:text-slate-400">
            {isPremium && (
              <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 text-[10px] uppercase font-bold">
                <SparklesIcon className="w-3 h-3" /> Premium
              </span>
            )}
            <button
              onClick={handleShare}
              className="flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <ShareIcon className="w-3.5 h-3.5" /> {shareNote || "Share"}
            </button>
          </div>
        </div>
      </nav>

      {/* Hero Header */}
        <header className="max-w-3xl mx-auto px-4 pt-12 sm:pt-20 pb-8">
          {/* Breadcrumbs */}
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-6">
            <Link href={href("/")} className="hover:text-slate-800 dark:hover:text-slate-200 transition-colors">
              Home
            </Link>
            <span>/</span>
            <Link href={href("/blog/listings")} className="hover:text-slate-800 dark:hover:text-slate-200 transition-colors">
              Articles
            </Link>
            {blog.categories?.[0] && (
              <>
                <span>/</span>
                <Link
                  href={href(`/blog/listings?category=${encodeURIComponent(blog.categories[0])}`)}
                  className="hover:text-slate-800 dark:hover:text-slate-200 transition-colors uppercase"
                >
                  {blog.categories[0]}
                </Link>
              </>
            )}
            <span>/</span>
            <span className="text-slate-600 dark:text-slate-400 truncate max-w-[220px] sm:max-w-xs" aria-current="page">
              {blog.title}
            </span>
          </nav>

          <div className="flex flex-wrap items-center gap-2 mb-4">
            {blog.categories?.map((category) => (
              <span
                key={category}
                className="px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-mono tracking-wider text-slate-600 dark:text-slate-400 uppercase"
              >
                {category}
              </span>
            ))}
            {blog.readingTimeMinutes ? (
              <span className="text-xs text-slate-500 dark:text-slate-400">{blog.readingTimeMinutes} min read</span>
            ) : null}
          </div>

          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-6 leading-tight">
            {blog.title}
          </h1>

          {blog.excerpt && (
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed font-normal mb-8 border-l-2 border-amber-500/60 pl-4">
              {blog.excerpt}
            </p>
          )}

          {/* Metadata Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-slate-200 dark:border-slate-900 text-xs font-mono text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2.5">
              {blog.author?.profileImage && (
                <img
                  src={blog.author.profileImage}
                  alt={blog.author.name}
                  className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-800 object-cover"
                />
              )}
              <Link
                href={href(`/blog/listings?author=${encodeURIComponent(blog.author?.name || "")}`)}
                className="text-slate-700 dark:text-slate-300 font-medium hover:underline"
              >
                By {blog.author?.name || "Editorial Team"}
              </Link>
            </div>

            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1">
                <CalendarIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                {formatArticleDate(blog.publishedAt || blog.createdAt)}
                {blog.updatedAt &&
                blog.publishedAt &&
                new Date(blog.updatedAt).getTime() - new Date(blog.publishedAt).getTime() > 86_400_000
                  ? ` · Updated ${formatArticleDate(blog.updatedAt)}`
                  : ""}
              </span>
              <span className="flex items-center gap-1">
                <EyeIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                {blog.views || 0} {blog.views === 1 ? "view" : "views"}
              </span>
            </div>
          </div>
        </header>

        {/* Cover Image Stage */}
        {blog.coverImage && (
          <div className="max-w-4xl mx-auto px-4 mb-12">
            <div className="w-full aspect-[21/10] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-900 rounded-xl overflow-hidden shadow-2xl relative">
              <img
                src={media.coverUrl}
                alt={blog.media?.coverAlt || blog.title}
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            </div>
          </div>
        )}

        {/* Main Content & Paywall Container */}
        <main className="max-w-3xl mx-auto px-4 relative">
          {hasAccess ? (
          <ArticleContentWithToc
            rawHtml={
              unlockedContent ||
              blog.content ||
              "<p>This article has no text yet.</p>"
            }
          />
          ) : (
            <div className="relative">
              {/* Teaser Preview */}
              <div className="prose dark:prose-invert prose-slate max-w-none text-slate-700 dark:text-slate-300 line-clamp-4">
                <p>
                  {blog.previewExcerpt ||
                    blog.excerpt ||
                    ""}
                </p>
              </div>

              {/* Gradient Mask & Paywall Card */}
              <div className="relative pt-12 pb-8">
                <div className="absolute -top-16 inset-x-0 h-28 bg-gradient-to-t from-white dark:from-slate-950 via-white/90 dark:via-slate-950/90 to-transparent pointer-events-none" />

                <div className="relative bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-xl border border-amber-500/30 rounded-2xl p-8 text-center shadow-2xl overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

                  <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/30 rounded-full flex items-center justify-center mx-auto mb-4 text-amber-700 dark:text-amber-400">
                    <LockClosedIcon className="w-6 h-6" />
                  </div>

                  <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                    {isPremium ? "Paid article" : "For members"}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-6">
                    {isPremium ? (
                      <>
                        Read the full article for a one-time payment of{" "}
                        <strong className="text-amber-700 dark:text-amber-400 font-bold">
                          {blog.currency || "KES"} {(blog.price || 0).toLocaleString()}
                        </strong>
                        .{signedIn ? " Pay with M-Pesa." : " Sign in first, so it is saved to your account."}
                      </>
                    ) : (
                      "Sign in to read this article. It is free."
                    )}
                  </p>

                  {!signedIn ? (
                    <button
                      type="button"
                      onClick={goToSignIn}
                      className="px-6 py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm rounded-lg"
                    >
                      Sign in to continue
                    </button>
                  ) : (
                  <form onSubmit={handleUnlock} className="max-w-sm mx-auto space-y-4">
                    <div>
                      <label className="block text-[11px] font-mono text-slate-600 dark:text-slate-400 mb-1 text-left uppercase">
                        M-Pesa Phone Number
                      </label>
                      <input
                        type="tel"
                        required
                        aria-label="M-Pesa phone number"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="e.g. 0712345678"
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={purchasing}
                      className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold text-xs rounded-lg uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 disabled:opacity-50"
                    >
                      {purchasing ? (
                        <>
                          <ArrowPathIcon className="w-4 h-4 animate-spin" /> Waiting for payment...
                        </>
                      ) : (
                        <>Unlock Full Article ({blog.currency || "KES"} {blog.price})</>
                      )}
                    </button>

                    {purchaseMessage && (
                      <p role="status" className="text-sm text-amber-700 dark:text-amber-400 pt-2">{purchaseMessage}</p>
                    )}
                  </form>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Embedded Shoppable Cards (Products, Marketplace Listings & Services) */}
          {hasAccess && Array.isArray(unlockedBlocks) && unlockedBlocks.some((b) => b?.type === "PRODUCT_EMBED") && (
            <section className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400">
                  Mentioned in this article
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {unlockedBlocks
                  .filter((b) => b?.type === "PRODUCT_EMBED" && b.productId)
                  .map((item, idx) => {
                    const relPath =
                      item.href ||
                      (item.itemType === "SERVICE"
                        ? `/services?serviceId=${item.productId}`
                        : `/products/${item.productId}`);
                    const targetHref = href(relPath.startsWith("/") ? relPath : `/${relPath}`);
                    const badgeLabel =
                      item.itemType === "SERVICE"
                        ? "SERVICE"
                        : item.itemType === "LISTING"
                          ? "LISTING"
                          : "PRODUCT";
                    return (
                      <Link
                        key={item.id || `${item.productId}-${idx}`}
                        href={targetHref}
                        className="group flex items-center gap-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 hover:border-amber-500/50 transition"
                      >
                        <div className="w-20 h-20 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden shrink-0">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.title || "Item"}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              {badgeLabel}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="inline-block text-[9px] font-mono uppercase tracking-widest px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-amber-700 dark:text-amber-400 mb-1">
                            {badgeLabel}
                          </span>
                          <div className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-amber-700 dark:group-hover:text-amber-300 truncate">
                            {item.title || "Store Item"}
                          </div>
                          {item.subtitle && (
                            <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">{item.subtitle}</div>
                          )}
                          {typeof item.price === "number" && item.price > 0 && (
                            <div className="text-xs font-mono text-amber-700 dark:text-amber-400 mt-1">
                              {item.currency || "KES"} {item.price.toLocaleString()}
                            </div>
                          )}
                          <span className="inline-block mt-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white">
                            {item.ctaLabel || (item.itemType === "SERVICE" ? "Book Service" : "View & Buy")} →
                          </span>
                        </div>
                      </Link>
                    );
                  })}
              </div>
            </section>
          )}

          {(blog.tags || []).length > 0 && (
            <div className="mt-12 flex flex-wrap items-center gap-2" aria-label="Tags">
              {blog.tags!.map((tag) => (
                <Link
                  key={tag}
                  href={href(`/blog/listings?tag=${encodeURIComponent(tag)}`)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          {storeSlug && (
            <ArticleEngagementSection
              blogId={blog.id}
              blogTitle={blog.title}
              storeSlug={storeSlug}
              initialLikes={blog.likes || 0}
              onLike={recordBlogLike}
              onBookmark={recordBlogBookmark}
              onShare={recordBlogShare}
            />
          )}
          {/* Related Articles */}
          {relatedBlogs.length > 0 && (
            <section className="mt-14 pt-10 border-t border-slate-200 dark:border-slate-900">
              <h2 className="text-sm font-mono uppercase tracking-widest text-slate-600 dark:text-slate-400 mb-6">
                Related Articles
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                {relatedBlogs.map((rel) => (
                  <Link
                    key={rel.id}
                    href={href(`/blog/listings/${rel.slug || rel.id}`)}
                    className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 overflow-hidden hover:border-amber-500/50 transition-colors flex flex-col"
                  >
                    {rel.coverImage && (
                      <div className="aspect-[16/10] bg-slate-50 dark:bg-slate-900 overflow-hidden">
                        <img
                          src={rel.coverImage}
                          alt={rel.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                    )}
                    <div className="p-4 flex-1 flex flex-col">
                      {rel.categories?.[0] && (
                        <span className="text-[10px] font-mono uppercase text-amber-700 dark:text-amber-400 mb-1">
                          {rel.categories[0]}
                        </span>
                      )}
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-amber-700 dark:group-hover:text-amber-300 line-clamp-2">
                        {rel.title}
                      </h3>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </main>
    </div>
  );
}