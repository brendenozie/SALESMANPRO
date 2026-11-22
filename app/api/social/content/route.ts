/**
 * app/api/social/content/route.ts
 *
 * Lists social posts and supports manual post creation.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { socialService } from "@/lib/social/socialService";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { clampLimit } from "@/lib/api/pagination";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { searchParams } = new URL(req.url);

    const status = searchParams.get("status") as any;
    const platform = searchParams.get("platform") as any;
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = clampLimit(searchParams.get("limit"), 20, 100);

    const result = await socialService.getPosts(auth.companyId, {
      status,
      platform,
      page,
      limit,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error: any) {
    console.error("[GET /api/social/content] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch social posts" },
      { status: error.statusCode || 500 }
    );
  }
}

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    const {
      content,
      title,
      targetPlatforms,
      contentType = "TEXT",
      mediaUrls = [],
      linkUrl,
      callToAction,
      scheduledAt,
      productId,
      campaignId,
      approvalMode = "MANUAL",
    } = body;

    if (!content || !targetPlatforms?.length) {
      return NextResponse.json(
        { success: false, error: "Content and at least one target platform are required." },
        { status: 400 }
      );
    }

    const post = await prisma.socialMediaPost.create({
      data: {
        companyId: auth.companyId,
        content,
        title,
        targetPlatforms,
        contentType,
        mediaUrls,
        linkUrl,
        callToAction,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : undefined,
        productId: productId || undefined,
        campaignId: campaignId || undefined,
        approvalMode,
        status: scheduledAt ? "SCHEDULED" : "DRAFT",
      },
    });

    // Create publication records for connected accounts
    const connectedAccounts = await prisma.socialAccount.findMany({
      where: {
        companyId: auth.companyId,
        platform: { in: targetPlatforms },
        status: "CONNECTED",
      },
      take: 50,
    });

    const publicationRows = (targetPlatforms as any[])
      .map((platform: any) => {
        const account = connectedAccounts.find((a) => a.platform === platform);
        if (!account) return null;
        return {
          companyId: auth.companyId,
          postId: post.id,
          socialAccountId: account.id,
          platform,
          status: "SCHEDULED" as const,
          scheduledAt: scheduledAt ? new Date(scheduledAt) : new Date(),
        };
      })
      .filter((row: any): row is NonNullable<typeof row> => row !== null);

    if (publicationRows.length > 0) {
      await prisma.socialPublication.createMany({ data: publicationRows });
    }

    return NextResponse.json({
      success: true,
      post,
    });
  } catch (error: any) {
    console.error("[POST /api/social/content] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create post" },
      { status: error.statusCode || 500 }
    );
  }
}
