"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  CalendarIcon,
  UserIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  PaperAirplaneIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import Image from "next/image";
import { resolveProductMedia } from "@/lib/product-media-resolver";
import { EditableElement } from "@/contexts/EditableContentContext";
import { useThemeContent } from "@/components/site/layouts/DeliveryLayout/logisticsSite";

interface BlogPost {
  id: string | number;
  slug: string;
  title: string;
  excerpt?: string;
  readTime?: string;
  date: string;
  author: string;
  category: string;
  image: string;
  featured?: boolean;
}

/** Shown in the website builder until the business has published an article. */
const EXAMPLE_POSTS: BlogPost[] = [
  {
    id: 1,
    slug: "cold-chain-freight-corridors",
    title: "Optimizing Route Freight for Temperature-Controlled Cold Chain Logistics",
    excerpt:
      "How insulated transit corridors, real-time thermal monitoring, and scheduled hub transfers protect perishables and sensitive cargo.",
    readTime: "4 min read",
    date: "Dec 2026",
    author: "Operations Desk",
    category: "Cold Chain",
    image:
      "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1200&q=80",
    featured: true,
  },
  {
    id: 2,
    slug: "route-telemetry-last-mile-efficiency",
    title: "Cutting Last-Mile Delays with Live Route Telemetry",
    readTime: "3 min read",
    date: "Dec 2026",
    author: "Fleet Strategy",
    category: "Dispatch Tech",
    image:
      "https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=800&q=80",
    featured: false,
  },
  {
    id: 3,
    slug: "regional-trade-corridors-freight-planning",
    title: "Planning High-Volume Freight Across Regional Trade Corridors",
    readTime: "5 min read",
    date: "Nov 2026",
    author: "Supply Chain Team",
    category: "Freight Market",
    image:
      "https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=800&q=80",
    featured: false,
  },
];

export interface BlogSectionProps {
  storeFormData?: {
    name?: string;
    slug?: string;
    themeSettings?: {
      primaryColor?: string;
    };
  };
  config?: {
    badge?: string;
    title?: string;
    ctaText?: string;
    ctaHref?: string;
    newsletterTitle?: string;
    newsletterDesc?: string;
  };
}

