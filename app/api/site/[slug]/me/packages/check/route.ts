import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";

export interface PackageCoverageMatch {
  covered: boolean;
  customerPackageId: string;
  packageName: string;
  tierName?: string | null;
  voucherCode: string;
  expiresAt?: string | null;
  entitlementId: string;
  entitlementTitle: string;
  componentType: string;
  remainingUnits: number;
  totalUnits: number;
}

async function getActiveCustomerPackages(companyId: string, session: any) {
  const userId = (session.user as any)?.id;
  const email = session.user?.email || undefined;
  const consumer = userId
    ? await prisma.consumer.findUnique({ where: { userId }, select: { id: true } })
    : null;

  const orClauses: any[] = [];
  if (userId) orClauses.push({ userId });
  if (consumer?.id) orClauses.push({ consumerId: consumer.id });
  if (email) orClauses.push({ customerEmail: email });

  if (orClauses.length === 0) return [];

  const now = new Date();
  return prisma.customerPackage.findMany({
    where: {
      companyId,
      status: { in: ["ACTIVE", "PARTIALLY_REDEEMED"] },
      OR: orClauses,
      AND: [
        {
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      ],
    },
    include: {
      entitlements: {
        where: {
          status: "ACTIVE",
          remainingUnits: { gt: 0 },
        },
      },
    },
    orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
  });
}

function findMatchingCoverage(
  packages: any[],
  query: { listingId?: string | null; productId?: string | null; name?: string | null },
): PackageCoverageMatch | null {
  const targetListingId = query.listingId?.trim() || null;
  const targetProductId = query.productId?.trim() || null;
  const normalizedName = query.name?.trim().toLowerCase() || null;

  // Pass 1: Exact ID match (marketplaceListingId / productId)
  if (targetListingId || targetProductId) {
    for (const cp of packages) {
      for (const ent of cp.entitlements || []) {
        if (
          ent.targetId &&
          ((targetListingId && ent.targetId === targetListingId) ||
            (targetProductId && ent.targetId === targetProductId))
        ) {
          return {
            covered: true,
            customerPackageId: cp.id,
            packageName: cp.packageName,
            tierName: cp.tierName,
            voucherCode: cp.voucherCode,
            expiresAt: cp.expiresAt ? new Date(cp.expiresAt).toISOString() : null,
            entitlementId: ent.id,
            entitlementTitle: ent.title,
            componentType: ent.componentType,
            remainingUnits: ent.remainingUnits,
            totalUnits: ent.totalUnits,
          };
        }
      }
    }
  }

  // Pass 2: Case-insensitive name match fallback (for sample items not yet linked to a listingId)
  if (normalizedName) {
    for (const cp of packages) {
      for (const ent of cp.entitlements || []) {
        const entTitle = String(ent.title || "").trim().toLowerCase();
        if (entTitle && (entTitle === normalizedName || entTitle.includes(normalizedName) || normalizedName.includes(entTitle))) {
          return {
            covered: true,
            customerPackageId: cp.id,
            packageName: cp.packageName,
            tierName: cp.tierName,
            voucherCode: cp.voucherCode,
            expiresAt: cp.expiresAt ? new Date(cp.expiresAt).toISOString() : null,
            entitlementId: ent.id,
            entitlementTitle: ent.title,
            componentType: ent.componentType,
            remainingUnits: ent.remainingUnits,
            totalUnits: ent.totalUnits,
          };
        }
      }
    }
  }

  return null;
}

/**
 * GET /api/site/[slug]/me/packages/check?listingId=...&productId=...&name=...
 * Checks whether the logged-in customer has an active, non-expired package covering a single item.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: true, covered: false, data: null });
    }

    const { slug } = await params;
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!company) {
      return NextResponse.json({ success: true, covered: false, data: null });
    }

    const { searchParams } = new URL(request.url);
    const listingId = searchParams.get("listingId");
    const productId = searchParams.get("productId");
    const name = searchParams.get("name");

    if (!listingId && !productId && !name) {
      return NextResponse.json({ success: true, covered: false, data: null });
    }

    const packages = await getActiveCustomerPackages(company.id, session);
    const match = findMatchingCoverage(packages, { listingId, productId, name });

    return NextResponse.json({
      success: true,
      covered: Boolean(match),
      data: match,
    });
  } catch (error) {
    console.error("[PACKAGE_COVERAGE_CHECK_GET_ERROR]", error);
    return NextResponse.json({ success: true, covered: false, data: null });
  }
}

const batchCheckSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      marketplaceListingId: z.string().nullable().optional(),
      productId: z.string().nullable().optional(),
      name: z.string().nullable().optional(),
    }),
  ),
});

/**
 * POST /api/site/[slug]/me/packages/check
 * Batch check for all cart items in a single DB query (used by CheckoutPackageGuard).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: true, matches: {} });
    }

    const { slug } = await params;
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!company) {
      return NextResponse.json({ success: true, matches: {} });
    }

    const parsed = await parseJsonBody(request, batchCheckSchema);
    if (!parsed.success) return parsed.response;

    const packages = await getActiveCustomerPackages(company.id, session);
    const matches: Record<string, PackageCoverageMatch> = {};

    for (const item of parsed.data.items) {
      const match = findMatchingCoverage(packages, {
        listingId: item.marketplaceListingId || item.id,
        productId: item.productId,
        name: item.name,
      });
      if (match) {
        matches[item.id] = match;
      }
    }

    return NextResponse.json({ success: true, matches });
  } catch (error) {
    console.error("[PACKAGE_COVERAGE_CHECK_POST_ERROR]", error);
    return NextResponse.json({ success: true, matches: {} });
  }
}
