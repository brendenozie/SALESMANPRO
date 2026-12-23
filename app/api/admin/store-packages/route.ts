import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody, peekJsonBody } from "@/lib/api/parseBody";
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
  const actorUserId = context.user?.id;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context required.", 403);
  }

  const { searchParams } = new URL(request.url);
  const packageType = searchParams.get("packageType") as StorePackageType | null;
  const vertical = searchParams.get("vertical") || undefined;
  const search = searchParams.get("search") || undefined;
  const includeAnalytics = searchParams.get("analytics") === "true";
  const includeCatalog = searchParams.get("includeCatalog") === "true";

  // Auto-sync any packages added in Store Creation / Editing (Company.pricingTiers) that aren't in StorePackage yet
  try {
    const companyMeta = await prisma.company.findUnique({
      where: { id: companyId },
      select: { pricingTiers: true, currency: true, category: true },
    });
    const wizardTiers = Array.isArray(companyMeta?.pricingTiers)
      ? (companyMeta!.pricingTiers as any[]).filter((t) => String(t?.name || "").trim().length > 0)
      : [];
    if (wizardTiers.length > 0) {
      const existingNames = await prisma.storePackage.findMany({
        where: { companyId },
        select: { name: true },
      });
      const existingSet = new Set(existingNames.map((e) => e.name.trim().toLowerCase()));
      const hasMissing = wizardTiers.some(
        (t) => !existingSet.has(String(t.name).trim().toLowerCase()),
      );
      if (hasMissing) {
        await syncCompanyPricingTiersToStorePackages(companyId, wizardTiers, {
          currency: companyMeta?.currency || "KES",
          vertical: companyMeta?.category || undefined,
          actorUserId,
        });
      }
    }
  } catch (autoSyncErr) {
    console.warn("[STORE_PACKAGES_AUTO_SYNC_WARNING]", autoSyncErr);
  }

  const [packages, analytics, catalogListings, catalogProducts, catalogServices] = await Promise.all([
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
          },
          select: {
            id: true,
            name: true,
            itemType: true,
            finalPrice: true,
            sellingPrice: true,
            productId: true,
            category: true,
            status: true,
          },
          orderBy: { name: "asc" },
          take: 400,
        })
      : Promise.resolve(null),
    includeCatalog
      ? prisma.product.findMany({
          where: { companyId, active: true },
          select: {
            id: true,
            name: true,
            sellingPrice: true,
            finalPrice: true,
            category: true,
            quantity: true,
          },
          orderBy: { name: "asc" },
          take: 300,
        })
      : Promise.resolve(null),
    includeCatalog
      ? prisma.service.findMany({
          where: { companyId },
          select: {
            id: true,
            name: true,
            price: true,
            duration: true,
          },
          orderBy: { name: "asc" },
          take: 200,
        })
      : Promise.resolve(null),
  ]);

  let catalogItems: any[] = [];
  if (includeCatalog) {
    const linkedProductIds = new Set<string>();
    for (const ml of catalogListings || []) {
      const normType = String(ml.itemType || "PRODUCT").toUpperCase();
      if (normType === "PACKAGE" || ml.status === "REJECTED") continue;
      if (ml.productId) linkedProductIds.add(ml.productId);
      catalogItems.push({
        key: `ml:${ml.id}`,
        source: "MARKETPLACE",
        marketplaceListingId: ml.id,
        productId: ml.productId || null,
        serviceId: null,
        name: ml.name,
        itemType: normType,
        price: Number(ml.finalPrice ?? ml.sellingPrice ?? 0),
        category: ml.category || null,
      });
    }
    for (const prod of catalogProducts || []) {
      if (linkedProductIds.has(prod.id)) continue;
      catalogItems.push({
        key: `prod:${prod.id}`,
        source: "PRODUCT",
        marketplaceListingId: null,
        productId: prod.id,
        serviceId: null,
        name: prod.name,
        itemType: "PRODUCT",
        price: Number(prod.finalPrice ?? prod.sellingPrice ?? 0),
        category: prod.category || null,
        quantity: prod.quantity ?? 0,
      });
    }
    for (const svc of catalogServices || []) {
      catalogItems.push({
        key: `svc:${svc.id}`,
        source: "SERVICE",
        marketplaceListingId: null,
        productId: null,
        serviceId: svc.id,
        name: svc.name,
        itemType: "SERVICE",
        price: Number(svc.price ?? 0),
        category: svc.duration || "Service",
      });
    }
  }

  return formatResponse(
    true,
    includeAnalytics || includeCatalog ? { packages, analytics, catalogItems } : packages,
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

  const rawBody = await peekJsonBody(request);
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
  requiredPermissions: ["products.view"], companyRecords: { productId: "product", marketplaceListingId: "marketplaceListings", serviceId: "service" },
});

export const POST = withApiHandler(handlePost, {
  requireAuth: true,
  requireTenant: true,
  requiredPermissions: ["products.create"], companyRecords: { productId: "product", marketplaceListingId: "marketplaceListings", serviceId: "service" },
});
