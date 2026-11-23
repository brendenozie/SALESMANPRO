import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { requireStoreQualityAdmin } from "@/lib/store-quality/auth";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import { getVerticalBenchmark } from "@/lib/store-quality/vertical-framework";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ companyId: string }> }
) {
  const auth = await requireStoreQualityAdmin();
  if (!auth.authorized) return auth.response;

  const { companyId: identifier } = await context.params;
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(identifier);

  try {
    const company = await prisma.company.findFirst({
      where: {
        OR: [...(isObjectId ? [{ id: identifier }] : []), { slug: identifier }],
      },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        website: {
          select: { id: true, templateKey: true, status: true, publishedAt: true },
        },
        _count: {
          select: {
            Product: true,
            marketplaceListings: true,
            Payment: true,
            serviceBookings: true,
            serviceJobCards: true,
            blogs: true,
            websitePages: true,
          },
        },
      },
    });

    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
    }

    const taxonomy = resolveVerticalTaxonomy(company, company.slug, company.user?.role || undefined);
    const benchmark = getVerticalBenchmark(taxonomy.verticalKey);

    const [audits, issues, testRuns, staffProfiles] = await Promise.all([
      prisma.storeQualityAudit.findMany({
        where: { companyId: company.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.storeQualityIssue.findMany({
        where: { companyId: company.id },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      }),
      prisma.storeQualityTestRun.findMany({
        where: { companyId: company.id },
        orderBy: { createdAt: "desc" },
        take: 15,
      }),
      prisma.staffProfile.findMany({
        where: { companyId: company.id },
        select: { id: true, role: true, employmentStatus: true, user: { select: { name: true, email: true } } },
        take: 25,
      }),
    ]);

    return NextResponse.json({
      success: true,
      store: {
        id: company.id,
        name: company.name,
        slug: company.slug,
        category: company.category,
        variant: company.variant,
        verticalKey: taxonomy.verticalKey,
        verticalDisplayName: benchmark.displayName,
        archetype: benchmark.archetype,
        logoUrl: company.logoUrl,
        bannerUrl: company.bannerUrl,
        domain: company.domain || `${company.slug}.salesmanpro.site`,
        hasWebsite: Boolean(company.hasWebsite),
        showOnGhuba: Boolean(company.showOnGhuba),
        currency: company.currency,
        locale: company.locale,
        contactEmail: company.contactEmail,
        contactPhone: company.contactPhone,
        address: company.address,
        createdAt: company.createdAt,
        updatedAt: company.updatedAt,
        owner: company.user,
        website: company.website,
        counts: company._count,
        staffCount: staffProfiles.length,
        staff: staffProfiles,
        keyAdminRoutes: benchmark.keyAdminRoutes,
        verticalFeatureNames: benchmark.verticalFeatureNames,
      },
      latestAudit: audits[0] || null,
      auditHistory: audits,
      issues,
      testRuns,
    });
  } catch (err: any) {
    console.error("[GET /api/super-admin/store-quality/[companyId]]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to load store quality details" },
      { status: 500 }
    );
  }
}