export function BlogSection({ storeFormData, config }: BlogSectionProps) {
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#f7941d";
  const storeSlug = storeFormData?.slug || "";

  const { isEditor, storeUrl } = useThemeContent();
  const companyId = (storeFormData as any)?.id as string | undefined;
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!companyId) return;
    let current = true;
    fetch(`/api/site/blogs?id=${encodeURIComponent(companyId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!current || !Array.isArray(json?.data)) return;
        setPosts(json.data.slice(0, 3).map((p: any) => ({
          id: p.id,
          slug: String(p.id),
          title: p.title || "",
          excerpt: p.excerpt || p.summary || p.description || "",
          date: p.publishedAt || p.createdAt ? new Date(p.publishedAt || p.createdAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "",
          author: (typeof p.author === "string" ? p.author : p.author?.name) || storeFormData?.name || "",
          category: (typeof p.category === "string" ? p.category : p.category?.name) || "Article",
          image: p.coverImage || p.imageUrl || p.image || p.thumbnail || "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1200&q=80",
        })));
      })
      .catch(() => {});
    return () => { current = false; };
  }, [companyId, storeFormData?.name]);

  const shownPosts = posts.length > 0 ? posts : EXAMPLE_POSTS;
  const featuredPost = shownPosts.find((p) => p.featured) || shownPosts[0];
  const regularPosts = shownPosts.filter((p) => p.id !== featuredPost.id);

  const badgeText = config?.badge || "News";
  const titleText = config?.title || "Latest Articles";
  const ctaText = config?.ctaText || "All Articles";
  const ctaHref =
    config?.ctaHref || storeUrl("/logistics/blog");
  const newsletterTitle = config?.newsletterTitle || "News from Us";
  const newsletterDesc =
    config?.newsletterDesc ||
    "Service changes and offers, by email.";

  const resolvePostHref = (postId: string) => storeUrl(`/blog/listings/${postId}`);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !storeSlug) return;
    setProblem(null);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(storeSlug)}/newsletter/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), consentSource: "logistics_home" }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message);
      setSubscribed(true);
      setEmail("");
    } catch (err: any) {
      setProblem(err?.message || "We could not subscribe you. Please try again.");
    }
  };

  if (!isEditor && posts.length === 0) return null;

  return (
    <section
      id="news"
      className="relative overflow-hidden bg-white dark:bg-slate-950 py-16 sm:py-24 lg:py-32"
    >
      {/* Subtle Technical Grid & Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.03]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #0f172a 1px, transparent 1px), linear-gradient(to bottom, #0f172a 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-0 -z-10 h-80 w-80 rounded-full blur-3xl opacity-10"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="container relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        {/* --- HEADER --- */}
        <div className="mb-10 sm:mb-14 lg:mb-16 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div className="max-w-2xl space-y-3 sm:space-y-4">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2 rounded-full px-4 py-1.5"
              style={{
                backgroundColor: `${primaryColor}15`,
                color: primaryColor,
              }}
            >
              <BookOpenIcon className="h-4 w-4 shrink-0" />
              <EditableElement
                targetId="delivery.home.blog.badge"
                componentKey="BlogSection"
                elementKey="badge"
                label="Badge Text"
                defaultValue={badgeText}
                type="text"
              >
                {(val) => (
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.2em]">
                    {val || badgeText}
                  </span>
                )}
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="delivery.home.blog.title"
              componentKey="BlogSection"
              elementKey="title"
              label="Section Title"
              defaultValue={titleText}
              type="text"
            >
              {(val) => (
                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950 dark:text-white leading-[1.08]">
                  {val ? (
                    val
                  ) : (
                    <>
                      Field Notes &amp;{" "}
                      <span style={{ color: primaryColor }}>
                        Freight Intelligence
                      </span>
                    </>
                  )}
                </h2>
              )}
            </EditableElement>
          </div>

          <EditableElement
            targetId="delivery.home.blog.ctaText"
            componentKey="BlogSection"
            elementKey="ctaText"
            label="Explore CTA Text"
            defaultValue={ctaText}
            type="text"
          >
            {(val) => (
              <Link
                href={ctaHref}
                className="group inline-flex h-12 w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-full bg-slate-950 px-6 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-md transition-all hover:opacity-90 active:scale-[0.99]"
              >
                <span>{val || ctaText}</span>
                <ArrowUpRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
            )}
          </EditableElement>
        </div>

        {/* --- EDITORIAL GRID --- */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10 items-start">
          
          {/* --- LEFT: FEATURED DISPATCH ARTICLE --- */}
          <motion.article
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5 }}
            className="group lg:col-span-7 overflow-hidden rounded-3xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm transition-all duration-300 hover:border-slate-300 dark:hover:border-slate-500 hover:shadow-xl"
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
              <EditableElement
                targetId="delivery.home.blog.featured.image"
                componentKey="BlogSection"
                elementKey="featured.image"
                label="Featured Post Image"
                defaultValue={featuredPost.image}
                type="image"
              >
                {(val) => {
                  const media = resolveProductMedia({
                    imageUrl: val || featuredPost.image,
                  });
                  const displayImage =
                    val ||
                    media.thumbnailUrl ||
                    media.originalUrl ||
                    featuredPost.image;
                  return (
                    <Image
                      src={displayImage}
                      alt={featuredPost.title}
                      fill
                      placeholder={media.blurDataUrl ? "blur" : "empty"}
                      blurDataURL={media.blurDataUrl || undefined}
                      sizes="(max-width: 1024px) 100vw, 58vw"
                      className="object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  );
                }}
              </EditableElement>

              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />

              <div className="absolute top-4 left-4 sm:top-5 sm:left-5 flex items-center gap-2">
                <EditableElement
                  targetId="delivery.home.blog.featured.category"
                  componentKey="BlogSection"
                  elementKey="featured.category"
                  label="Featured Post Category"
                  defaultValue={featuredPost.category}
                  type="text"
                >
                  {(val) => (
                    <span className="rounded-full bg-white/95 dark:bg-slate-900/95 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-950 dark:text-white shadow-sm backdrop-blur-md">
                      {val || featuredPost.category}
                    </span>
                  )}
                </EditableElement>
              </div>
            </div>

            <div className="space-y-4 p-6 sm:p-8">
              {/* Meta Row */}
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <div className="inline-flex items-center gap-1.5">
                  <CalendarIcon
                    className="h-4 w-4"
                    style={{ color: primaryColor }}
                  />
                  <EditableElement
                    targetId="delivery.home.blog.featured.date"
                    componentKey="BlogSection"
                    elementKey="featured.date"
                    label="Featured Post Date"
                    defaultValue={featuredPost.date}
                    type="text"
                  >
                    {(val) => <span>{val || featuredPost.date}</span>}
                  </EditableElement>
                </div>

                <div className="inline-flex items-center gap-1.5">
                  <UserIcon
                    className="h-4 w-4"
                    style={{ color: primaryColor }}
                  />
                  <EditableElement
                    targetId="delivery.home.blog.featured.author"
                    componentKey="BlogSection"
                    elementKey="featured.author"
                    label="Featured Post Author"
                    defaultValue={featuredPost.author}
                    type="text"
                  >
                    {(val) => <span>{val || featuredPost.author}</span>}
                  </EditableElement>
                </div>

                {featuredPost.readTime && (
                  <span className="text-slate-400">
                    • {featuredPost.readTime}
                  </span>
                )}
              </div>

              <EditableElement
                targetId="delivery.home.blog.featured.title"
                componentKey="BlogSection"
                elementKey="featured.title"
                label="Featured Post Title"
                defaultValue={featuredPost.title}
                type="text"
              >
                {(val) => (
                  <h3 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-slate-950 dark:text-white leading-snug">
                    {val || featuredPost.title}
                  </h3>
                )}
              </EditableElement>

              <EditableElement
                targetId="delivery.home.blog.featured.excerpt"
                componentKey="BlogSection"
                elementKey="featured.excerpt"
                label="Featured Post Excerpt"
                defaultValue={featuredPost.excerpt || ""}
                type="textarea"
              >
                {(val) => (
                  <p className="text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                    {val || featuredPost.excerpt}
                  </p>
                )}
              </EditableElement>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <EditableElement
                  targetId="delivery.home.blog.featured.linkText"
                  componentKey="BlogSection"
                  elementKey="featured.linkText"
                  label="Featured Post Link Text"
                  defaultValue="Read Full Brief"
                  type="text"
                >
                  {(val) => (
                    <Link
                      href={resolvePostHref(featuredPost.slug)}
                      className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold uppercase tracking-wider transition-opacity hover:opacity-80"
                      style={{ color: primaryColor }}
                    >
                      <span>{val || "Read Full Brief"}</span>
                      <ArrowUpRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </Link>
                  )}
                </EditableElement>
              </div>
            </div>
          </motion.article>

          {/* --- RIGHT: COMPACT POST CARDS + DIGEST SIGNUP --- */}
          <div className="space-y-5 lg:col-span-5">
            {regularPosts.map((post, i) => (
              <motion.article
                key={post.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: i * 0.1, duration: 0.45 }}
                className="group flex items-center gap-4 rounded-2xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 sm:p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 dark:hover:border-slate-500 hover:shadow-md"
              >
                <div className="relative h-24 w-24 sm:h-28 sm:w-28 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                  <EditableElement
                    targetId={`delivery.home.blog.posts.${i}.image`}
                    componentKey="BlogSection"
                    elementKey={`posts.${i}.image`}
                    label={`Post ${i + 1} Image`}
                    defaultValue={post.image}
                    type="image"
                  >
                    {(val) => {
                      const media = resolveProductMedia({
                        imageUrl: val || post.image,
                      });
                      const displayImage =
                        val ||
                        media.thumbnailUrl ||
                        media.originalUrl ||
                        post.image;
                      return (
                        <Image
                          src={displayImage}
                          alt={post.title}
                          fill
                          placeholder={media.blurDataUrl ? "blur" : "empty"}
                          blurDataURL={media.blurDataUrl || undefined}
                          sizes="112px"
                          className="object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      );
                    }}
                  </EditableElement>
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <EditableElement
                      targetId={`delivery.home.blog.posts.${i}.category`}
                      componentKey="BlogSection"
                      elementKey={`posts.${i}.category`}
                      label={`Post ${i + 1} Category`}
                      defaultValue={post.category}
                      type="text"
                    >
                      {(val) => (
                        <span
                          className="text-[10px] font-extrabold uppercase tracking-wider"
                          style={{ color: primaryColor }}
                        >
                          {val || post.category}
                        </span>
                      )}
                    </EditableElement>

                    <span className="text-[11px] font-semibold text-slate-400">
                      <EditableElement
                        targetId={`delivery.home.blog.posts.${i}.date`}
                        componentKey="BlogSection"
                        elementKey={`posts.${i}.date`}
                        label={`Post ${i + 1} Date`}
                        defaultValue={post.date}
                        type="text"
                      >
                        {(val) => <span>{val || post.date}</span>}
                      </EditableElement>
                    </span>
                  </div>

                  <EditableElement
                    targetId={`delivery.home.blog.posts.${i}.title`}
                    componentKey="BlogSection"
                    elementKey={`posts.${i}.title`}
                    label={`Post ${i + 1} Title`}
                    defaultValue={post.title}
                    type="text"
                  >
                    {(val) => (
                      <h3 className="line-clamp-2 text-sm sm:text-base font-extrabold text-slate-950 dark:text-white leading-snug">
                        <Link
                          href={resolvePostHref(post.slug)}
                          className="transition-colors hover:underline underline-offset-4"
                        >
                          {val || post.title}
                        </Link>
                      </h3>
                    )}
                  </EditableElement>

                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    By {post.author}
                    {post.readTime ? ` • ${post.readTime}` : ""}
                  </p>
                </div>
              </motion.article>
            ))}

            {/* Newsletter Card: The Logistics Digest */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: 0.2, duration: 0.45 }}
              className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 p-6 sm:p-7 text-white shadow-xl"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full blur-2xl opacity-20"
                style={{ backgroundColor: primaryColor }}
              />

              <div className="relative z-10 space-y-4">
                <div className="flex items-center gap-3.5">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <PaperAirplaneIcon className="h-5 w-5" />
                  </div>

                  <div>
                    <EditableElement
                      targetId="delivery.home.blog.newsletter.title"
                      componentKey="BlogSection"
                      elementKey="newsletter.title"
                      label="Newsletter Title"
                      defaultValue={newsletterTitle}
                      type="text"
                    >
                      {(val) => (
                        <h3 className="text-lg sm:text-xl font-black tracking-tight text-white leading-tight">
                          {val || newsletterTitle}
                        </h3>
                      )}
                    </EditableElement>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Newsletter
                    </p>
                  </div>
                </div>

                <EditableElement
                  targetId="delivery.home.blog.newsletter.desc"
                  componentKey="BlogSection"
                  elementKey="newsletter.desc"
                  label="Newsletter Description"
                  defaultValue={newsletterDesc}
                  type="textarea"
                >
                  {(val) => (
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-300">
                      {val || newsletterDesc}
                    </p>
                  )}
                </EditableElement>

                {problem && <p role="alert" className="text-xs text-rose-300">{problem}</p>}
                {subscribed ? (
                  <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-bold text-emerald-300">
                    <CheckCircleIcon className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span>You are subscribed.</span>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubscribe}
                    className="flex items-center gap-2 pt-1"
                  >
                    <label htmlFor="logistics-digest-email" className="sr-only">
                      Work email address
                    </label>
                    <input
                      id="logistics-digest-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Enter work email address"
                      className="h-12 flex-1 rounded-xl border border-white/15 bg-white/5 px-4 text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none transition-colors focus:border-white/35"
                    />
                    <button
                      type="submit"
                      aria-label="Subscribe to freight brief"
                      className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 sm:px-5 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition-all hover:brightness-110 active:scale-95"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <span className="hidden sm:inline">Subscribe</span>
                      <PaperAirplaneIcon className="h-4 w-4" />
                    </button>
                  </form>
                )}
              </div>
            </motion.div>
          </div>

        </div>
      </div>
    </section>
  );
}