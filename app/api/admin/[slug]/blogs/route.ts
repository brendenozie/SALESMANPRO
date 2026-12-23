/**
 * app/api/admin/[slug]/blogs/route.ts
 * Editorial Blog Management API (list, filter, create, run scheduled publications).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeBlogAdmin } from "@/lib/blog/access";
import { listAdminBlogs } from "@/lib/blog/contentService";
import { articleInputSchema, toArticleInput, type ArticleInput } from "@/lib/blog/articleInput";
import { EditorialError, executeScheduledPublications, saveArticle } from "@/lib/blog/lifecycle";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const postSchema = z.union([z.object({ action: z.literal("execute_scheduled") }), articleInputSchema]);

export const GET = withApiHandler(
  async (request, context) => {
    try {
      const { slug } = await context.params;
      const auth = await authorizeBlogAdmin(context.user, slug);
      if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

      const q = new URL(request.url).searchParams;
      const { blogs, total, page, limit } = await listAdminBlogs(auth.companyId, auth.access.visibleArticles, {
        status: q.get("status"),
        trashed: q.get("trashed") === "true",
        articleType: q.get("articleType"),
        category: q.get("category"),
        authorId: q.get("mine") === "true" ? auth.access.userId : q.get("authorId"),
        search: q.get("search"),
        health: q.get("health"),
        sort: q.get("sort"),
        page: parseInt(q.get("page") || "1", 10) || 1,
        limit: parseInt(q.get("limit") || "20", 10) || 20,
      });

      return NextResponse.json({
        success: true,
        blogs,
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      });
    } catch (error) {
      console.error("[ADMIN_BLOGS_GET_ERROR]", error);
      return NextResponse.json({ error: "Failed to load articles" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

export const POST = withApiHandler(
  async (request, context) => {
    try {
      const { slug } = await context.params;
      const auth = await authorizeBlogAdmin(context.user, slug);
      if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

      const parsed = await parseJsonBody(request, postSchema);
      if (!parsed.success) return parsed.response;

      if ("action" in parsed.data && parsed.data.action === "execute_scheduled") {
        if (!auth.access.can("PUBLISH_ARTICLE")) {
          return NextResponse.json({ error: "You do not have permission to do this" }, { status: 403 });
        }
        const result = await executeScheduledPublications(auth.companyId);
        return NextResponse.json({ success: true, ...result });
      }

      // This route only creates. Without this, a body carrying another article's id would edit it.
      const input = { ...toArticleInput(parsed.data as ArticleInput), id: undefined };
      const { blog, status } = await saveArticle(auth.access, input);
      return NextResponse.json({ success: true, blog, status }, { status: 201 });
    } catch (error) {
      if (error instanceof EditorialError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      console.error("[ADMIN_BLOGS_POST_ERROR]", error);
      return NextResponse.json({ error: "Failed to create article" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
