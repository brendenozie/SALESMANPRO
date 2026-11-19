/**
 * app/api/social/content/[id]/route.ts
 *
 * Fetches, updates, or deletes a specific social post and its publications.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, { params }: RouteParams) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }

    const post = await prisma.socialMediaPost.findFirst({
      where: { id, companyId: auth.companyId },
      include: {
        publications: {
          include: {
            socialAccount: {
              select: { id: true, platform: true, accountName: true, profileImageUrl: true },
            },
          },
        },
        product: true,
        campaign: true,
      },
    });

    if (!post) {
      return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, post });
  } catch (error: any) {
    console.error("[GET /api/social/content/[id]] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch post" },
      { status: error.statusCode || 500 }
    );
  }
}

export async function PATCH(req: Request, { params }: RouteParams) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    const post = await prisma.socialMediaPost.findFirst({
      where: { id, companyId: auth.companyId },
    });

    if (!post) {
      return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
    }

    const updated = await prisma.socialMediaPost.update({
      where: { id },
      data: {
        content: body.content !== undefined ? body.content : undefined,
        title: body.title !== undefined ? body.title : undefined,
        mediaUrls: body.mediaUrls !== undefined ? body.mediaUrls : undefined,
        scheduledAt: body.scheduledAt !== undefined ? (body.scheduledAt ? new Date(body.scheduledAt) : null) : undefined,
        status: body.status !== undefined ? body.status : undefined,
        isApproved: body.isApproved !== undefined ? body.isApproved : undefined,
        platformAdaptations: body.platformAdaptations !== undefined ? body.platformAdaptations : undefined,
      },
    });

    return NextResponse.json({ success: true, post: updated });
  } catch (error: any) {
    console.error("[PATCH /api/social/content/[id]] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update post" },
      { status: error.statusCode || 500 }
    );
  }
}

export async function DELETE(req: Request, { params }: RouteParams) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }

    const post = await prisma.socialMediaPost.findFirst({
      where: { id, companyId: auth.companyId },
    });

    if (!post) {
      return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
    }

    await prisma.socialMediaPost.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[DELETE /api/social/content/[id]] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete post" },
      { status: error.statusCode || 500 }
    );
  }
}
