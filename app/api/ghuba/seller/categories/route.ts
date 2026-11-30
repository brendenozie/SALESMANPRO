import { NextResponse } from "next/server";
import {
  getUnifiedGhubaCategories,
  type GhubaCategoryDTO,
} from "@/lib/marketplace/ghubaCategoriesService";

export const dynamic = "force-dynamic";
export type { GhubaCategoryDTO };

export async function GET() {
  try {
    const { categories, cached } = await getUnifiedGhubaCategories();
    return NextResponse.json({
      success: true,
      categories,
      count: categories.length,
      ...(cached ? { cached: true } : {}),
    });
  } catch (error: any) {
    console.error("[Ghuba Categories API Error]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to load store categories",
        categories: [],
      },
      { status: 500 }
    );
  }
}
