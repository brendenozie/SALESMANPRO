import { NextRequest, NextResponse } from "next/server";
import { searchArticles } from "@/lib/support/supportService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const query = req.nextUrl.searchParams.get("q") || undefined;
    const categorySlug = req.nextUrl.searchParams.get("category") || undefined;
    const limitParam = req.nextUrl.searchParams.get("limit");
    const limit = limitParam ? parseInt(limitParam, 10) : 20;

    const articles = await searchArticles(query, categorySlug, limit);
    return NextResponse.json({ success: true, articles });
  } catch (err: any) {
    console.error("GET /api/support/articles error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to search articles" },
      { status: 500 }
    );
  }
}

