/**
 * app/api/admin/[slug]/newsletter/route.ts
 * Admin Newsletter Subscriber & Campaign Management API.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { hasEditorialPermission } from "@/lib/blog/permissions";
import { sendNewsletterCampaign } from "@/lib/blog/newsletterService";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const { slug } = await params;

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
      prisma.newsletterSubscriber.count({ where: { companyId: authRes.companyId, status: "ACTIVE" } }),
      prisma.newsletterSubscriber.count({ where: { companyId: authRes.companyId, status: "UNSUBSCRIBED" } }),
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
  } catch (error: any) {
    console.error("[ADMIN_NEWSLETTER_GET]", error);
    return NextResponse.json({ error: "Failed to fetch newsletter data" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const { slug } = await params;

    const company = await findCompanyCached(slug, "api");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const authRes = await resolveAuthorizedCompany(user, company.id);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    if (!hasEditorialPermission(user?.role, "MANAGE_SUBSCRIBERS")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    if (!body.subject || !body.htmlContent) {
      return NextResponse.json({ error: "subject and htmlContent are required" }, { status: 400 });
    }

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
  } catch (error: any) {
    console.error("[ADMIN_NEWSLETTER_POST]", error);
    return NextResponse.json({ error: error?.message || "Failed to send campaign" }, { status: 500 });
  }
}

