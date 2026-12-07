/**
 * app/api/site/[slug]/offers/validate/route.ts
 *
 * Storefront promo code validation & pricing preview endpoint.
 * Enforces tenant isolation, date window, global maxRedemptions,
 * per-user limits, and optional target scoping (DIGITAL / COURSE / FITNESS / PRODUCT).
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import {
  validateAndPricePromoCode,
  OfferTargetType,
} from "@/lib/digital-products/offers-service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    let company = await findCompanyCached(slug, "api");
    if (!company && /^[0-9a-fA-F]{24}$/.test(slug)) {
      company = await prisma.company.findUnique({ where: { id: slug } }) as any;
    }
    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found." }, { status: 404 });
    }

    const session = await getServerSession(authOptions);
    const body = await req.json().catch(() => ({}));
    const code = String(body.code || "").trim();
    const subtotal = Number(body.subtotal ?? 0);
    const targetType = (body.targetType || "ALL") as OfferTargetType;
    const targetId = body.targetId ? String(body.targetId) : null;
    const customerEmail = body.customerEmail || (session?.user as any)?.email || null;
    const customerUserId = (session?.user as any)?.id || null;

    if (!code) {
      return NextResponse.json({ success: false, message: "Promo code is required." }, { status: 400 });
    }

    const result = await validateAndPricePromoCode({
      companyId: company.id,
      code,
      subtotal,
      customerEmail,
      customerUserId,
      targetType,
      targetId,
    });

    if (!result.valid) {
      return NextResponse.json(
        { success: false, code: result.code, message: result.message },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, data: result });
  } catch (err: any) {
    console.error("[site/offers/validate] Error:", err);
    return NextResponse.json(
      { success: false, message: "Failed to validate promo code." },
      { status: 500 }
    );
  }
}
