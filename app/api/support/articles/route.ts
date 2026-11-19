import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { searchArticles } from "@/lib/support/supportService";
import { getAuthSession } from "@/lib/auth";
import { resolveSupportActor } from "@/lib/support/supportAuth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { clampLimit } from "@/lib/api/pagination";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const query = req.nextUrl.searchParams.get("q") || undefined;
    const categorySlug = req.nextUrl.searchParams.get("category") || undefined;
    const limitParam = req.nextUrl.searchParams.get("limit");
    const limit = clampLimit(limitParam, 20, 100);

    const articles = await searchArticles(query, categorySlug, limit);
    return NextResponse.json({ success: true, articles });
  } catch (err: any) {
    console.error("GET /api/support/articles error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to search articles" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const actor = resolveSupportActor(session);
    if (!actor) {
      return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
    }
    if (!actor.isSuperAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden: SUPER_ADMIN required" }, { status: 403 });
    }

    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const categoryId = typeof body.categoryId === "string" ? body.categoryId.trim() : "";

    if (!title || !slug || !content || !categoryId) {
      return NextResponse.json(
        { success: false, error: "title, slug, content, and categoryId are required" },
        { status: 400 }
      );
    }

    const article = await prisma.helpArticle.create({
      data: {
        title,
        slug,
        summary: typeof body.summary === "string" ? body.summary.trim() : undefined,
        content,
        categoryId,
        tags: Array.isArray(body.tags) ? body.tags.map((t: any) => String(t).trim().toLowerCase()).filter(Boolean) : [],
        isPublished: body.isPublished !== false,
        authorName: actor.name || "Support Team",
      },
      include: { category: true },
    });

    return NextResponse.json({ success: true, article }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/support/articles error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to create article" },
      { status: 500 }
    );
  }
}

