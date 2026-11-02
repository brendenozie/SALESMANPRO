/**
 * lib/marketplace/listingCapacityService.ts
 *
 * Authoritative Domain Service for Ghuba Marketplace Listing Entitlements,
 * Modular Capacity Upgrades, and Audit Tracking.
 */

import prisma from "@/server/db/prismadb";
import { resolveCompanySubscription } from "@/lib/subscriptions/enforce-limits";
import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";

export interface ListingEntitlementSummary {
  companyId: string;
  isGhubaEligible: boolean;
  baseSlots: number;
  subscriptionSlots: number;
  purchasedSlots: number;
  totalCapacity: number; // -1 = Unlimited
  activeListings: number;
  remainingSlots: number;
  usagePercent: number;
  thresholdState: "normal" | "warning_80" | "limit_reached";
  canPublish: boolean;
  isGrandfathered: boolean;
  isUnlimited: boolean;
  planName: string;
  purchases: Array<{
    id: string;
    packageName?: string;
    slotsGranted: number;
    amountPaid: number;
    currency: string;
    reference: string;
    createdAt: Date;
    receiptNumber?: string | null;
  }>;
}

const DEFAULT_PACKAGES = [
  {
    name: "Growth 50",
    slug: "growth-50",
    listingSlots: 50,
    price: 1500,
    currency: "KES",
    description: "Expand your shop with 50 permanent marketplace listing slots.",
    features: [
      "50 Permanent Listing Slots",
      "No recurring monthly fee",
      "Full Ghuba search & recommendation discovery",
      "Instant activation upon payment",
    ],
    sortOrder: 1,
    isActive: true,
  },
  {
    name: "Growth 100",
    slug: "growth-100",
    listingSlots: 100,
    price: 2500,
    currency: "KES",
    description: "Best value for scaling merchants: 100 permanent listing slots.",
    features: [
      "100 Permanent Listing Slots",
      "No recurring monthly fee",
      "Prioritized feed distribution",
      "Dedicated WhatsApp seller alerts",
      "Instant activation upon payment",
    ],
    sortOrder: 2,
    isActive: true,
    isPromotional: true,
    promoPrice: 2200,
  },
  {
    name: "Growth 250",
    slug: "growth-250",
    listingSlots: 250,
    price: 5000,
    currency: "KES",
    description: "High-volume catalog package for serious retail operations.",
    features: [
      "250 Permanent Listing Slots",
      "Lowest cost per listing slot",
      "Full catalog synchronization",
      "Priority customer order routing",
    ],
    sortOrder: 3,
    isActive: true,
  },
];

/**
 * Ensures default configurable capacity packages exist in the database.
 */
export async function ensureDefaultCapacityPackages() {
  try {
    for (const pkg of DEFAULT_PACKAGES) {
      await (prisma as any).listingCapacityPackage.upsert({
        where: { slug: pkg.slug },
        update: {},
        create: pkg,
      });
    }
  } catch (err) {
    console.error("[listingCapacityService] ensureDefaultCapacityPackages error:", err);
  }
}

/**
 * Canonical query for counting active, live marketplace listings.
 * Enforces unified criteria across all routes and services.
 */
export async function getActiveMarketplaceListingCount(companyId: string): Promise<number> {
  return prisma.marketplaceListings.count({
    where: {
      companyId,
      status: "ACTIVE",
      showOnGhuba: true,
      ghubaStatus: { not: "REJECTED" },
      isAvailable: true,
    },
  });
}

/**
 * Resolves the complete authoritative listing capacity and entitlement summary for a company.
 * Formula:
 * - If subscribed to an unlimited plan (marketplaceListings == -1) => Unlimited (-1)
 * - Else => Math.max(baseSlots, subscriptionSlots) + purchasedSlots
 */
