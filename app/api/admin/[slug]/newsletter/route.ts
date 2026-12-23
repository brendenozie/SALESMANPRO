/**
 * app/api/admin/[slug]/newsletter/route.ts
 * Admin Newsletter Subscriber & Campaign Management API.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { authorizeBlogAdmin } from "@/lib/blog/access";
import { NoSubscribersError, sendNewsletterCampaign } from "@/lib/blog/newsletterService";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";

const newsletterPostSchema = z.object({
  subject: z.string().trim().min(1, "subject and htmlContent are required"),
  htmlContent: z.string().min(1, "subject and htmlContent are required"),
  previewText: z.string().optional(),
  blogId: objectIdSchema.optional(),
  segmentTags: z.array(z.string()).optional(),
});

export const GET = withApiHandler(
  async (_request, context) => {
    try {
      const user = context.user as any;
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;

      const authRes = await authorizeBlogAdmin(user, slug, "MANAGE_SUBSCRIBERS");
      if (!authRes.ok) return NextResponse.json({ error: authRes.error }, { status: authRes.status });

      const [subscribers, activeCount, unsubscribedCount, campaigns] = await Promise.all([
        prisma.newsletterSubscriber.findMany({
          where: { companyId: authRes.companyId },
          orderBy: { createdAt: "desc" },
          take: 100,
          // Not the unsubscribe or confirm tokens: they act on the subscriber's behalf.
          select: { id: true, email: true, name: true, phone: true, status: true, tags: true, consentSource: true, consentRecordedAt: true, createdAt: true },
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

      const authRes = await authorizeBlogAdmin(user, slug, "MANAGE_SUBSCRIBERS");
      if (!authRes.ok) return NextResponse.json({ error: authRes.error }, { status: authRes.status });

      const parsed = await parseJsonBody(request, newsletterPostSchema);
      if (!parsed.success) {
      return parsed.response;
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
      if (error instanceof NoSubscribersError) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      console.error("[ADMIN_NEWSLETTER_POST]", error);
      return NextResponse.json({ error: "Failed to send campaign" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
