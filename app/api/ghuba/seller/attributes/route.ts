import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import {
  resolveCategoryAttributes,
  resolveCanonicalCategoryKey,
  CATEGORY_ATTRIBUTE_REGISTRY,
  getModelsForBrand,
} from "@/lib/marketplace/categoryAttributeRegistry";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * GET /api/ghuba/seller/attributes?category=...&subCategory=...&brand=...
 * Canonical endpoint for Web & Flutter to fetch dynamic category attribute schemas
 * and dependent Brand/Make -> Model options.
 */
export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ghuba-attrs:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category") || "";
    const subCategory = searchParams.get("subCategory") || "";
    const brand = searchParams.get("brand") || "";

    let dbAttributes: unknown = undefined;
    if (category) {
      const catRecord = await prisma.productCategory
        .findFirst({
          where: {
            OR: [
              { name: { equals: category, mode: "insensitive" } },
              { slug: { equals: category, mode: "insensitive" } },
            ],
          },
          select: { attributes: true },
        })
        .catch(() => null);
      dbAttributes = catRecord?.attributes;
    }

    const canonicalKey = resolveCanonicalCategoryKey(category, subCategory);
    const schemaDef = canonicalKey ? CATEGORY_ATTRIBUTE_REGISTRY[canonicalKey] : null;
    const attributes = resolveCategoryAttributes(category, subCategory, dbAttributes);
    const models = brand ? getModelsForBrand(brand, category) : [];

    return NextResponse.json({
      success: true,
      category,
      subCategory: subCategory || null,
      canonicalKey,
      supportsBrand: schemaDef?.supportsBrand ?? true,
      supportsCondition: schemaDef?.supportsCondition ?? true,
      supportsLocation: schemaDef?.supportsLocation ?? false,
      supportsDelivery: schemaDef?.supportsDelivery ?? true,
      attributes,
      models,
    });
  } catch (error: any) {
    console.error("[Ghuba Seller Attributes Error]", error);
    return NextResponse.json(
      { success: false, error: "Failed to load category attributes" },
      { status: 500 }
    );
  }
}
