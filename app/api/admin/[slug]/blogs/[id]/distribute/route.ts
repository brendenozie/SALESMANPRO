/**
 * app/api/admin/[slug]/blogs/[id]/distribute/route.ts
 * Independent social media distribution endpoint for approved/published blog articles.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";
import { hasEditorialPermission } from "@/lib/blog/permissions";
import { distributeBlogToSocial } from "@/lib/blog/distributionService";
import { SocialPlatform } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const distributeSchema = z.object({
  platforms: z.array(z.string()).min(1, "platforms array is required"),
  customMessage: z.string().optional(),
  hashtags: z.array(z.string()).optional(),
  scheduledAt: z.string().optional(),
  articleUrl: z.string().optional(),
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

      const company = await findCompanyCached(slug, "api");
      if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

      const authRes = await resolveAuthorizedCompany(user, company.id);
      if (!authRes.authorized || !authRes.companyId) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }

      if (!hasEditorialPermission(user?.role, "PUBLISH_SOCIAL")) {
        return NextResponse.json(
          { error: "Forbidden: cannot publish to social channels" },
          { status: 403 }
        );
      }

      const parsed = await parseJsonBody(request, distributeSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const body = parsed.data;
      const platforms = body.platforms as SocialPlatform[];

      const host =
        company.domain && !company.domain.includes("salesmanpro.")
          ? `https://${company.domain.replace(/^https?:\/\//, "")}`
          : `https://${company.slug}.salesmanpro.store`;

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
        articleUrl: body.articleUrl || `${host}/blog/listings/${blogRecord.slug || id}`,
      });

      return NextResponse.json({ success: true, ...result });
    } catch (error) {
      console.error("[ADMIN_BLOG_DISTRIBUTE_ERROR]", error);
      return NextResponse.json({ error: "Social distribution failed" }, { status: 400 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
