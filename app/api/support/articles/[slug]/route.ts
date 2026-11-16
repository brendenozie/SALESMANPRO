import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getArticleBySlug, voteArticle } from "@/lib/support/supportService";
import { getAuthSession } from "@/lib/auth";
import { resolveSupportActor } from "@/lib/support/supportAuth";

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

export async function PATCH(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const session = await getAuthSession();
    const actor = resolveSupportActor(session);
    if (!actor) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    if (!actor.isSuperAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: SUPER_ADMIN required" }, { status: 403 });
    }

    const body = await req.json();
    const data: any = {};
    if (typeof body.title === "string") data.title = body.title.trim();
    if (typeof body.summary === "string") data.summary = body.summary.trim();
    if (typeof body.content === "string") data.content = body.content.trim();
    if (typeof body.isPublished === "boolean") data.isPublished = body.isPublished;
    if (Array.isArray(body.tags)) {
      data.tags = body.tags.map((t: any) => String(t).trim().toLowerCase()).filter(Boolean);
    }

    const article = await prisma.helpArticle.update({
      where: { slug: params.slug },
      data,
    });

    return NextResponse.json({ success: true, article });
  } catch (err: any) {
    console.error(`PATCH /api/support/articles/${params.slug} error:`, err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to update article" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const session = await getAuthSession();
    const actor = resolveSupportActor(session);
    if (!actor) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    if (!actor.isSuperAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: SUPER_ADMIN required" }, { status: 403 });
    }

    await prisma.helpArticle.delete({ where: { slug: params.slug } });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error(`DELETE /api/support/articles/${params.slug} error:`, err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to delete article" },
      { status: 500 }
    );
  }
}

