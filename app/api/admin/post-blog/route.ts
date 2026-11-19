import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { canMutateArticle, hasEditorialPermission } from "@/lib/blog/permissions";
import { upsertBlog } from "@/lib/blog/contentService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const parseJsonSafely = (data: any, fallback: any = null) => {
  try {
    return typeof data === "string" ? JSON.parse(data) : data;
  } catch {
    return fallback;
  }
};

const createOrUpdateBlog = async (req: Request, context: any) => {
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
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

  if (!title || !content) {
    return formatResponse(
      false,
      null,
      "Missing required fields: title or content.",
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
  const safeAuthor = parseJsonSafely(author, {});
  const safeSeo = parseJsonSafely(seo, null);

  const blog = await upsertBlog({
    id,
    companyId,
    title,
    slug,
    content,
    excerpt: excerpt || null,
    previewExcerpt: previewExcerpt || excerpt || null,
    coverImage: coverImage || null,
    categories: safeCategories,
    category: category || null,
    subCategory: subCategory || null,
    tags: safeTags,
    authorId: user?.id || null,
    authorName: safeAuthor?.name || user?.name || undefined,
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
