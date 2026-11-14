/**
 * app/api/admin/[slug]/blogs/[id]/distribute/route.ts
 * Independent social media distribution endpoint for approved/published blog articles.
 */
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { hasEditorialPermission } from "@/lib/blog/permissions";
import { distributeBlogToSocial } from "@/lib/blog/distributionService";
import { SocialPlatform } from "@prisma/client";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const { slug, id } = await params;

    const company = await findCompanyCached(slug, "api");
    if (!company) return NextResponse.json({ error: "Store not found" }, { status: 404 });

    const authRes = await resolveAuthorizedCompany(user, company.id);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    if (!hasEditorialPermission(user?.role, "PUBLISH_SOCIAL")) {
      return NextResponse.json({ error: "Forbidden: cannot publish to social channels" }, { status: 403 });
    }

    const body = await request.json();
    const platforms = body.platforms as SocialPlatform[];
    if (!Array.isArray(platforms) || platforms.length === 0) {
      return NextResponse.json({ error: "platforms array is required" }, { status: 400 });
    }

    const host = company.domain && !company.domain.includes("salesmanpro.")
      ? `https://${company.domain.replace(/^https?:\/\//, "")}`
      : `https://${company.slug}.salesmanpro.store`;

    const blogRecord = await prisma.blog.findFirst({
      where: { id, companyId: authRes.companyId, isDeleted: false },
      select: { slug: true },
    });

    const result = await distributeBlogToSocial({
      blogId: id,
      companyId: authRes.companyId,
      userId: user?.id,
      platforms,
      customMessage: body.customMessage,
      hashtags: body.hashtags,
      scheduledAt: body.scheduledAt,
      articleUrl: body.articleUrl || `${host}/blog/listings/${blogRecord?.slug || id}`,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    console.error("[ADMIN_BLOG_DISTRIBUTE_ERROR]", error);
    return NextResponse.json({ error: error?.message || "Social distribution failed" }, { status: 400 });
  }
}

