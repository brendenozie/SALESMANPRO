/**
 * app/api/benefits/evaluate/route.ts
 *
 * Server-authoritative pricing & eligibility evaluation endpoint.
 * Resolves the authoritative base price from DB when resourceId is provided
 * (never trusting client-submitted totals or prices).
 */

import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { evaluateCheckoutBenefits } from "@/lib/benefits/pricingEngine";
import {
  BenefitResourceTypeValue,
  inferListingResourceType,
  isObjectId,
} from "@/lib/benefits/types";

const evaluateSchema = z.object({
  companyId: z.string().optional().nullable(),
  resourceType: z
    .enum([
      "ALL",
      "MARKETPLACE_LISTING",
      "PRODUCT",
      "SERVICE",
      "DIGITAL_PRODUCT",
      "COURSE",
      "CLASS",
      "CATEGORY",
      "COLLECTION",
      "EVENT_TICKET",
      "RENTAL",
      "PROPERTY",
    ])
    .default("MARKETPLACE_LISTING"),
  resourceId: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  quantity: z.number().int().min(1).max(1000).optional().default(1),
  originalPrice: z.number().min(0).optional(),
  taxAmount: z.number().min(0).optional().default(0),
  currency: z.string().optional().default("KES"),
  couponCode: z.string().max(64).optional().nullable(),
  awardId: z.string().optional().nullable(),
  awardCode: z.string().max(64).optional().nullable(),
  programmeId: z.string().optional().nullable(),
  region: z.string().max(100).optional().nullable(),
  beneficiaryEmail: z.string().email().optional().nullable(),
});

export const POST = withApiHandler(
  async (request: Request, context: any) => {
    const parsed = await parseJsonBody(request, evaluateSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    let companyId = data.companyId || context?.companyId || null;
    let resourceType: BenefitResourceTypeValue = data.resourceType;
    let authoritativePrice = data.originalPrice ?? 0;
    let categoryId = data.categoryId || null;

    // Resolve authoritative DB price whenever resourceId is provided
    if (isObjectId(data.resourceId)) {
      if (resourceType === "COURSE" || resourceType === "CLASS") {
        const course = await prisma.course.findUnique({
          where: { id: data.resourceId },
          select: { id: true, companyId: true, price: true },
        });
        if (!course) {
          return formatResponse(false, null, "Course not found", 404);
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
        if (listing) {
          companyId = listing.companyId;
          const unitPrice = Number(listing.finalPrice || listing.sellingPrice || 0);
          authoritativePrice = unitPrice * data.quantity;
          categoryId = listing.productCategoryId || categoryId;
          resourceType = inferListingResourceType({
            itemType: listing.itemType,
            category: listing.category,
            listingTransactionType: listing.listingTransactionType,
          });
        }
      }
    }

    const userId = context?.user?.id || null;
    const beneficiaryEmail = context?.user?.email || data.beneficiaryEmail || null;

    const breakdown = await evaluateCheckoutBenefits({
      companyId,
      resourceType,
      resourceId: data.resourceId || undefined,
      categoryId,
      originalPrice: authoritativePrice,
      taxAmount: data.taxAmount,
      currency: data.currency,
      userId,
      beneficiaryEmail,
      region: data.region,
      couponCode: data.couponCode,
      awardId: data.awardId,
      awardCode: data.awardCode,
      programmeId: data.programmeId,
    });

    return formatResponse(true, { breakdown, resourceType }, "Benefits evaluated", 200);
  },
  { requireAuth: false, requireTenant: false }
);
