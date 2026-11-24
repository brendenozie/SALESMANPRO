/**
 * app/api/benefits/redeem/route.ts
 *
 * Verified benefit redemption endpoint.
 * - Re-evaluates server-side authoritative price from DB (never trusts client price).
 * - Atomically reserves coupon/award/programme funding via reserveCheckoutBenefits.
 * - If finalPayableAmount === 0 (100% funded / free access / 100% coupon):
 *     completes zero-payment checkout and activates BenefitEntitlement immediately.
 * - If finalPayableAmount > 0 (co-payment required):
 *     returns the active BenefitReservation ID + pricing breakdown so checkout can
 *     collect only the remaining co-payment and commit on payment verification.
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { reserveCheckoutBenefits } from "@/lib/benefits/reservationService";
import { activateBenefitEntitlement } from "@/lib/benefits/entitlementService";
import {
  BenefitResourceTypeValue,
  inferListingResourceType,
  isObjectId,
} from "@/lib/benefits/types";

const redeemSchema = z.object({
  resourceType: z.enum([
    "MARKETPLACE_LISTING",
    "PRODUCT",
    "SERVICE",
    "DIGITAL_PRODUCT",
    "COURSE",
    "CLASS",
    "EVENT_TICKET",
    "RENTAL",
  ]),
  resourceId: z.string().min(1),
  quantity: z.number().int().min(1).max(100).optional().default(1),
  couponCode: z.string().max(64).optional().nullable(),
  awardId: z.string().optional().nullable(),
  awardCode: z.string().max(64).optional().nullable(),
  programmeId: z.string().optional().nullable(),
  region: z.string().max(100).optional().nullable(),
  orderId: z.string().optional().nullable(),
});

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const user = context.user;
    const parsed = await parseJsonBody(request, redeemSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    if (!isObjectId(data.resourceId)) {
      return formatResponse(false, null, "Valid resourceId is required", 400);
    }

    let companyId: string | null = null;
    let authoritativePrice = 0;
    let resourceType: BenefitResourceTypeValue = data.resourceType;
    let categoryId: string | null = null;

    if (resourceType === "COURSE" || resourceType === "CLASS") {
      const course = await prisma.course.findUnique({
        where: { id: data.resourceId },
        select: { id: true, companyId: true, price: true, status: true },
      });
      if (!course) return formatResponse(false, null, "Course not found", 404);
      if (course.status !== "PUBLISHED") {
        return formatResponse(false, null, "Course is not currently published", 403);
      }
      companyId = course.companyId;
      authoritativePrice = Number(course.price ?? 0) * data.quantity;
    } else {
      const listing = await prisma.marketplaceListings.findUnique({
        where: { id: data.resourceId },
        select: {
          id: true,
          companyId: true,
          sellingPrice: true,
          finalPrice: true,
          itemType: true,
          category: true,
          listingTransactionType: true,
          productCategoryId: true,
        },
      });
      if (!listing) return formatResponse(false, null, "Listing not found", 404);
      companyId = listing.companyId;
      authoritativePrice = Number(listing.finalPrice || listing.sellingPrice || 0) * data.quantity;
      categoryId = listing.productCategoryId || null;
      resourceType = inferListingResourceType({
        itemType: listing.itemType,
        category: listing.category,
        listingTransactionType: listing.listingTransactionType,
      });
    }

    const idempotencyKey =
      request.headers.get("idempotency-key") ||
      `redeem:${user.id}:${resourceType}:${data.resourceId}:${data.couponCode || data.awardId || data.awardCode || data.programmeId || "auto"}`;

    try {
      const reserved = await reserveCheckoutBenefits({
        idempotencyKey,
        companyId,
        resourceType,
        resourceId: data.resourceId,
        categoryId,
        originalPrice: authoritativePrice,
        userId: user.id,
        beneficiaryEmail: user.email,
        couponCode: data.couponCode,
        awardId: data.awardId,
        awardCode: data.awardCode,
        programmeId: data.programmeId,
        region: data.region,
        orderId: data.orderId,
      });

      const { breakdown, reservation } = reserved;

      if (breakdown.appliedBenefits.length === 0 && authoritativePrice > 0) {
        const msg = breakdown.rejectedBenefits[0]?.message || "No eligible benefits apply to this item.";
        return formatResponse(false, { breakdown }, msg, 400);
      }

      // Verified Zero-Payment Completion (100% funded / free access / 100% coupon)
      if (breakdown.isZeroPayment) {
        const primary = breakdown.appliedBenefits[0];
        const grantSource =
          primary?.benefitType === "SCHOLARSHIP"
            ? "SCHOLARSHIP"
            : primary?.benefitType === "GRANT"
              ? "GRANT"
              : primary?.source === "COUPON" || primary?.source === "LEGACY_PROMO"
                ? "COUPON"
                : authoritativePrice <= 0
                  ? "FREE_ACCESS"
                  : "PROMOTION";

        const { entitlement } = await activateBenefitEntitlement({
          idempotencyKey: `ent:${idempotencyKey}`,
          companyId,
          userId: user.id,
          beneficiaryEmail: user.email || "user@ghuba.local",
          resourceType,
          resourceId: data.resourceId,
          orderId: data.orderId || undefined,
          reservationId: reservation?.id || undefined,
          programmeId: primary?.programmeId || undefined,
          couponId: primary?.source === "COUPON" ? primary.id : undefined,
          awardId: primary?.source === "AWARD" ? primary.id : undefined,
          grantSource,
          originalPrice: breakdown.originalPrice,
          discountAmount: breakdown.promotionalDiscount + breakdown.couponDiscount,
          sponsoredAmount: breakdown.grantContribution,
          paidAmount: 0,
          currency: breakdown.currency,
          actorUserId: user.id,
        });

        return formatResponse(
          true,
          { completed: true, requiresPayment: false, breakdown, reservation, entitlement },
          "Zero-payment benefit redeemed and entitlement activated",
          201
        );
      }

      // Co-payment required: return active reservation for checkout payment completion
      return formatResponse(
        true,
        { completed: false, requiresPayment: true, breakdown, reservation },
        "Benefit reserved — complete checkout for the remaining balance",
        200
      );
    } catch (err: any) {
      return formatResponse(false, null, err?.message || "Failed to redeem benefit", 400);
    }
  },
  { requireAuth: true, requireTenant: false }
);
