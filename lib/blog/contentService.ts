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
import { BlogStatus } from "@prisma/client";
import { cacheDel } from "@/lib/cache";
import { revalidateTag } from "next/cache";
import { sanitizeArticleHtml } from "./sanitize";

export function computeReadingMetrics(htmlOrText: string): { wordCount: number; readingTimeMinutes: number } {
  const plain = (htmlOrText || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!plain) return { wordCount: 0, readingTimeMinutes: 1 };
  const words = plain.split(" ").filter(Boolean).length;
  const readingTimeMinutes = Math.max(1, Math.ceil(words / 200));
  return { wordCount: words, readingTimeMinutes };
}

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
    try {
      revalidateTag(`blogs-${companyId}`);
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

  const isPublished = status === "PUBLISHED";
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
                    title: seo.title ?? undefined,
                    description: seo.description ?? undefined,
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
    });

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
  });

  await invalidateBlogCaches(companyId);
  return created;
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

export async function queryPublicBlogs(params: {
  companyId: string;
  page?: number;
  limit?: number;
  category?: string | null;
  tag?: string | null;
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
    articleType,
    search,
    featuredOnly,
  } = params;

  const now = new Date();
  const safeLimit = Math.min(50, Math.max(1, limit));
  const safePage = Math.max(1, page);
  const skip = (safePage - 1) * safeLimit;

  const where: any = {
    companyId,
    status: "PUBLISHED",
    isDeleted: false,
    visibility: { in: ["PUBLIC", "MEMBERS_ONLY"] },
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
  };

  if (category) {
    where.AND = [
      ...(where.AND || []),
      { OR: [{ category }, { categories: { has: category } }] },
    ];
  }
  if (tag) {
    where.tags = { has: tag };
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
          { title: { contains: q, mode: "insensitive" } },
          { excerpt: { contains: q, mode: "insensitive" } },
          { content: { contains: q, mode: "insensitive" } },
          { tags: { has: q } },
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
      include: {
        seo: true,
        author: { select: { id: true, name: true, image: true } },
        _count: { select: { comments: true, reactions: true, bookmarks: true } },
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

