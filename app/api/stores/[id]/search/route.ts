/**
 * app/api/stores/[id]/search/route.ts
 *
 * Dedicated Tenant-Scoped Search Endpoint.
 * Strictly scopes product search to the specific merchant's company catalog.
 * Accepts either store ID or slug as the route parameter.
 * Guarantees zero cross-tenant data leakage.
 */

import { NextResponse } from "next/server";
import { SearchService } from "@/lib/search/searchService";
import { findCompanyCached } from "@/lib/company-fetcher";
import { ProductSortOption } from "@/lib/search/types";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getCorsHeaders } from "@/lib/cors";

import { clampLimit } from "@/lib/api/pagination";
const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, cache-control",
};

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id?: string }> | { id?: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const resolvedParams = await params;
    const storeIdentifier = resolvedParams?.id;

    if (!storeIdentifier) {
      return NextResponse.json(
        { error: "Store identifier is required" },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const company = await findCompanyCached(storeIdentifier, "lean");
    if (!company) {
      return NextResponse.json(
        { error: "Store not found" },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q") || searchParams.get("search") || "";
    const sort = (searchParams.get("sort") as ProductSortOption) || undefined;
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = clampLimit(searchParams.get("limit"), 24, 100);
    const cursor = searchParams.get("cursor") || undefined;

    const category = searchParams.getAll("category").filter(Boolean);
    const subCategory = searchParams.getAll("subCategory").filter(Boolean);
    const brand = searchParams.getAll("brand").filter(Boolean);
    const condition = searchParams.getAll("condition").filter(Boolean);
    const minPrice = searchParams.get("minPrice") ? parseFloat(searchParams.get("minPrice")!) : undefined;
    const maxPrice = searchParams.get("maxPrice") ? parseFloat(searchParams.get("maxPrice")!) : undefined;
    const isAvailable = searchParams.get("isAvailable") !== "false";

    const result = await SearchService.searchListings({
      q,
      scope: "STORE",
      companyId: company.id,
      storeSlug: company.slug || storeIdentifier,
      sort,
      page,
      limit,
      cursor,
      filters: {
        category: category.length > 0 ? category : undefined,
        subCategory: subCategory.length > 0 ? subCategory : undefined,
        brand: brand.length > 0 ? brand : undefined,
        condition: condition.length > 0 ? condition : undefined,
        minPrice,
        maxPrice,
        isAvailable },
    });

    return NextResponse.json(result, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" },
    });
  } catch (error: any) {
    console.error("[API/stores/[id]/search] Error:", error);
    return NextResponse.json(
      { error: "Store search failed" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