export async function resolveListingEntitlements(
  companyId: string,
  batchSize: number = 0
): Promise<ListingEntitlementSummary> {
  const cacheKey = `entitlements:capacity:${companyId}`;
  
  // Fetch company metadata
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, storeOrigin: true, showOnGhuba: true },
  });

  const isGhubaEligible =
    (company as any)?.storeOrigin === "GHUBA" || company?.showOnGhuba === true;

  // Base free slots: 10 for Ghuba-eligible stores, 0 otherwise
  const baseSlots = isGhubaEligible ? 10 : 0;

  // Resolve active subscription limits
  const sub = await resolveCompanySubscription(companyId);
  const subscriptionSlots =
    sub.isActive && sub.limits.marketplaceListings !== undefined
      ? sub.limits.marketplaceListings
      : 0;

  // Sum all verified/completed capacity purchases
  const completedPurchases = await (prisma as any).listingCapacityPurchase.findMany({
    where: {
      companyId,
      status: "COMPLETED",
    },
    include: {
      package: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const purchasedSlots = completedPurchases.reduce(
    (sum: number, p: any) => sum + (p.slotsGranted || 0),
    0
  );

  const isUnlimited = subscriptionSlots === -1;

  let totalCapacity = 0;
  if (isUnlimited) {
    totalCapacity = -1;
  } else {
    // Avoid double counting: take max of base or subscription plan allowance, then add permanent purchased slots
    totalCapacity = Math.max(baseSlots, subscriptionSlots) + purchasedSlots;
  }

  // Active listings count using canonical filter
  const activeListings = await getActiveMarketplaceListingCount(companyId);

  const remainingSlots = isUnlimited
    ? 999999
    : Math.max(0, totalCapacity - activeListings);

  const usagePercent = isUnlimited
    ? 0
    : totalCapacity <= 0
    ? 100
    : Math.min(100, Math.round((activeListings / totalCapacity) * 100));

  let thresholdState: "normal" | "warning_80" | "limit_reached" = "normal";
  if (!isUnlimited) {
    if (activeListings >= totalCapacity) {
      thresholdState = "limit_reached";
    } else if (usagePercent >= 80) {
      thresholdState = "warning_80";
    }
  }

  const canPublish = isUnlimited || activeListings + batchSize <= totalCapacity;
  const isGrandfathered = !isUnlimited && activeListings > totalCapacity;

  return {
    companyId,
    isGhubaEligible,
    baseSlots,
    subscriptionSlots,
    purchasedSlots,
    totalCapacity,
    activeListings,
    remainingSlots,
    usagePercent,
    thresholdState,
    canPublish,
    isGrandfathered,
    isUnlimited,
    planName: sub.planName || (isGhubaEligible ? "Ghuba Marketplace Free Tier" : "Unsubscribed"),
    purchases: completedPurchases.map((p: any) => ({
      id: p.id,
      packageName: p.package?.name || "Listing Capacity",
      slotsGranted: p.slotsGranted,
      amountPaid: p.amountPaid,
      currency: p.currency,
      reference: p.reference,
      createdAt: p.createdAt,
      receiptNumber: p.receiptNumber,
    })),
  };
}

/**
 * Authoritative record of a successful capacity purchase with idempotent crediting and audit logging.
 */
export async function completeCapacityPurchase(params: {
  companyId: string;
  reference: string;
  amountPaid: number;
  currency?: string;
  packageId?: string;
  slotsGranted: number;
  gateway?: string;
  userId?: string;
  receiptNumber?: string;
  metadata?: any;
}) {
  const {
    companyId,
    reference,
    amountPaid,
    currency = "KES",
    packageId,
    slotsGranted,
    gateway = "PAYSTACK",
    userId,
    receiptNumber,
    metadata,
  } = params;

  return prisma.$transaction(async (tx) => {
    // 1. Check if purchase already exists and completed (Idempotency)
    const existing = await (tx as any).listingCapacityPurchase.findUnique({
      where: { reference },
    });

    if (existing && existing.status === "COMPLETED") {
      return { success: true, purchase: existing, alreadyCompleted: true };
    }

    // 2. Fetch current balance before purchase
    const currentSummary = await resolveListingEntitlements(companyId);
    const balanceBefore = currentSummary.totalCapacity;

    // 3. Upsert purchase record
    const purchase = await (tx as any).listingCapacityPurchase.upsert({
      where: { reference },
      update: {
        status: "COMPLETED",
        verifiedAt: new Date(),
        amountPaid,
        slotsGranted,
        receiptNumber: receiptNumber || `RCPT-${Date.now().toString(36).toUpperCase()}`,
        metadata: metadata || undefined,
      },
      create: {
        companyId,
        userId: userId || undefined,
        packageId: packageId || undefined,
        slotsGranted,
        amountPaid,
        currency,
        gateway,
        reference,
        status: "COMPLETED",
        receiptNumber: receiptNumber || `RCPT-${Date.now().toString(36).toUpperCase()}`,
        metadata: metadata || undefined,
        verifiedAt: new Date(),
      },
    });

    const balanceAfter =
      balanceBefore === -1 ? -1 : balanceBefore + slotsGranted;

    // 4. Create immutable audit log entry
    await (tx as any).listingEntitlementAudit.create({
      data: {
        companyId,
        actorId: userId || undefined,
        action: "PURCHASE",
        slotsDelta: slotsGranted,
        balanceBefore: balanceBefore === -1 ? 999999 : balanceBefore,
        balanceAfter: balanceAfter === -1 ? 999999 : balanceAfter,
        reason: `Purchased listing capacity package (+${slotsGranted} slots)`,
        referenceId: reference,
        metadata: {
          gateway,
          amountPaid,
          currency,
          receiptNumber: purchase.receiptNumber,
        },
      },
    });

    // Invalidate caches
    await cacheDel(`entitlements:capacity:${companyId}`);
    await cacheDel(`tenant:${companyId}:*`);

    return { success: true, purchase, alreadyCompleted: false };
  });
}

/**
 * Superadmin manual capacity adjustment with mandatory auditable reasoning.
 */
export async function adjustCapacityManually(params: {
  companyId: string;
  adminUserId: string;
  slotsDelta: number;
  reason: string;
  notes?: string;
}) {
  const { companyId, adminUserId, slotsDelta, reason, notes } = params;

  if (slotsDelta === 0) {
    throw new Error("slotsDelta must be non-zero");
  }
  if (!reason || reason.trim().length < 5) {
    throw new Error("A clear audit reason (minimum 5 characters) is required.");
  }

  return prisma.$transaction(async (tx) => {
    const currentSummary = await resolveListingEntitlements(companyId);
    const balanceBefore = currentSummary.totalCapacity;
    const balanceAfter =
      balanceBefore === -1 ? -1 : Math.max(0, balanceBefore + slotsDelta);

    const ref = `ADMIN-ADJ-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    // Create purchase record with MANUAL_ADMIN gateway
    const purchase = await (tx as any).listingCapacityPurchase.create({
      data: {
        companyId,
        userId: adminUserId,
        slotsGranted: slotsDelta,
        amountPaid: 0,
        currency: "KES",
        gateway: "MANUAL_ADMIN",
        reference: ref,
        status: "COMPLETED",
        receiptNumber: `ADMIN-${Date.now()}`,
        metadata: { reason, notes, adminUserId },
        verifiedAt: new Date(),
      },
    });

    // Record audit
    await (tx as any).listingEntitlementAudit.create({
      data: {
        companyId,
        actorId: adminUserId,
        action: slotsDelta > 0 ? "ADMIN_GRANT" : "ADMIN_REVOKE",
        slotsDelta,
        balanceBefore: balanceBefore === -1 ? 999999 : balanceBefore,
        balanceAfter: balanceAfter === -1 ? 999999 : balanceAfter,
        reason,
        referenceId: ref,
        metadata: { notes, adminUserId },
      },
    });

    await cacheDel(`entitlements:capacity:${companyId}`);
    await cacheDel(`tenant:${companyId}:*`);

    return { success: true, purchase, balanceBefore, balanceAfter };
  });
}

