/**
 * app/api/admin/[slug]/blogs/[id]/distribute/route.ts
 * Independent social media distribution endpoint for approved/published blog articles.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { authorizeBlogAdmin } from "@/lib/blog/access";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { distributeBlogToSocial } from "@/lib/blog/distributionService";
import { resolveStoreBaseUrl } from "@/lib/blog/links";
import { SocialPlatform } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const distributeSchema = z.object({
  platforms: z.array(z.nativeEnum(SocialPlatform)).min(1, "Choose at least one platform"),
  customMessage: z.string().optional(),
  hashtags: z.array(z.string()).optional(),
  scheduledAt: z.string().optional(),
});

export const POST = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;
      const id = resolvedParams?.id;

      if (!id || !isValidObjectId(id)) {
        return NextResponse.json({ error: "Valid article ID is required" }, { status: 400 });
      }

      const authRes = await authorizeBlogAdmin(user, slug, "PUBLISH_SOCIAL");
      if (!authRes.ok) return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      const company = authRes.company;

      const parsed = await parseJsonBody(request, distributeSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const body = parsed.data;
      const platforms = body.platforms;

      const host = resolveStoreBaseUrl(company);

      const blogRecord = await prisma.blog.findFirst({
        where: { id, companyId: authRes.companyId, isDeleted: false },
        select: { slug: true },
      });

      if (!blogRecord) {
        return NextResponse.json({ error: "Article not found" }, { status: 404 });
      }

      const result = await distributeBlogToSocial({
        blogId: id,
        companyId: authRes.companyId,
        userId: user?.id,
        platforms,
        customMessage: body.customMessage,
        hashtags: body.hashtags,
        scheduledAt: body.scheduledAt,
        articleUrl: `${host}/blog/listings/${blogRecord.slug || id}`,
      });

      return NextResponse.json({ success: true, ...result });
    } catch (error) {
      console.error("[ADMIN_BLOG_DISTRIBUTE_ERROR]", error);
      const message = error instanceof Error && error.message.startsWith("Publish the article first")
        ? error.message
        : "Social distribution failed";
      return NextResponse.json({ error: message }, { status: 400 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
