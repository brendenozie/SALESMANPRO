/**
 * lib/blog/contentService.ts
 *
 * Central Content Management Service for SalesmanPro Blogs & Articles.
 * Handles:
 * - Tenant-scoped CRUD with strict isolation
 * - Reading time & word count calculation
 * - Optimistic concurrency autosave & revision snapshots
 * - Revision restoration & article duplication
 * - Strictly filtered public queries (PUBLISHED, PUBLIC, non-deleted, non-expired)
 */

import prisma from "@/server/db/prismadb";
import { BlogStatus, Prisma } from "@prisma/client";
import { cacheDel } from "@/lib/cache";
import { revalidateTag } from "next/cache";
import { sanitizeArticleHtml } from "./sanitize";

/** Statuses readers can open. UPDATED is a published article that has been revised. */
export const LIVE_STATUSES: BlogStatus[] = ["PUBLISHED", "UPDATED"];

/**
 * The one definition of "a visitor may see this article". Every public reader uses it.
 * MEMBERS_ONLY articles are listed, but their body needs a signed-in reader.
 */
export function publicBlogWhere(
  companyId: string,
  opts: { membersOnly?: boolean } = { membersOnly: true },
): Prisma.BlogWhereInput {
  return {
    companyId,
    status: { in: LIVE_STATUSES },
    isDeleted: false,
    visibility: opts.membersOnly ? { in: ["PUBLIC", "MEMBERS_ONLY"] } : "PUBLIC",
    // MongoDB stores no field at all when a value was never set, and `null` does not match that.
    OR: [{ expiresAt: { isSet: false } }, { expiresAt: null }, { expiresAt: { gt: new Date() } }],
  };
}

export function computeReadingMetrics(htmlOrText: string): { wordCount: number; readingTimeMinutes: number } {
  const plain = (htmlOrText || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!plain) return { wordCount: 0, readingTimeMinutes: 1 };
  const words = plain.split(" ").filter(Boolean).length;
  const readingTimeMinutes = Math.max(1, Math.ceil(words / 200));
  return { wordCount: words, readingTimeMinutes };
}

/** Case-insensitive filters reach MongoDB as a pattern, so "(" would fail and ".*" would match everything. */
const literal = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function slugifyTitle(title: string): string {
  return (title || "untitled")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || `post-${Date.now()}`;
}

export async function invalidateBlogCaches(companyId: string, slug?: string) {
  try {
    await cacheDel(`tenant:${companyId}:get-all-blogs:*`);
    await cacheDel(`tenant:${companyId}:post-blog:*`);
    await cacheDel(`tenant:${companyId}:blog:*`);
    await cacheDel(`tenant:${companyId}:blog-dashboard:*`);
    await cacheDel(`tenant:${companyId}:blog-analytics:*`);
    // Public blog detail page caches by company.id (and optionally slug)
    await cacheDel(`public:blog-detail:${companyId}:*`);
    if (slug) {
      await cacheDel(`public:blog-detail:${slug}:*`);
    }
    // The storefront home page carries recent articles in the cached company record.
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { slug: true, domain: true },
    });
    const companyKeys = [companyId, company?.slug, company?.domain]
      .filter((k): k is string => Boolean(k))
      .map((k) => k.replace(/^https?:\/\//, "").replace(/^www\./, "").toLowerCase());
    for (const key of companyKeys) await cacheDel(`tenant:${key}:company_details:*`);
    try {
      revalidateTag(`blogs-${companyId}`);
      for (const key of companyKeys) revalidateTag(`company-details:${key}:page`);
    } catch {
      // Non-fatal outside Next.js request/cache context (e.g. CLI/worker)
    }
  } catch {
    // Non-fatal if cache is unavailable
  }
}

export interface UpsertBlogInput {
  id?: string;
  companyId: string;
  title: string;
  slug?: string;
  content: string;
  excerpt?: string | null;
  previewExcerpt?: string | null;
  coverImage?: string | null;
  categories?: string[];
  category?: string | null;
  subCategory?: string | null;
  tags?: string[];
  authorId?: string | null;
  authorName?: string | null;
  status?: BlogStatus;
  articleType?: string;
  visibility?: string;
  language?: string;
  scheduledAt?: string | Date | null;
  expiresAt?: string | Date | null;
  timezone?: string | null;
  canonicalUrl?: string | null;
  editorialBrief?: string | null;
  assignedToId?: string | null;
  reviewerId?: string | null;
  deadline?: string | Date | null;
  isFeature?: boolean;
  isPremium?: boolean;
  price?: number;
  currency?: string;
  media?: any;
  blocks?: any;
  seo?: {
    title?: string | null;
    description?: string | null;
    keywords?: string[];
    ogImage?: string | null;
    noIndex?: boolean;
  } | null;
  aiAssisted?: boolean;
  aiModelUsed?: string | null;
  changeSummary?: string;
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
}

