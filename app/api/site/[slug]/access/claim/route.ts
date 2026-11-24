/**
 * app/api/site/[slug]/access/claim/route.ts
 *
 * Storefront Free Claim (price === 0) & 100%-Off Promo Code checkout bypass.
 * Supports:
 *   - DIGITAL (MarketplaceListings or Product with DigitalProductAsset)
 *   - COURSE (Course -> CourseEnrollment)
 *   - FITNESS_MEMBERSHIP (MembershipPlan -> FitnessMembership)
 *   - FITNESS_PROGRAM (Fitness program/class -> FitnessEntitlement)
 *
 * Server-side price & promo verification ensures paid items can NEVER be claimed
 * for free without a valid 100%-off PromotionDiscount belonging to this tenant.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import {
  validateAndPricePromoCode,
  recordPromoCodeRedemption,
  OfferTargetType,
} from "@/lib/digital-products/offers-service";
import {
  grantComplimentaryAccess,
  UnifiedGrantTargetType,
} from "@/lib/digital-products/unified-access-service";

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const company = await findCompanyCached(slug, "api");
    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found." }, { status: 404 });
    }

    const session = await getServerSession(authOptions);
    const body = await req.json().catch(() => ({}));

    const targetType = String(body.targetType || "").toUpperCase() as UnifiedGrantTargetType;
    const targetId = String(body.targetId || "").trim();
    const promoCode = body.promoCode ? String(body.promoCode).trim() : "";
    const customerEmail = String(
      (session?.user as any)?.email || body.customerEmail || ""
    )
      .trim()
      .toLowerCase();
    const customerUserId = (session?.user as any)?.id || null;
    const customerName = (session?.user as any)?.name || body.customerName || null;

    if (!["DIGITAL", "COURSE", "FITNESS_PROGRAM", "FITNESS_MEMBERSHIP"].includes(targetType)) {
      return NextResponse.json(
        { success: false, message: "Invalid targetType." },
        { status: 400 }
      );
    }
    if (!OBJECT_ID_RE.test(targetId)) {
      return NextResponse.json(
        { success: false, message: "Invalid targetId." },
        { status: 400 }
      );
    }
    if (!customerEmail) {
      return NextResponse.json(
        { success: false, message: "Please sign in or provide your email address to claim access." },
        { status: 401 }
      );
    }

    // 1. Authoritatively resolve item price on the server (never trust client price)
    let itemPrice = 0;
    let offerScope: OfferTargetType = "ALL";

    if (targetType === "DIGITAL") {
      offerScope = "DIGITAL";
      const [listing, product] = await Promise.all([
        prisma.marketplaceListings.findFirst({
          where: { id: targetId, companyId: company.id },
          select: { id: true, price: true, finalPrice: true },
        }),
        prisma.product.findFirst({
          where: { id: targetId, companyId: company.id },
          select: { id: true, sellingPrice: true },
        }),
      ]);
      if (!listing && !product) {
        return NextResponse.json({ success: false, message: "Digital product not found." }, { status: 404 });
      }
      itemPrice = listing
        ? Number(listing.finalPrice ?? listing.price ?? 0)
        : Number(product?.sellingPrice ?? 0);
    } else if (targetType === "COURSE") {
      offerScope = "COURSE";
      const course = await prisma.course.findFirst({
        where: { id: targetId, companyId: company.id },
        select: { id: true, price: true, status: true },
      });
      if (!course) {
        return NextResponse.json({ success: false, message: "Course not found." }, { status: 404 });
      }
      itemPrice = Number(course.price ?? 0);
    } else if (targetType === "FITNESS_MEMBERSHIP") {
      offerScope = "FITNESS";
      const plan = await prisma.membershipPlan.findFirst({
        where: { id: targetId, companyId: company.id },
        select: { id: true, price: true },
      });
      if (!plan) {
        return NextResponse.json({ success: false, message: "Membership plan not found." }, { status: 404 });
      }
      itemPrice = Number(plan.price ?? 0);
    } else {
      offerScope = "FITNESS";
      const listing = await prisma.marketplaceListings.findFirst({
        where: { id: targetId, companyId: company.id },
        select: { id: true, price: true, finalPrice: true },
      });
      if (listing) {
        itemPrice = Number(listing.finalPrice ?? listing.price ?? 0);
      } else {
        const course = await prisma.course.findFirst({
          where: { id: targetId, companyId: company.id },
          select: { id: true, price: true },
        });
        if (!course) {
          return NextResponse.json({ success: false, message: "Fitness program not found." }, { status: 404 });
        }
        itemPrice = Number(course.price ?? 0);
      }
    }

    // 2. Enforce price === 0 OR valid 100%-off PromotionDiscount
    let grantSource: "FREE_CLAIM" | "PROMO_100" = "FREE_CLAIM";
    let redeemedPromoId: string | null = null;

    if (itemPrice > 0) {
      if (!promoCode) {
        return NextResponse.json(
          {
            success: false,
            requiresPayment: true,
            price: itemPrice,
            message: "This item requires payment or a 100%-off promo code.",
          },
          { status: 402 }
        );
      }

      const promoEval = await validateAndPricePromoCode({
        companyId: company.id,
        code: promoCode,
        subtotal: itemPrice,
        customerEmail,
        customerUserId,
        targetType: offerScope,
        targetId,
      });

      if (!promoEval.valid) {
        return NextResponse.json(
          { success: false, code: promoEval.code, message: promoEval.message },
          { status: 400 }
        );
      }

      if (!promoEval.isFreeOrder) {
        return NextResponse.json(
          {
            success: false,
            requiresPayment: true,
            originalPrice: itemPrice,
            discountedPrice: promoEval.finalAmount,
            discountAmount: promoEval.discountAmount,
            promoCode: promoEval.code,
            message: "Promo applied — remaining balance must be paid at checkout.",
          },
          { status: 402 }
        );
      }

      grantSource = "PROMO_100";
      redeemedPromoId = promoEval.promoId;
    }

    // 3. Issue entitlement
    const grantResult = await grantComplimentaryAccess({
      companyId: company.id,
      targetType,
      targetId,
      customerEmail,
      customerUserId,
      customerName,
      grantSource,
      note: redeemedPromoId ? `Redeemed promo code ${promoCode}` : "Free storefront claim",
    });

    if (!grantResult.ok) {
      return NextResponse.json(
        { success: false, message: grantResult.message },
        { status: grantResult.status }
      );
    }

    if (redeemedPromoId) {
      await recordPromoCodeRedemption({
        promoId: redeemedPromoId,
        customerEmail,
        customerUserId,
        targetType,
        targetId,
      }).catch(() => {});
    }

    return NextResponse.json(
      {
        success: true,
        grantSource,
        targetType,
        entitlementIds: grantResult.createdIds,
        message: "Access unlocked successfully!",
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("[site/access/claim] Error:", err);
    return NextResponse.json(
      { success: false, message: "Failed to claim access." },
      { status: 500 }
    );
  }
}
