/**
 * lib/digital-products/offers-service.ts
 *
 * Server-side Promotion & Offer Validation Engine.
 * Supports:
 *   - Percentage & fixed-amount discounts (PromotionDiscount)
 *   - 100%-off / free-access promo codes (skips payment gateway while preserving audit trail)
 *   - Business rules: tenant scoping, active date window, global maxRedemptions,
 *     per-user redemption limit (default 1), and optional target scoping (DIGITAL/COURSE/FITNESS/PRODUCT).
 */

import prisma from "@/server/db/prismadb";
import type { Prisma } from "@prisma/client";

export type OfferTargetType = "ALL" | "DIGITAL" | "COURSE" | "FITNESS" | "PRODUCT" | "EVENT" | "TRAVEL";

export interface PromoRecordLike {
  id: string;
  companyId: string;
  name: string;
  code: string;
  discountValue: number;
  discountType: "PERCENTAGE" | "FIXED_AMOUNT" | string;
  startDate: Date | string;
  endDate: Date | string;
  status: string;
  maxRedemptions?: number | null;
  redemptionCount?: number | null;
  perUserLimit?: number | null;
  applicableTargetType?: string | null;
  applicableTargetIds?: string[] | null;
  redemptions?: any[] | null;
}

export interface EvaluatePromoInput {
  promo: PromoRecordLike;
  companyId: string;
  subtotal: number;
  customerEmail?: string | null;
  customerUserId?: string | null;
  targetType?: OfferTargetType;
  targetId?: string | null;
  now?: Date;
}

export type EvaluatePromoResult =
  | {
      valid: true;
      promoId: string;
      code: string;
      name: string;
      discountType: string;
      discountValue: number;
      subtotal: number;
      discountAmount: number;
      finalAmount: number;
      isFreeOrder: boolean;
    }
  | {
      valid: false;
      code:
        | "TENANT_MISMATCH"
        | "INACTIVE"
        | "NOT_STARTED"
        | "EXPIRED"
        | "GLOBAL_LIMIT_REACHED"
        | "PER_USER_LIMIT_REACHED"
        | "TARGET_NOT_ELIGIBLE";
      message: string;
    };

function normalizeEmail(email?: string | null): string {
  return String(email || "").trim().toLowerCase();
}

