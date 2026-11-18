import { NextRequest, NextResponse } from "next/server";
import { getCategoriesWithCounts } from "@/lib/support/supportService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const storeId = req.nextUrl.searchParams.get("storeId") || undefined;
    const categories = await getCategoriesWithCounts(storeId);
    return NextResponse.json({ success: true, categories });
  } catch (err: any) {
    console.error("GET /api/support/categories error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to fetch categories" },
      { status: 500 }
    );
  }
}

