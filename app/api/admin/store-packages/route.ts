import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { z } from "zod";
import {
  createStorePackage,
  getPackageAnalytics,
  listStorePackages,
  syncCompanyPricingTiersToStorePackages,
} from "@/lib/packages/packageService";
import { StorePackageType } from "@prisma/client";

const createPackageSchema = z.object({
  name: z.string().min(2).max(160),
  packageType: z.nativeEnum(StorePackageType).default("PRODUCT_BUNDLE"),
  basePrice: z.coerce.number().min(0),
}).passthrough();

async function handleGet(request: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context required.", 403);
  }

  const { searchParams } = new URL(request.url);
  const packageType = searchParams.get("packageType") as StorePackageType | null;
  const vertical = searchParams.get("vertical") || undefined;
  const search = searchParams.get("search") || undefined;
  const includeAnalytics = searchParams.get("analytics") === "true";
  const includeCatalog = searchParams.get("includeCatalog") === "true";

  const [packages, analytics, catalogItems] = await Promise.all([
    listStorePackages(companyId, {
      packageType: packageType || undefined,
      vertical,
      search,
    }),
    includeAnalytics ? getPackageAnalytics(companyId) : Promise.resolve(null),
    includeCatalog
      ? prisma.marketplaceListings.findMany({
          where: {
            companyId,
            itemType: { not: "PACKAGE" },
          },
          select: {
            id: true,
            name: true,
            itemType: true,
            finalPrice: true,
            sellingPrice: true,
            productId: true,
            category: true,
          },
          orderBy: { name: "asc" },
          take: 300,
        })
      : Promise.resolve(null),
  ]);

  return formatResponse(
    true,
    includeAnalytics || includeCatalog ? { packages, analytics, catalogItems: catalogItems || [] } : packages,
    "Store packages fetched successfully",
    200,
  );
}

async function handlePost(request: Request, context: any) {
  const companyId = context.companyId || context.user?.companyId;
  const actorUserId = context.user?.id;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context required.", 403);
  }

  const rawBody = await request.clone().json().catch(() => null);
  if (rawBody?.action === "SYNC_FROM_PRICING_TIERS") {
    const syncResult = await syncCompanyPricingTiersToStorePackages(companyId, undefined, {
      actorUserId,
    });
    return formatResponse(true, syncResult, "Store wizard packages synced & matched with catalog", 200);
  }

  const parsed = await parseJsonBody(request, createPackageSchema);
  if (!parsed.success) return parsed.response;

  const pkg = await createStorePackage(companyId, parsed.data as any, actorUserId);
  return formatResponse(true, pkg, "Store package created successfully", 201);
}

export const GET = withApiHandler(handleGet, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.view"],
});

export const POST = withApiHandler(handlePost, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.create"],
});
