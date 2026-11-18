import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasDashboardRole } from "@/lib/auth/authorization";
import prisma from "@/server/db/prismadb";
import { buildCanonicalUrl, PRIMARY_PLATFORM_DOMAIN, PRIMARY_GHUBA_DOMAIN } from "@/lib/seo/canonical-builder";
import { evaluateListingSEOReadiness } from "@/lib/seo/seo-validation";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = (await getServerSession(authOptions as any)) as any;
    if (!session?.user || !hasDashboardRole(session.user.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const [totalActiveStores, totalApprovedListings, sampleListing] = await Promise.all([
      prisma.company.count({
        where: { slug: { not: null } },
      }),
      prisma.marketplaceListings.count({
        where: {
          isAvailable: true,
          ghubaAdminApproved: true,
          ghubaStatus: "APPROVED",
        },
      }),
      prisma.marketplaceListings.findFirst({
        where: {
          isAvailable: true,
          ghubaAdminApproved: true,
        },
        select: {
          id: true,
          name: true,
          description: true,
          finalPrice: true,
          sellingPrice: true,
          images: true,
          brand: true,
          isAvailable: true,
        },
      }),
    ]);

    const sampleReadiness = sampleListing
      ? evaluateListingSEOReadiness(sampleListing as any)
      : null;

    const canonicalTests = {
      platform: buildCanonicalUrl({ siteType: "SALESMANPRO", path: "/" }),
      ghuba: buildCanonicalUrl({ siteType: "GHUBA", path: "/" }),
      tenantSubdomainSample: buildCanonicalUrl({
        siteType: "TENANT_STORE",
        tenant: { slug: "sample-store" },
        path: "/products/123",
      }),
      tenantCustomDomainSample: buildCanonicalUrl({
        siteType: "TENANT_STORE",
        tenant: { slug: "sample-store", domain: "examplebrand.co.ke" },
        path: "/products/123",
      }),
    };

    return NextResponse.json({
      status: "HEALTHY",
      timestamp: new Date().toISOString(),
      surfaces: {
        platform: {
          primaryDomain: PRIMARY_PLATFORM_DOMAIN,
          indexableStoresCount: totalActiveStores,
        },
        ghubaMarketplace: {
          primaryDomain: PRIMARY_GHUBA_DOMAIN,
          indexableApprovedListingsCount: totalApprovedListings,
        },
      },
      sampleAudit: {
        listingId: sampleListing?.id,
        seoReadiness: sampleReadiness,
      },
      canonicalVerification: canonicalTests,
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        status: "ERROR",
        message: error?.message || "Failed to query SEO diagnostics",
      },
      { status: 500 }
    );
  }
}
