import { NextRequest, NextResponse } from "next/server";
import { getCategoriesWithCounts } from "@/lib/support/supportService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId") || undefined;
    const categories = await getCategoriesWithCounts(storeId);
    return NextResponse.json({ success: true, categories });
  } catch (err: any) {
    console.error("GET /api/support/categories error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch categories" },
      { status: 500 }
    );
  }
}

