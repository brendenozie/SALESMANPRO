/**
 * app/api/admin/[slug]/blog-comments/route.ts
 * Blog comment moderation endpoint (APPROVED | HIDDEN | SPAM | DELETED).
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { hasEditorialPermission } from "@/lib/blog/permissions";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";

const moderateCommentSchema = z.object({
  commentId: objectIdSchema,
  status: z.enum(["PENDING", "APPROVED", "HIDDEN", "SPAM", "DELETED"]),
});

export const GET = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;

      const company = await findCompanyCached(slug, "api");
      if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

      const authRes = await resolveAuthorizedCompany(user, company.id);
      if (!authRes.authorized || !authRes.companyId) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }
      if (!hasEditorialPermission(user?.role, "MODERATE_COMMENTS")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const { searchParams } = new URL(request.url);
      const status = searchParams.get("status");
      const blogId = searchParams.get("blogId");

      const where: any = {
        blog: { companyId: authRes.companyId },
        ...(status && status !== "ALL" ? { status } : {}),
        ...(blogId ? { blogId } : {}),
      };

      const comments = await prisma.comment.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 100,
        include: {
          blog: { select: { id: true, title: true, slug: true } },
          user: { select: { id: true, name: true, email: true, image: true } },
        },
      });

      return NextResponse.json({ success: true, comments });
    } catch (error) {
      console.error("[ADMIN_BLOG_COMMENTS_GET]", error);
      return NextResponse.json({ error: "Failed to load comments" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

export const PATCH = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;

      const company = await findCompanyCached(slug, "api");
      if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

      const authRes = await resolveAuthorizedCompany(user, company.id);
      if (!authRes.authorized || !authRes.companyId) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }
      if (!hasEditorialPermission(user?.role, "MODERATE_COMMENTS")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const parsed = await parseJsonBody(request, moderateCommentSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const { commentId, status } = parsed.data;

      const existing = await prisma.comment.findFirst({
        where: { id: commentId, blog: { companyId: authRes.companyId } },
      });
      if (!existing) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

      const updated = await prisma.comment.update({
        where: { id: commentId },
        data: { status },
      });

      return NextResponse.json({ success: true, comment: updated });
    } catch (error) {
      console.error("[ADMIN_BLOG_COMMENTS_PATCH]", error);
      return NextResponse.json({ error: "Failed to moderate comment" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
