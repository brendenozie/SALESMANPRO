import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { canMutateArticle, hasEditorialPermission } from "@/lib/blog/permissions";
import { upsertBlog } from "@/lib/blog/contentService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const postBlogSchema = z
  .object({
    id: z.string().optional().nullable(),
    companyId: z.string().optional().nullable(),
    title: z.string().trim().min(1, "Title is required").max(300, "Title is too long"),
    slug: z.string().trim().max(300).optional().nullable(),
    content: z.string().max(500_000, "Content exceeds maximum size").optional().default(""),
    excerpt: z.string().max(1000).optional().nullable(),
    isFeature: z.boolean().optional(),
    coverImage: z.string().max(2048).optional().nullable(),
    categories: z.union([z.array(z.string()), z.string()]).optional().nullable(),
    category: z.string().max(150).optional().nullable(),
    subCategory: z.string().max(150).optional().nullable(),
    tags: z.union([z.array(z.string()), z.string()]).optional().nullable(),
    author: z.union([z.string().max(150), z.object({ name: z.string().optional() }).passthrough()]).optional().nullable(),
    seo: z.any().optional().nullable(),
    status: z.string().max(40).optional(),
    publishedAt: z.string().optional().nullable(),
    isPremium: z.boolean().optional(),
    price: z.union([z.number(), z.string()]).optional(),
    currency: z.string().max(10).optional(),
    previewExcerpt: z.string().max(1000).optional().nullable(),
    media: z.any().optional(),
    blocks: z.any().optional(),
    articleType: z.string().max(40).optional(),
    visibility: z.enum(["PUBLIC", "PRIVATE", "RESTRICTED", "MEMBERS_ONLY"]).optional(),
    language: z.string().max(20).optional(),
    scheduledAt: z.string().optional().nullable(),
    expiresAt: z.string().optional().nullable(),
    timezone: z.string().max(80).optional(),
    canonicalUrl: z.string().max(2048).optional().nullable(),
    editorialBrief: z.string().max(5000).optional().nullable(),
    assignedToId: z.string().optional().nullable(),
    reviewerId: z.string().optional().nullable(),
    deadline: z.string().optional().nullable(),
    aiAssisted: z.boolean().optional(),
    aiModelUsed: z.string().max(120).optional().nullable(),
  })
  .passthrough();

const parseJsonSafely = (data: any, fallback: any = null) => {
  try {
    return typeof data === "string" ? JSON.parse(data) : data;
  } catch {
    return fallback;
  }
};

const resolveAuthorName = (author: any, fallback?: string): string | undefined => {
  if (typeof author === "string") {
    const trimmed = author.trim();
    if (!trimmed) return fallback;
    if (trimmed.startsWith("{")) {
      const parsed = parseJsonSafely(trimmed, null);
      if (parsed?.name) return String(parsed.name).trim();
    }
    return trimmed;
  }
  if (author && typeof author === "object" && author.name) {
    return String(author.name).trim() || fallback;
  }
  return fallback;
};

const createOrUpdateBlog = async (req: Request, context: any) => {
  const parsed_body = await parseJsonBody(req, postBlogSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    id,
    companyId: rawCompanyId,
    title,
    slug,
    content,
    excerpt,
    isFeature,
    coverImage,
    categories,
    category,
    subCategory,
    tags,
    author,
    seo,
    status,
    publishedAt,
    isPremium,
    price,
    currency,
    previewExcerpt,
    media,
    blocks,
    articleType,
    visibility,
    language,
    scheduledAt,
    expiresAt,
    timezone,
    canonicalUrl,
    editorialBrief,
    assignedToId,
    reviewerId,
    deadline,
    aiAssisted,
    aiModelUsed,
  } = body;

  const user = context?.user;
  const authRes = await resolveAuthorizedCompany(user, rawCompanyId);
  if (!authRes.authorized || !authRes.companyId) {
    return formatResponse(false, null, authRes.error || "Unauthorized", authRes.status);
  }
  const companyId = authRes.companyId;
  const userRole = user?.role || "USER";

  if (!title || (!content && status && status !== "DRAFT")) {
    return formatResponse(
      false,
      null,
      !title ? "Missing required field: title." : "Content is required to publish or schedule an article.",
      400
    );
  }

  // Enforce granular editorial permissions
  if (id) {
    const existing = await prisma.blog.findFirst({
      where: { id, companyId, isDeleted: false },
      select: { id: true, authorId: true, assignedToId: true },
    });
    if (!existing) {
      return formatResponse(false, null, "Article not found in tenant scope.", 404);
    }
    if (
      !canMutateArticle({
        role: userRole,
        userId: user?.id,
        articleAuthorId: existing.authorId,
        articleAssignedToId: existing.assignedToId,
      })
    ) {
      return formatResponse(false, null, "Forbidden: insufficient permissions to edit this article.", 403);
    }
  } else if (!hasEditorialPermission(userRole, "CREATE_CONTENT")) {
    return formatResponse(false, null, "Forbidden: insufficient permissions to create articles.", 403);
  }

  // Prevent writers/contributors from directly publishing or scheduling without permission
  let effectiveStatus = status || "DRAFT";
  if (effectiveStatus === "PUBLISHED" && !hasEditorialPermission(userRole, "PUBLISH_ARTICLE")) {
    effectiveStatus = "SUBMITTED";
  }
  if (effectiveStatus === "SCHEDULED" && !hasEditorialPermission(userRole, "SCHEDULE_ARTICLE")) {
    effectiveStatus = "SUBMITTED";
  }

  const safeCategories = Array.isArray(categories)
    ? categories
    : categories
    ? [categories]
    : [];
  const safeTags = Array.isArray(tags) ? tags : tags ? [tags] : [];
  const safeSeo = parseJsonSafely(seo, null);
  const resolvedAuthorName = resolveAuthorName(author, user?.name || undefined);

  const blog = await upsertBlog({
    id: id || undefined,
    companyId,
    title,
    slug: slug || undefined,
    content: content || "",
    excerpt: excerpt || null,
    previewExcerpt: previewExcerpt || excerpt || null,
    coverImage: coverImage || null,
    categories: safeCategories,
    category: category || null,
    subCategory: subCategory || null,
    tags: safeTags,
    authorId: user?.id || null,
    authorName: resolvedAuthorName,
    status: effectiveStatus,
    articleType: articleType || "ARTICLE",
    visibility: visibility || "PUBLIC",
    language: language || "en",
    scheduledAt: scheduledAt || (effectiveStatus === "SCHEDULED" ? publishedAt : null),
    expiresAt: expiresAt || null,
    timezone: timezone || "Africa/Nairobi",
    canonicalUrl: canonicalUrl || null,
    editorialBrief: editorialBrief || null,
    assignedToId: assignedToId || null,
    reviewerId: reviewerId || null,
    deadline: deadline || null,
    isFeature: !!isFeature,
    isPremium: isPremium !== undefined ? !!isPremium : false,
    price: price !== undefined ? parseFloat(price) : 0,
    currency: currency || "KES",
    media: media || undefined,
    blocks: blocks || undefined,
    seo: safeSeo,
    aiAssisted: Boolean(aiAssisted),
    aiModelUsed: aiModelUsed || null,
    actorId: user?.id || null,
    actorName: user?.name || null,
    actorRole: userRole,
  });

  return formatResponse(true, { blog }, "Blog saved successfully.", id ? 200 : 201);
};

export const POST = withApiHandler(createOrUpdateBlog, { requireAuth: true });
export const PUT = withApiHandler(createOrUpdateBlog, { requireAuth: true });