function roundMoney(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Pure, deterministic promo business-rule evaluator (unit-testable without DB).
 */
export function evaluatePromoDiscount(input: EvaluatePromoInput): EvaluatePromoResult {
  const { promo, companyId, subtotal, targetType, targetId } = input;
  const now = input.now || new Date();

  if (promo.companyId !== companyId) {
    return {
      valid: false,
      code: "TENANT_MISMATCH",
      message: "This promo code is not valid for this store.",
    };
  }

  if (String(promo.status || "").toUpperCase() !== "ACTIVE") {
    return {
      valid: false,
      code: "INACTIVE",
      message: "This promo code is not currently active.",
    };
  }

  const start = new Date(promo.startDate);
  const end = new Date(promo.endDate);
  if (!Number.isNaN(start.getTime()) && now < start) {
    return {
      valid: false,
      code: "NOT_STARTED",
      message: "This promo code is not active yet.",
    };
  }
  if (!Number.isNaN(end.getTime()) && now > end) {
    return {
      valid: false,
      code: "EXPIRED",
      message: "This promo code has expired.",
    };
  }

  // Global redemption cap
  const maxRedemptions = promo.maxRedemptions;
  const redemptionCount = Number(promo.redemptionCount || 0);
  if (typeof maxRedemptions === "number" && maxRedemptions > 0 && redemptionCount >= maxRedemptions) {
    return {
      valid: false,
      code: "GLOBAL_LIMIT_REACHED",
      message: "This offer has reached its maximum number of redemptions.",
    };
  }

  // Per-user redemption cap (default 1; 0 = unlimited)
  const perUserLimit = typeof promo.perUserLimit === "number" ? promo.perUserLimit : 1;
  const normEmail = normalizeEmail(input.customerEmail);
  const normUserId = input.customerUserId ? String(input.customerUserId) : "";
  if (perUserLimit > 0 && (normEmail || normUserId)) {
    const history = Array.isArray(promo.redemptions) ? promo.redemptions : [];
    const userUses = history.filter((entry: any) => {
      const eEmail = normalizeEmail(entry?.email);
      const eUser = entry?.userId ? String(entry.userId) : "";
      return (normEmail && eEmail === normEmail) || (normUserId && eUser === normUserId);
    }).length;
    if (userUses >= perUserLimit) {
      return {
        valid: false,
        code: "PER_USER_LIMIT_REACHED",
        message: "You have already used this promo code the maximum allowed times.",
      };
    }
  }

  // Optional target type & specific target ID scoping
  const promoTargetType = String(promo.applicableTargetType || "ALL").toUpperCase();
  if (promoTargetType !== "ALL" && targetType && targetType !== "ALL" && promoTargetType !== targetType) {
    return {
      valid: false,
      code: "TARGET_NOT_ELIGIBLE",
      message: `This promo code only applies to ${promoTargetType.toLowerCase()} items.`,
    };
  }

  const allowedIds = Array.isArray(promo.applicableTargetIds)
    ? promo.applicableTargetIds.filter(Boolean)
    : [];
  if (allowedIds.length > 0 && targetId && !allowedIds.includes(targetId)) {
    return {
      valid: false,
      code: "TARGET_NOT_ELIGIBLE",
      message: "This promo code does not apply to the selected item.",
    };
  }

  const safeSubtotal = Math.max(0, roundMoney(subtotal));
  const dType = String(promo.discountType || "").toUpperCase();
  const dVal = Math.max(0, Number(promo.discountValue || 0));

  let discountAmount = 0;
  if (dType === "PERCENTAGE") {
    const pct = Math.min(100, dVal);
    discountAmount = roundMoney((safeSubtotal * pct) / 100);
  } else {
    discountAmount = roundMoney(Math.min(safeSubtotal, dVal));
  }

  const finalAmount = Math.max(0, roundMoney(safeSubtotal - discountAmount));

  return {
    valid: true,
    promoId: promo.id,
    code: promo.code,
    name: promo.name,
    discountType: dType,
    discountValue: dVal,
    subtotal: safeSubtotal,
    discountAmount,
    finalAmount,
    isFreeOrder: finalAmount <= 0,
  };
}

/**
 * Looks up a PromotionDiscount by code (case-insensitive trimmed) and evaluates all business rules.
 */
export async function validateAndPricePromoCode(params: {
  companyId: string;
  code: string;
  subtotal: number;
  customerEmail?: string | null;
  customerUserId?: string | null;
  targetType?: OfferTargetType;
  targetId?: string | null;
}): Promise<EvaluatePromoResult | { valid: false; code: "NOT_FOUND"; message: string }> {
  const cleanCode = String(params.code || "").trim();
  if (!cleanCode) {
    return { valid: false, code: "NOT_FOUND", message: "Promo code is required." };
  }

  const promo = await prisma.promotionDiscount.findFirst({
    where: {
      companyId: params.companyId,
      code: { equals: cleanCode, mode: "insensitive" },
    },
  });

  if (!promo) {
    return { valid: false, code: "NOT_FOUND", message: "Invalid promo code." };
  }

  return evaluatePromoDiscount({
    promo: promo as any,
    companyId: params.companyId,
    subtotal: params.subtotal,
    customerEmail: params.customerEmail,
    customerUserId: params.customerUserId,
    targetType: params.targetType,
    targetId: params.targetId,
  });
}

/**
 * Records a promo code redemption atomically for global and per-user enforcement.
 */
export async function recordPromoCodeRedemption(params: {
  promoId: string;
  customerEmail?: string | null;
  customerUserId?: string | null;
  orderId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
}, db: Prisma.TransactionClient | typeof prisma = prisma) {
  const entry = {
    email: normalizeEmail(params.customerEmail),
    userId: params.customerUserId || null,
    orderId: params.orderId || null,
    targetType: params.targetType || null,
    targetId: params.targetId || null,
    redeemedAt: new Date().toISOString(),
  };

  await db.promotionDiscount.update({
    where: { id: params.promoId },
    data: {
      redemptionCount: { increment: 1 },
      redemptions: { push: entry },
    },
  });
}
