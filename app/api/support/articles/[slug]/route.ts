import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getArticleBySlug, voteArticle } from "@/lib/support/supportService";
import { getAuthSession } from "@/lib/auth";
import { resolveSupportActor } from "@/lib/support/supportAuth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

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
      { success: false, error: "Failed to fetch article" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = params;
    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const helpful = Boolean(body.helpful);

    const updated = await voteArticle(slug, helpful);
    return NextResponse.json({ success: true, article: updated });
  } catch (err: any) {
    console.error(`POST /api/support/articles/${params.slug} error:`, err);
    return NextResponse.json(
      { success: false, error: "Failed to vote on article" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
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
      { success: false, error: "Failed to update article" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { slug: string } }
) {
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

    await prisma.helpArticle.delete({ where: { slug: params.slug } });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error(`DELETE /api/support/articles/${params.slug} error:`, err);
    return NextResponse.json(
      { success: false, error: "Failed to delete article" },
      { status: 500 }
    );
  }
}