/** Article, revision and audit entry save together. The default 5 seconds loses work on a busy server. */
const SAVE_TRANSACTION = { timeout: 12_000 };

export async function upsertBlog(input: UpsertBlogInput) {
  const {
    id,
    companyId,
    title,
    content,
    excerpt,
    previewExcerpt,
    coverImage,
    categories = [],
    category,
    subCategory,
    tags = [],
    authorId,
    authorName,
    status = "DRAFT",
    articleType = "ARTICLE",
    visibility = "PUBLIC",
    language = "en",
    scheduledAt,
    expiresAt,
    timezone = "Africa/Nairobi",
    canonicalUrl,
    editorialBrief,
    assignedToId,
    reviewerId,
    deadline,
    isFeature = false,
    isPremium = false,
    price = 0,
    currency = "KES",
    media,
    blocks,
    seo,
    aiAssisted = false,
    aiModelUsed,
    changeSummary,
    actorId,
    actorName,
    actorRole,
  } = input;

  const sanitizedContent = sanitizeArticleHtml(content || "");
  const cleanSlug = slugifyTitle(input.slug || title);
  const { wordCount, readingTimeMinutes } = computeReadingMetrics(sanitizedContent);
  const now = new Date();

  const parsedScheduledAt = scheduledAt ? new Date(scheduledAt) : null;
  const parsedExpiresAt = expiresAt ? new Date(expiresAt) : null;
  const parsedDeadline = deadline ? new Date(deadline) : null;

  const isPublished = LIVE_STATUSES.includes(status);
  const baseData: any = {
    companyId,
    title: title.trim(),
    slug: cleanSlug,
    content: sanitizedContent,
    excerpt: excerpt ?? null,
    previewExcerpt: previewExcerpt ?? excerpt ?? null,
    coverImage: coverImage ?? null,
    categories: Array.isArray(categories) ? categories : [],
    category: category ?? null,
    subCategory: subCategory ?? null,
    tags: Array.isArray(tags) ? tags : [],
    authorName: authorName ?? undefined,
    status,
    published: isPublished,
    publishedAt: isPublished ? now : undefined,
    articleType,
    visibility,
    language,
    scheduledAt: parsedScheduledAt && !isNaN(parsedScheduledAt.getTime()) ? parsedScheduledAt : undefined,
    expiresAt: parsedExpiresAt && !isNaN(parsedExpiresAt.getTime()) ? parsedExpiresAt : undefined,
    timezone: timezone || "Africa/Nairobi",
    canonicalUrl: canonicalUrl ?? null,
    editorialBrief: editorialBrief ?? undefined,
    assignedToId: assignedToId ?? undefined,
    reviewerId: reviewerId ?? undefined,
    deadline: parsedDeadline && !isNaN(parsedDeadline.getTime()) ? parsedDeadline : undefined,
    isFeature: Boolean(isFeature),
    isPremium: Boolean(isPremium),
    price: Number(price) || 0,
    currency: currency || "KES",
    wordCount,
    readingTimeMinutes,
    aiAssisted: Boolean(aiAssisted),
    aiModelUsed: aiModelUsed ?? undefined,
    ...(media !== undefined ? { media } : {}),
    ...(blocks !== undefined ? { blocks } : {}),
  };

  if (id) {
    // Enforce tenant isolation on update
    const existing = await prisma.blog.findFirst({
      where: { id, companyId, isDeleted: false },
    });
    if (!existing) {
      throw new Error("Blog not found or access denied for this tenant");
    }

    // Prevent unique constraint (P2002) crash if edited slug collides with another article
    if (cleanSlug !== existing.slug) {
      const slugConflict = await prisma.blog.findFirst({
        where: { companyId, slug: cleanSlug, id: { not: id } },
        select: { id: true },
      });
      if (slugConflict) {
        baseData.slug = `${cleanSlug}-${Date.now().toString(36)}`;
      }
      // Keep the old address working: the article page redirects from it.
      if (existing.publishedAt) {
        baseData.redirectFrom = Array.from(new Set([...existing.redirectFrom, existing.slug])).filter(
          (s) => s !== baseData.slug,
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.blog.update({
        where: { id },
        data: {
          ...baseData,
          version: { increment: 1 },
          publishedAt: isPublished ? existing.publishedAt || now : existing.publishedAt,
          seo: seo
            ? {
                upsert: {
                  create: {
                    title: seo.title || null,
                    description: seo.description || null,
                    keywords: Array.isArray(seo.keywords) ? seo.keywords : [],
                    ogImage: seo.ogImage || null,
                    noIndex: Boolean(seo.noIndex),
                    companyId,
                  },
                  update: {
                    title: seo.title !== undefined ? seo.title || null : undefined,
                    description: seo.description !== undefined ? seo.description || null : undefined,
                    keywords: Array.isArray(seo.keywords) ? seo.keywords : undefined,
                    ogImage: seo.ogImage !== undefined ? seo.ogImage || null : undefined,
                    noIndex: seo.noIndex !== undefined ? Boolean(seo.noIndex) : undefined,
                  },
                },
              }
            : undefined,
        },
        include: { seo: true },
      });

      await tx.blogRevision.create({
        data: {
          blogId: saved.id,
          companyId,
          version: saved.version,
          title: saved.title,
          content: saved.content,
          excerpt: saved.excerpt,
          blocks: saved.blocks ?? undefined,
          status: saved.status,
          changeSummary: changeSummary || "Article updated",
          authorId: actorId || authorId || null,
          authorName: actorName || authorName || null,
          isAutosave: false,
        },
      });

      await tx.blogAuditLog.create({
        data: {
          blogId: saved.id,
          companyId,
          actorId: actorId || authorId || null,
          actorName: actorName || authorName || null,
          actorRole: actorRole || null,
          action: "UPDATED",
          fromStatus: existing.status,
          toStatus: saved.status,
        },
      });

      return saved;
    }, SAVE_TRANSACTION);

    await invalidateBlogCaches(companyId);
    return updated;
  }

  // Ensure slug uniqueness within companyId
  const slugConflict = await prisma.blog.findFirst({
    where: { companyId, slug: cleanSlug },
    select: { id: true },
  });
  if (slugConflict) {
    baseData.slug = `${cleanSlug}-${Date.now().toString(36)}`;
  }

  const created = await prisma.$transaction(async (tx) => {
    const saved = await tx.blog.create({
      data: {
        ...baseData,
        authorId: authorId || actorId || undefined,
        seo: seo
          ? {
              create: {
                title: seo.title || null,
                description: seo.description || null,
                keywords: Array.isArray(seo.keywords) ? seo.keywords : [],
                ogImage: seo.ogImage || null,
                noIndex: Boolean(seo.noIndex),
                companyId,
              },
            }
          : undefined,
      },
      include: { seo: true },
    });

    await tx.blogRevision.create({
      data: {
        blogId: saved.id,
        companyId,
        version: 1,
        title: saved.title,
        content: saved.content,
        excerpt: saved.excerpt,
        blocks: saved.blocks ?? undefined,
        status: saved.status,
        changeSummary: changeSummary || "Initial draft created",
        authorId: actorId || authorId || null,
        authorName: actorName || authorName || null,
        isAutosave: false,
      },
    });

    await tx.blogAuditLog.create({
      data: {
        blogId: saved.id,
        companyId,
        actorId: actorId || authorId || null,
        actorName: actorName || authorName || null,
        actorRole: actorRole || null,
        action: "CREATED",
        toStatus: saved.status,
      },
    });

    return saved;
  }, SAVE_TRANSACTION);

  await invalidateBlogCaches(companyId);
  return created;
}

/** Statuses whose text has been signed off. Changing it needs publishing or approval rights. */
export const LOCKED_STATUSES: BlogStatus[] = [...LIVE_STATUSES, "APPROVED", "SCHEDULED", "ARCHIVED"];

/** Stores edited text as a revision without changing the article. A person has one unsaved copy at a time. */
export async function saveArticleCopy(params: {
  blog: { id: string; companyId: string; version: number; title: string; excerpt: string | null; blocks: any };
  title?: string;
  content: string;
  excerpt?: string | null;
  blocks?: any;
  status: string;
  changeSummary: string;
  isAutosave: boolean;
  actorId?: string | null;
  actorName?: string | null;
}) {
  const { blog, actorId = null } = params;
  const data = {
    title: params.title?.trim() || blog.title,
    content: params.content,
    excerpt: params.excerpt !== undefined ? params.excerpt : blog.excerpt,
    blocks: params.blocks ?? blog.blocks ?? undefined,
    status: params.status,
    changeSummary: params.changeSummary,
    version: blog.version,
    authorName: params.actorName || null,
    createdAt: new Date(),
  };
  const unsaved = await prisma.blogRevision.findFirst({
    where: { blogId: blog.id, companyId: blog.companyId, authorId: actorId, isAutosave: true, changeSummary: "Unsaved edits" },
    select: { id: true },
  });
  if (unsaved) {
    return prisma.blogRevision.update({
      where: { id: unsaved.id },
      data: { ...data, isAutosave: params.isAutosave },
    });
  }
  return prisma.blogRevision.create({
    data: { ...data, blogId: blog.id, companyId: blog.companyId, authorId: actorId, isAutosave: params.isAutosave },
  });
}

/**
 * Conflict-safe autosave with optimistic concurrency check.
 */
export async function autosaveBlog(params: {
  blogId: string;
  companyId: string;
  expectedVersion?: number;
  title?: string;
  content?: string;
  excerpt?: string | null;
  blocks?: any;
  actorId?: string | null;
  actorName?: string | null;
}) {
  const { blogId, companyId, expectedVersion, title, content, excerpt, blocks, actorId, actorName } = params;

  const existing = await prisma.blog.findFirst({
    where: { id: blogId, companyId, isDeleted: false },
  });

  if (!existing) {
    throw new Error("Article not found");
  }

  if (typeof expectedVersion === "number" && existing.version !== expectedVersion) {
    return {
      conflict: true,
      serverVersion: existing.version,
      serverUpdatedAt: existing.updatedAt,
      blog: existing,
    };
  }

  const nextContent = content !== undefined ? sanitizeArticleHtml(content) : existing.content;

  // Past the draft stage an autosave must not touch the article: readers would see half-finished
  // edits, and approved text could change without review. Keep one recoverable copy instead.
  if (LOCKED_STATUSES.includes(existing.status)) {
    await saveArticleCopy({
      blog: existing,
      title,
      content: nextContent,
      excerpt,
      blocks,
      status: existing.status,
      changeSummary: "Unsaved edits",
      isAutosave: true,
      actorId,
      actorName,
    });
    return { conflict: false, heldAsCopy: true, serverVersion: existing.version, blog: existing };
  }

  const { wordCount, readingTimeMinutes } = computeReadingMetrics(nextContent);

  const saved = await prisma.$transaction(async (tx) => {
    const updated = await tx.blog.update({
      where: { id: blogId },
      data: {
        ...(title !== undefined ? { title: title.trim() } : {}),
        ...(content !== undefined ? { content: nextContent } : {}),
        ...(excerpt !== undefined ? { excerpt } : {}),
        ...(blocks !== undefined ? { blocks } : {}),
        wordCount,
        readingTimeMinutes,
        version: { increment: 1 },
      },
    });

    await tx.blogRevision.create({
      data: {
        blogId,
        companyId,
        version: updated.version,
        title: updated.title,
        content: updated.content,
        excerpt: updated.excerpt,
        blocks: updated.blocks ?? undefined,
        status: updated.status,
        changeSummary: "Autosave checkpoint",
        authorId: actorId || null,
        authorName: actorName || null,
        isAutosave: true,
      },
    });

    return updated;
  });

  return { conflict: false, serverVersion: saved.version, blog: saved };
}

export async function restoreBlogRevision(params: {
  blogId: string;
  revisionId: string;
  companyId: string;
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
}) {
  const { blogId, revisionId, companyId, actorId, actorName, actorRole } = params;

  const revision = await prisma.blogRevision.findFirst({
    where: { id: revisionId, blogId, companyId },
  });
  if (!revision) {
    throw new Error("Revision not found");
  }
  const target = await prisma.blog.findFirst({
    where: { id: blogId, companyId, isDeleted: false },
    select: { id: true },
  });
  if (!target) {
    throw new Error("Article not found");
  }

  const { wordCount, readingTimeMinutes } = computeReadingMetrics(revision.content);

  const restored = await prisma.$transaction(async (tx) => {
    const updated = await tx.blog.update({
      where: { id: blogId },
      data: {
        title: revision.title,
        content: revision.content,
        excerpt: revision.excerpt,
        blocks: revision.blocks ?? undefined,
        wordCount,
        readingTimeMinutes,
        version: { increment: 1 },
      },
    });

    await tx.blogRevision.create({
      data: {
        blogId,
        companyId,
        version: updated.version,
        title: updated.title,
        content: updated.content,
        excerpt: updated.excerpt,
        blocks: updated.blocks ?? undefined,
        status: updated.status,
        changeSummary: `Restored from version ${revision.version}`,
        authorId: actorId || null,
        authorName: actorName || null,
        isAutosave: false,
      },
    });

    await tx.blogAuditLog.create({
      data: {
        blogId,
        companyId,
        actorId: actorId || null,
        actorName: actorName || null,
        actorRole: actorRole || null,
        action: "RESTORED",
        details: { restoredFromVersion: revision.version, revisionId },
      },
    });

    return updated;
  });

  await invalidateBlogCaches(companyId);
  return restored;
}

export async function duplicateBlog(params: {
  blogId: string;
  companyId: string;
  actorId?: string | null;
  actorName?: string | null;
}) {
  const { blogId, companyId, actorId, actorName } = params;

  const source = await prisma.blog.findFirst({
    where: { id: blogId, companyId, isDeleted: false },
    include: { seo: true },
  });
  if (!source) {
    throw new Error("Source article not found");
  }

  return upsertBlog({
    companyId,
    title: `${source.title} (Copy)`,
    slug: `${source.slug}-copy-${Date.now().toString(36)}`,
    content: source.content,
    excerpt: source.excerpt,
    previewExcerpt: source.previewExcerpt,
    coverImage: source.coverImage,
    categories: source.categories,
    category: source.category,
    subCategory: source.subCategory,
    tags: source.tags,
    authorId: actorId || source.authorId,
    authorName: actorName || source.authorName,
    status: "DRAFT",
    articleType: source.articleType,
    visibility: source.visibility,
    language: source.language,
    blocks: source.blocks,
    media: source.media,
    seo: source.seo
      ? {
          title: source.seo.title,
          description: source.seo.description,
          keywords: source.seo.keywords,
        }
      : null,
    changeSummary: `Duplicated from "${source.title}"`,
    actorId,
    actorName,
  });
}

/** Card fields only. Never the body or editorial notes: list results reach the browser. */
export const PUBLIC_CARD_SELECT = {
  id: true,
  companyId: true,
  title: true,
  slug: true,
  excerpt: true,
  coverImage: true,
  media: true,
  categories: true,
  category: true,
  subCategory: true,
  tags: true,
  authorId: true,
  authorName: true,
  articleType: true,
  readingTimeMinutes: true,
  wordCount: true,
  isFeature: true,
  isPremium: true,
  price: true,
  currency: true,
  visibility: true,
  status: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  author: { select: { id: true, name: true, image: true } },
} satisfies Prisma.BlogSelect;

/** Published categories in use, with counts, merged with the store's own list. Hidden ones are left out. */
export async function listPublicCategories(companyId: string) {
  const [records, rows] = await Promise.all([
    prisma.blogCategory.findMany({
      where: { companyId },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.blog.findMany({
      where: publicBlogWhere(companyId),
      select: { categories: true, category: true },
      take: 1000,
    }),
  ]);
  const counts = new Map<string, { name: string; count: number }>();
  for (const row of rows) {
    const names = new Set([...(row.categories || []), row.category || ""].map((n) => n.trim()).filter(Boolean));
    for (const name of names) {
      const key = slugifyTitle(name);
      const entry = counts.get(key) || { name, count: 0 };
      entry.count += 1;
      counts.set(key, entry);
    }
  }
  const known = new Set(records.flatMap((r) => [r.slug, slugifyTitle(r.name)]));
  const visible = records
    .filter((r) => r.isVisible)
    .map((r) => ({
      name: r.name,
      slug: r.slug,
      description: r.description,
      image: r.image,
      count: counts.get(slugifyTitle(r.name))?.count || 0,
    }));
  const adHoc = Array.from(counts.entries())
    .filter(([slug]) => !known.has(slug))
    .map(([slug, c]) => ({ name: c.name, slug, description: null, image: null, count: c.count }))
    .sort((a, b) => b.count - a.count);
  return [...visible, ...adHoc];
}

/** Links carry a category as its name, slug or an old id. Returns the names stored on articles. */
async function resolveCategoryNames(companyId: string, input: string): Promise<string[]> {
  const wanted = slugifyTitle(input);
  const [records, rows] = await Promise.all([
    prisma.blogCategory.findMany({ where: { companyId }, select: { name: true, slug: true } }),
    prisma.blog.findMany({
      where: publicBlogWhere(companyId),
      select: { categories: true, category: true },
      take: 1000,
    }),
  ]);
  const names = new Set<string>([input]);
  const wantedSlugs = new Set([wanted]);
  for (const r of records) {
    if (r.slug === wanted || slugifyTitle(r.name) === wanted) {
      names.add(r.name);
      wantedSlugs.add(slugifyTitle(r.name));
    }
  }
  for (const row of rows) {
    for (const n of [...(row.categories || []), row.category || ""]) {
      if (n && wantedSlugs.has(slugifyTitle(n))) names.add(n);
    }
  }
  return Array.from(names);
}

/** All-time views (reader telemetry) and likes (stored reactions) for a set of articles. */
export async function getArticleTotals(companyId: string, blogIds: string[]) {
  const totals = new Map<string, { views: number; likes: number }>();
  if (blogIds.length === 0) return totals;
  const [views, likes] = await Promise.all([
    prisma.blogDailyMetric.groupBy({
      by: ["blogId"],
      where: { companyId, blogId: { in: blogIds } },
      _sum: { views: true },
    }),
    prisma.blogReaction.groupBy({
      by: ["blogId"],
      where: { companyId, blogId: { in: blogIds } },
      _count: { _all: true },
    }),
  ]);
  for (const id of blogIds) totals.set(id, { views: 0, likes: 0 });
  for (const v of views) totals.get(v.blogId)!.views = v._sum.views || 0;
  for (const l of likes) totals.get(l.blogId)!.likes = l._count._all;
  return totals;
}

export interface AdminBlogFilters {
  status?: string | null;
  trashed?: boolean;
  articleType?: string | null;
  category?: string | null;
  authorId?: string | null;
  search?: string | null;
  health?: string | null;
  sort?: string | null;
  page?: number;
  limit?: number;
}

/** One list for the admin page and its API, limited to what the person may see. */
export async function listAdminBlogs(
  companyId: string,
  visibleArticles: Prisma.BlogWhereInput,
  filters: AdminBlogFilters,
) {
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(50, Math.max(1, filters.limit || 12));
  const and: Prisma.BlogWhereInput[] = [visibleArticles];

  if (filters.category) {
    and.push({ OR: [{ category: filters.category }, { categories: { has: filters.category } }] });
  }
  const q = filters.search?.trim();
  if (q) {
    and.push({
      OR: [
        { title: { contains: literal(q), mode: "insensitive" } },
        { excerpt: { contains: literal(q), mode: "insensitive" } },
        { authorName: { contains: literal(q), mode: "insensitive" } },
      ],
    });
  }
  if (filters.health === "missing-image") {
    and.push({ status: { not: "ARCHIVED" } }, { OR: [{ coverImage: { isSet: false } }, { coverImage: null }, { coverImage: "" }] });
  } else if (filters.health === "missing-seo") {
    and.push(
      { status: { not: "ARCHIVED" } },
      {
        OR: [
          { seo: { is: null } },
          { seo: { is: { description: null } } },
          { seo: { is: { description: "" } } },
        ],
      },
    );
  } else if (filters.health === "overdue-scheduled") {
    and.push({ status: "SCHEDULED", scheduledAt: { lte: new Date() } });
  } else if (filters.health === "pending-review") {
    and.push({ status: { in: ["SUBMITTED", "UNDER_REVIEW"] } });
  }
  const status = filters.status as BlogStatus | undefined;
  if (!filters.trashed && status && Object.values(BlogStatus).includes(status)) and.push({ status });

  const where: Prisma.BlogWhereInput = {
    companyId,
    isDeleted: Boolean(filters.trashed),
    ...(filters.articleType ? { articleType: filters.articleType } : {}),
    ...(filters.authorId ? { authorId: filters.authorId } : {}),
    AND: and,
  };
  const include = {
    seo: true,
    author: { select: { id: true, name: true, image: true } },
    _count: { select: { comments: true, revisions: true, editorialComments: true } },
  } satisfies Prisma.BlogInclude;
  const skip = (page - 1) * limit;
  const total = await prisma.blog.count({ where });

  // Views and likes are not columns on Blog, so rank the matching ids by their totals first.
  if (filters.sort === "views" || filters.sort === "likes") {
    const key = filters.sort;
    const ids = (
      await prisma.blog.findMany({ where, select: { id: true }, orderBy: { updatedAt: "desc" }, take: 2000 })
    ).map((b) => b.id);
    const totals = await getArticleTotals(companyId, ids);
    const pageIds = ids.sort((a, b) => totals.get(b)![key] - totals.get(a)![key]).slice(skip, skip + limit);
    const rows = await prisma.blog.findMany({ where: { id: { in: pageIds }, companyId }, include });
    const blogs = pageIds.flatMap((id) => rows.filter((r) => r.id === id));
    return { blogs: blogs.map((b) => ({ ...b, ...totals.get(b.id)! })), total, page, limit };
  }

  const rows = await prisma.blog.findMany({
    where,
    skip,
    take: limit,
    orderBy: filters.sort === "newest" ? { createdAt: "desc" } : { updatedAt: "desc" },
    include,
  });
  const totals = await getArticleTotals(companyId, rows.map((r) => r.id));
  return { blogs: rows.map((b) => ({ ...b, ...totals.get(b.id)! })), total, page, limit };
}

export async function queryPublicBlogs(params: {
  companyId: string;
  page?: number;
  limit?: number;
  category?: string | null;
  tag?: string | null;
  author?: string | null;
  articleType?: string | null;
  search?: string | null;
  featuredOnly?: boolean;
}) {
  const {
    companyId,
    page = 1,
    limit = 10,
    category,
    tag,
    author,
    articleType,
    search,
    featuredOnly,
  } = params;

  const safeLimit = Math.min(50, Math.max(1, limit));
  const safePage = Math.max(1, page);
  const skip = (safePage - 1) * safeLimit;

  const where: any = publicBlogWhere(companyId);

  if (category) {
    const names = await resolveCategoryNames(companyId, category);
    where.AND = [
      ...(where.AND || []),
      { OR: [{ category: { in: names } }, { categories: { hasSome: names } }] },
    ];
  }
  if (tag) {
    where.tags = { hasSome: Array.from(new Set([tag, tag.toLowerCase()])) };
  }
  if (author) {
    const name = author.replace(/-/g, " ").trim();
    where.AND = [
      ...(where.AND || []),
      {
        OR: [
          { authorName: { equals: literal(author), mode: "insensitive" } },
          { authorName: { equals: literal(name), mode: "insensitive" } },
          { author: { is: { name: { equals: literal(name), mode: "insensitive" } } } },
        ],
      },
    ];
  }
  if (articleType) {
    where.articleType = articleType;
  }
  if (featuredOnly) {
    where.isFeature = true;
  }
  if (search && search.trim()) {
    const q = search.trim();
    where.AND = [
      ...(where.AND || []),
      {
        OR: [
          { title: { contains: literal(q), mode: "insensitive" } },
          { excerpt: { contains: literal(q), mode: "insensitive" } },
          { content: { contains: literal(q), mode: "insensitive" } },
          { tags: { hasSome: Array.from(new Set([q, q.toLowerCase()])) } },
          { categories: { hasSome: await resolveCategoryNames(companyId, q) } },
        ],
      },
    ];
  }

  const [blogs, totalItems] = await Promise.all([
    prisma.blog.findMany({
      where,
      orderBy: [{ isFeature: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: safeLimit,
      select: {
        ...PUBLIC_CARD_SELECT,
        _count: { select: { reactions: true } },
      },
    }),
    prisma.blog.count({ where }),
  ]);

  return {
    blogs,
    meta: {
      totalItems,
      totalPages: Math.ceil(totalItems / safeLimit),
      currentPage: safePage,
      perPage: safeLimit,
    },
  };
}

