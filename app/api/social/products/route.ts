/**
 * app/api/social/products/route.ts
 *
 * Fetches available store catalog products for social media marketing,
 * campaign planning, and promotional post generation.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);

    const products = await prisma.product.findMany({
      where: {
        companyId: auth.companyId,
        quantity: { gt: 0 },
      },
      select: {
        id: true,
        name: true,
        description: true,
        sellingPrice: true,
        finalPrice: true,
        quantity: true,
        category: true,
        images: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const formattedProducts = products.map((p) => ({
      ...p,
      price: p.finalPrice && p.finalPrice > 0 ? p.finalPrice : p.sellingPrice,
    }));

    return NextResponse.json({ success: true, products: formattedProducts });
  } catch (error: any) {
    console.error("[GET /api/social/products] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch store products" },
      { status: error.statusCode || 500 }
    );
  }
}
