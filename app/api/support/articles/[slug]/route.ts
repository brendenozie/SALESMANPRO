import { NextRequest, NextResponse } from "next/server";
import { getArticleBySlug, voteArticle } from "@/lib/support/supportService";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { slug } = params;
    const article = await getArticleBySlug(slug);

    if (!article) {
      return NextResponse.json(
        { success: false, error: "Article not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, article });
  } catch (err: any) {
    console.error(`GET /api/support/articles/${params.slug} error:`, err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch article" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const { slug } = params;
    const body = await req.json();
    const helpful = Boolean(body.helpful);

    const updated = await voteArticle(slug, helpful);
    return NextResponse.json({ success: true, article: updated });
  } catch (err: any) {
    console.error(`POST /api/support/articles/${params.slug} error:`, err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to vote on article" },
      { status: 500 }
    );
  }
}

