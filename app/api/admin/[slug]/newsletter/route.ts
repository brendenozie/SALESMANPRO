/**
 * app/api/admin/[slug]/newsletter/route.ts
 * Admin Newsletter Subscriber & Campaign Management API.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { hasEditorialPermission } from "@/lib/blog/permissions";
import { sendNewsletterCampaign } from "@/lib/blog/newsletterService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const newsletterPostSchema = z.object({
  subject: z.string().trim().min(1, "subject and htmlContent are required"),
  htmlContent: z.string().min(1, "subject and htmlContent are required"),
  previewText: z.string().optional(),
  blogId: z.string().optional(),
  segmentTags: z.array(z.string()).optional(),
});

export const GET = withApiHandler(
  async (_request, context) => {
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
      if (!hasEditorialPermission(user?.role, "MANAGE_SUBSCRIBERS")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const [subscribers, activeCount, unsubscribedCount, campaigns] = await Promise.all([
        prisma.newsletterSubscriber.findMany({
          where: { companyId: authRes.companyId },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        prisma.newsletterSubscriber.count({
          where: { companyId: authRes.companyId, status: "ACTIVE" },
        }),
        prisma.newsletterSubscriber.count({
          where: { companyId: authRes.companyId, status: "UNSUBSCRIBED" },
        }),
        prisma.newsletterCampaign.findMany({
          where: { companyId: authRes.companyId },
          orderBy: { createdAt: "desc" },
          take: 25,
        }),
      ]);

      return NextResponse.json({
        success: true,
        stats: { activeCount, unsubscribedCount, totalCount: activeCount + unsubscribedCount },
        subscribers,
        campaigns,
      });
    } catch (error) {
      console.error("[ADMIN_NEWSLETTER_GET]", error);
      return NextResponse.json({ error: "Failed to fetch newsletter data" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);

export const POST = withApiHandler(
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
      if (!hasEditorialPermission(user?.role, "MANAGE_SUBSCRIBERS")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const parsed = await parseJsonBody(request, newsletterPostSchema);
      if ("error" in parsed) {
        return parsed.error;
      }

      const body = parsed.data;

      const campaign = await sendNewsletterCampaign({
        companyId: authRes.companyId,
        subject: body.subject,
        previewText: body.previewText,
        htmlContent: body.htmlContent,
        blogId: body.blogId,
        segmentTags: body.segmentTags,
        createdById: user?.id,
      });

      return NextResponse.json({ success: true, campaign }, { status: 201 });
    } catch (error) {
      console.error("[ADMIN_NEWSLETTER_POST]", error);
      return NextResponse.json({ error: "Failed to send campaign" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
