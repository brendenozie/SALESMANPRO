/**
 * lib/blog/articleInput.ts
 *
 * Validates an article sent by the editor. Shared by `/api/admin/post-blog` and
 * `/api/admin/[slug]/blogs`, so both accept and reject the same things.
 */
import { z } from "zod";
import type { BlogStatus } from "@prisma/client";
import type { UpsertBlogInput } from "./contentService";

const text = (max: number) => z.string().max(max).optional().nullable();
const listOrOne = z.union([z.array(z.string().max(150)).max(50), z.string().max(150)]).optional().nullable();
const date = z
  .string()
  .refine((v) => !v || !isNaN(new Date(v).getTime()), "Invalid date")
  .optional()
  .nullable();

const seoSchema = z.object({
  title: text(300),
  description: text(1000),
  keywords: z.array(z.string().max(100)).max(50).optional(),
  ogImage: text(2048),
  noIndex: z.boolean().optional(),
});

export const articleInputSchema = z.object({
  id: z.string().optional().nullable(),
  companyId: z.string().optional().nullable(),
  title: z.string().trim().min(1, "Title is required").max(300, "Title is too long"),
  slug: z.string().trim().max(300).optional().nullable(),
  content: z.string().max(500_000, "Content exceeds maximum size").optional().default(""),
  excerpt: text(1000),
  previewExcerpt: text(1000),
  isFeature: z.boolean().optional(),
  coverImage: text(2048),
  categories: listOrOne,
  category: text(150),
  subCategory: text(150),
  tags: listOrOne,
  author: z.union([z.string().max(150), z.object({ name: z.string().max(150).optional() }).passthrough()]).optional().nullable(),
  // Older clients send SEO as a JSON string
  seo: z
    .preprocess((v) => {
      if (typeof v !== "string") return v;
      try {
        return JSON.parse(v);
      } catch {
        return null;
      }
    }, seoSchema.optional().nullable()),
  status: z
    .enum([
      "IDEA", "ASSIGNED", "DRAFT", "SUBMITTED", "UNDER_REVIEW", "REVISION_REQUESTED",
      "APPROVED", "SCHEDULED", "PUBLISHED", "UPDATED", "ARCHIVED", "REJECTED",
    ])
    .optional(),
  publishedAt: date,
  isPremium: z.boolean().optional(),
  price: z.coerce.number().min(0).max(100_000_000).optional(),
  currency: z.string().max(10).optional(),
  media: z.any().optional(),
  blocks: z.any().optional(),
  articleType: z.string().max(40).optional(),
  visibility: z.enum(["PUBLIC", "PRIVATE", "RESTRICTED", "MEMBERS_ONLY"]).optional(),
  language: z.string().max(20).optional(),
  scheduledAt: date,
  expiresAt: date,
  timezone: z.string().max(80).optional(),
  canonicalUrl: z.union([z.literal(""), z.string().url().max(2048)]).optional().nullable(),
  editorialBrief: text(5000),
  assignedToId: z.string().optional().nullable(),
  reviewerId: z.string().optional().nullable(),
  deadline: date,
  aiAssisted: z.boolean().optional(),
  aiModelUsed: text(120),
});

export type ArticleInput = z.output<typeof articleInputSchema>;

const toList = (v?: string[] | string | null) => (Array.isArray(v) ? v : v ? [v] : []);

function authorNameFrom(author: ArticleInput["author"]): string | undefined {
  if (typeof author === "string") return author.trim() || undefined;
  return author?.name?.trim() || undefined;
}

export function toArticleInput(
  body: ArticleInput,
): Omit<UpsertBlogInput, "companyId" | "actorId" | "actorName" | "actorRole"> {
  const status = (body.status || "DRAFT") as BlogStatus;
  return {
    id: body.id || undefined,
    title: body.title,
    slug: body.slug || undefined,
    content: body.content || "",
    excerpt: body.excerpt || null,
    previewExcerpt: body.previewExcerpt || body.excerpt || null,
    coverImage: body.coverImage || null,
    categories: toList(body.categories),
    category: body.category || null,
    subCategory: body.subCategory || null,
    tags: toList(body.tags),
    authorName: authorNameFrom(body.author),
    status,
    articleType: body.articleType || "ARTICLE",
    visibility: body.visibility || "PUBLIC",
    language: body.language || "en",
    scheduledAt: body.scheduledAt || (status === "SCHEDULED" ? body.publishedAt : null),
    expiresAt: body.expiresAt || null,
    timezone: body.timezone || "Africa/Nairobi",
    canonicalUrl: body.canonicalUrl || null,
    editorialBrief: body.editorialBrief || null,
    assignedToId: body.assignedToId || null,
    reviewerId: body.reviewerId || null,
    deadline: body.deadline || null,
    isFeature: Boolean(body.isFeature),
    isPremium: Boolean(body.isPremium),
    price: body.price || 0,
    currency: body.currency || "KES",
    media: body.media ?? undefined,
    blocks: body.blocks ?? undefined,
    seo: body.seo || null,
    aiAssisted: Boolean(body.aiAssisted),
    aiModelUsed: body.aiModelUsed || null,
  };
}
