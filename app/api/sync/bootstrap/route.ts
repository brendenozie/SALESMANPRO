import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { APP_COMPANY_SELECT, serializeAppCompany } from "@/lib/auth/appCompanyResolver";
import {
  verifyRegisteredDeviceAccess,
  getProvisionedStaffPinDigests,
  issueDeviceOfflineGrant,
  getOfflineGrantPublicKeyInfo,
} from "@/lib/sync/offlineGrantService";
import { getHeadSequence } from "@/lib/sync/changeLogService";
import { getCorsHeaders } from "@/lib/cors";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";
import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac/authorize";
import { maySyncRead } from "@/lib/sync/entityAccess";

const requestPayloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-POS-Device-Id, X-POS-Company-Id, X-POS-Store-Id, X-Offline-Grant",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * POST /api/sync/bootstrap
 * Paginated initial data provisioning & cursor-expiration recovery endpoint.
 * Returns store settings, product catalog + authoritative stock, customers,
 * staff PIN digests, active POS session, and the current `headSequence` cursor.
 */
export const POST = withApiHandler(async (req, context) => {
  try {
    const raw_body = await req.json().catch(() => ({}));
    const parsed_body = requestPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return NextResponse.json({ success: false, error: "Invalid request payload" }, { status: 400 });
    const body = parsed_body.data as any;
    const requestedCompanyId =
      body.companyId || req.headers.get("x-pos-company-id") || undefined;
    const storeId =
      body.storeId || req.headers.get("x-pos-store-id") || null;
    const deviceId = (
      body.deviceId ||
      req.headers.get("x-pos-device-id") ||
      `DEV_${context.user?.id?.slice(-6) || "POS"}`
    ).trim();

    const tenantScope = await resolveStaffCompany(
      context.user,
      requestedCompanyId
    );
    if (!tenantScope.authorized || !tenantScope.companyId) {
      return NextResponse.json(
        {
          success: false,
          code: "TENANT_ISOLATION_VIOLATION",
          error: tenantScope.error || "Forbidden: Unauthorized tenant scope",
        },
        { status: tenantScope.status || 403, headers: CORS_HEADERS }
      );
    }

    const companyId = tenantScope.companyId;

    const accessCheck = await verifyRegisteredDeviceAccess({
      companyId,
      deviceId,
    });
    if (!accessCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          code: accessCheck.code || "DEVICE_REVOKED",
          error: accessCheck.reason || "Device access denied",
        },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const auth = await resolveAuthorizationContext(context.user as any, companyId);
    const seesCustomers = maySyncRead(auth, "CUSTOMER");
    const seesOrders = maySyncRead(auth, "ORDER");
    // Needed to sign in at a register that is offline
    const runsRegister = hasAnyPermission(auth, ["pos.access", "settings.store", "settings.company"]);

    const page = Math.max(1, Number(body.page || 1));
    const pageSize = Math.max(50, Math.min(500, Number(body.pageSize || 250)));
    const skip = (page - 1) * pageSize;

    const requestedProtocol = Number(body.protocolVersion || 1);
    const retentionDays = Math.max(7, Math.min(365, Number(body.orderRetentionDays || 90)));
    const retentionCutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const [
      company,
      companySettings,
      kraConfig,
      listings,
      totalListings,
      inventoryItems,
      allocations,
      consumers,
      staffPinDigests,
      seqInfo,
      issuedGrant,
      recentOrdersRaw,
    ] = await Promise.all([
      prisma.company.findUnique({
        where: { id: companyId },
        select: APP_COMPANY_SELECT,
      }),
      prisma.companySettings
        .findUnique({ where: { companyId } })
        .catch(() => null),
      prisma.kraConfiguration
        .findUnique({
          where: { companyId },
          select: {
            etimsEnabled: true,
            kraPin: true,
            branchId: true,
            deviceId: true,
            environment: true,
          },
        })
        .catch(() => null),
      prisma.marketplaceListings.findMany({
        where: {
          companyId,
          status: { not: "REJECTED" },
        },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              model: true,
              quantity: true,
              sellingPrice: true,
              costPrice: true,
              discount: true,
              finalPrice: true,
              productCategoryId: true,
              productCategory: {
                select: { id: true, name: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.marketplaceListings.count({
        where: { companyId, status: { not: "REJECTED" } },
      }),
      prisma.inventoryItem.findMany({
        where: { companyId },
        select: {
          id: true,
          productId: true,
          quantity: true,
          reorderThreshold: true,
          product: {
            select: {
              id: true,
              name: true,
              model: true,
              quantity: true,
              sellingPrice: true,
              costPrice: true,
              discount: true,
              finalPrice: true,
              isAvailable: true,
              productCategoryId: true,
              updatedAt: true,
              productCategory: {
                select: { id: true, name: true },
              },
            },
          },
        },
      }),
      prisma.stockAllocation
        .findMany({
          where: {
            companyId,
            deviceId,
            status: "ACTIVE",
          },
        })
        .catch(() => []),
      page === 1 && seesCustomers
        ? prisma.consumer.findMany({
          where: { companyId },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                phone: true,
                email: true,
                address: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 500,
        })
        : Promise.resolve([]),
      page === 1 && runsRegister ? getProvisionedStaffPinDigests(companyId) : Promise.resolve([]),
      getHeadSequence(companyId),
      page === 1
        ? issueDeviceOfflineGrant({
          companyId,
          storeId,
          deviceId,
          platform: body.platform || "POS",
          appVersion: body.appVersion || "2.4.0",
          protocolVersion: requestedProtocol,
          userId: context.user?.id || "",
          role: context.user?.role || "CASHIER",
        }).catch(() => null)
        : Promise.resolve(null),
      page === 1 && seesOrders
        ? prisma.customerOrder
          .findMany({
            where: {
              companyId,
              createdAt: { gte: retentionCutoff },
            },
            orderBy: { createdAt: "desc" },
            take: 500,
            select: {
              id: true,
              trackingNumber: true,
              consumerId: true,
              orderStatus: true,
              paymentStatus: true,
              paymentOption: true,
              totalFinalPrice: true,
              createdAt: true,
              updatedAt: true,
            },
          })
          .catch(() => [])
        : Promise.resolve([]),
    ]);

    const invByProductId = new Map<string, any>();
    for (const inv of inventoryItems) {
      invByProductId.set(inv.productId, inv);
    }

    const allocByListingId = new Map<string, any>();
    for (const alloc of allocations) {
      allocByListingId.set(alloc.marketplaceListingId, alloc);
    }

    const products = listings.map((item: any) => {
      const inv = item.productId ? invByProductId.get(item.productId) : null;
      const alloc = allocByListingId.get(item.id);
      const authoritativeStock = Number(
        inv?.quantity ?? item.quantity ?? item.product?.quantity ?? 0
      );
      const allocatedOfflineStock = alloc
        ? Math.max(0, Number(alloc.allocatedQty || 0) - Number(alloc.consumedQty || 0))
        : null;

      return {
        id: item.id,
        marketplaceListingId: item.id,
        productId: item.productId || item.product?.id || null,
        companyId,
        storeId: storeId || `store_${companyId}`,
        name: item.name || item.product?.name || "Unnamed Product",
        sku: item.product?.model || item.id.slice(-8).toUpperCase(),
        barcode: item.product?.model || item.id,
        price: Number(item.sellingPrice ?? item.product?.sellingPrice ?? 0),
        finalPrice: Number(
          item.finalPrice || item.sellingPrice || item.product?.sellingPrice || 0
        ),
        discount: Number(item.discount ?? item.product?.discount ?? 0),
        taxRate: 16,
        stock: authoritativeStock,
        cloudAuthoritativeStock: authoritativeStock,
        allocatedOfflineStock,
        reorderThreshold: inv?.reorderThreshold ?? 5,
        category: item.product?.productCategory?.name || "General",
        categoryId: item.product?.productCategoryId || null,
        image: Array.isArray(item.mainImage)
          ? item.mainImage[0]
          : item.mainImage ||
          (Array.isArray(item.images) && item.images.length > 0
            ? typeof item.images[0] === "string"
              ? item.images[0]
              : (item.images[0] as any)?.url || null
            : null),
        options: Array.isArray(item.option) ? item.option : [],
        pricingTiers: Array.isArray(item.pricingTiers) ? item.pricingTiers : [],
        isAvailable: item.isAvailable !== false && authoritativeStock > 0,
        version: 1,
        updatedAt: item.updatedAt ? item.updatedAt.toISOString() : new Date().toISOString(),
      };
    });

    const seenProductIds = new Set<string>(
      listings.map((l: any) => l.productId).filter(Boolean)
    );
    if (page === 1) {
      for (const inv of inventoryItems as any[]) {
        if (!inv.product || seenProductIds.has(inv.productId)) continue;
        seenProductIds.add(inv.productId);
        const authoritativeStock = Number(inv.quantity ?? inv.product.quantity ?? 0);
        products.push({
          id: inv.product.id,
          marketplaceListingId: null,
          productId: inv.product.id,
          companyId,
          storeId: storeId || `store_${companyId}`,
          name: inv.product.name || "Unnamed Product",
          sku: inv.product.model || inv.product.id.slice(-8).toUpperCase(),
          barcode: inv.product.model || inv.product.id,
          price: Number(inv.product.sellingPrice ?? 0),
          finalPrice: Number(inv.product.finalPrice || inv.product.sellingPrice || 0),
          discount: Number(inv.product.discount ?? 0),
          taxRate: 16,
          stock: authoritativeStock,
          cloudAuthoritativeStock: authoritativeStock,
          allocatedOfflineStock: null,
          reorderThreshold: inv.reorderThreshold ?? 5,
          category: inv.product.productCategory?.name || "General",
          categoryId: inv.product.productCategoryId || null,
          image: null,
          options: [],
          pricingTiers: [],
          isAvailable: inv.product.isAvailable !== false && authoritativeStock > 0,
          version: 1,
          updatedAt: inv.product.updatedAt
            ? new Date(inv.product.updatedAt).toISOString()
            : new Date().toISOString(),
        });
      }
    }

    // Paginated direct prisma.product fallback (supports >2,000 non-listed products across pages)
    const [totalDirectProducts, directProducts] = await Promise.all([
      prisma.product.count({ where: { companyId } }).catch(() => 0),
      prisma.product
        .findMany({
          where: { companyId },
          select: {
            id: true,
            name: true,
            model: true,
            quantity: true,
            sellingPrice: true,
            costPrice: true,
            discount: true,
            finalPrice: true,
            isAvailable: true,
            productCategoryId: true,
            updatedAt: true,
            productCategory: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
          skip,
          take: pageSize,
        })
        .catch(() => []),
    ]);

    for (const dp of directProducts as any[]) {
      if (!dp?.id || seenProductIds.has(dp.id)) continue;
      seenProductIds.add(dp.id);
      const authoritativeStock = Number(dp.quantity ?? 0);
      products.push({
        id: dp.id,
        marketplaceListingId: null,
        productId: dp.id,
        companyId,
        storeId: storeId || `store_${companyId}`,
        name: dp.name || "Unnamed Product",
        sku: dp.model || dp.id.slice(-8).toUpperCase(),
        barcode: dp.model || dp.id,
        price: Number(dp.sellingPrice ?? 0),
        finalPrice: Number(dp.finalPrice || dp.sellingPrice || 0),
        discount: Number(dp.discount ?? 0),
        taxRate: 16,
        stock: authoritativeStock,
        cloudAuthoritativeStock: authoritativeStock,
        allocatedOfflineStock: null,
        reorderThreshold: 5,
        category: dp.productCategory?.name || "General",
        categoryId: dp.productCategoryId || null,
        image: null,
        options: [],
        pricingTiers: [],
        isAvailable: dp.isAvailable !== false && authoritativeStock > 0,
        version: 1,
        updatedAt: dp.updatedAt
          ? new Date(dp.updatedAt).toISOString()
          : new Date().toISOString(),
      });
    }

    const customers = consumers.map((c: any) => ({
      localCustomerId: c.id,
      serverId: c.id,
      userId: c.userId,
      companyId,
      name: c.user?.name || "Customer",
      phone: c.user?.phone || "",
      email: c.user?.email || "",
      address: c.user?.address || "",
      customerNumber: c.loginCode,
      loyaltyPoints: c.loyaltyPoints || 0,
      loyaltyTier: c.loyaltyTier || "BRONZE",
      syncStatus: "SYNCED",
      updatedAt: c.updatedAt ? c.updatedAt.toISOString() : new Date().toISOString(),
    }));

    const recentOrders = (recentOrdersRaw || []).map((o: any) => ({
      id: o.id,
      serverId: o.id,
      companyId,
      receiptNumber: o.trackingNumber || o.id.slice(-8).toUpperCase(),
      customerId: o.consumerId || null,
      orderStatus: o.orderStatus || "COMPLETED",
      paymentStatus: o.paymentStatus || "PAID",
      paymentMethod: o.paymentOption || "cash",
      totalAmount: Number(o.totalFinalPrice || 0),
      syncStatus: "SYNCED",
      createdAt: o.createdAt ? o.createdAt.toISOString() : new Date().toISOString(),
      updatedAt: o.updatedAt ? o.updatedAt.toISOString() : new Date().toISOString(),
    }));

    const normalizedCompany = serializeAppCompany(company);

    return NextResponse.json(
      {
        success: true,
        protocolVersion: requestedProtocol >= 2 ? 2 : 1,
        publicKeyInfo: requestedProtocol >= 2 ? getOfflineGrantPublicKeyInfo() : undefined,
        company: normalizedCompany,
        settings: {
          currency: company?.currency || companySettings?.currency || "KES",
          offlineInventoryPolicy:
            (companySettings as any)?.offlineInventoryPolicy || "CONTROLLED",
          offlineGrantTtlHours:
            (companySettings as any)?.offlineGrantTtlHours || 168,
          offlineAllowanceBuffer:
            (companySettings as any)?.offlineAllowanceBuffer ?? 5,
          offlineOrderRetentionDays: retentionDays,
          etimsEnabled: Boolean(kraConfig?.etimsEnabled),
          kraPin: kraConfig?.kraPin || null,
          branchId: kraConfig?.branchId || "00",
        },
        offlineGrant: issuedGrant?.grant || null,
        staffPinDigests,
        products,
        customers,
        recentOrders,
        pagination: {
          page,
          pageSize,
          totalListings,
          totalDirectProducts,
          totalProducts: Math.max(totalListings, totalDirectProducts, products.length),
          hasMore:
            skip + listings.length < totalListings ||
            skip + directProducts.length < totalDirectProducts,
        },
        headSequence: seqInfo.headSequence,
        minRetainedSequence: seqInfo.minRetainedSequence,
        serverTime: new Date().toISOString(),
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err: any) {
    console.error("[SYNC_BOOTSTRAP_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Bootstrap provisioning failed" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}, { timeoutMs: 60000 });

