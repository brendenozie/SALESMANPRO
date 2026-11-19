/**
 * app/api/site/[slug]/me/media/route.ts
 * 
 * GET /api/site/[slug]/me/media
 * Returns user's media assets for a specific vertical/site.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { getUserMedia } from "@/lib/db";
import { mapToMediaItemDTO, MediaListDTO } from "@/types/dto";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { clampLimit } from "@/lib/api/pagination";
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    
    if (!session || !session.user) {
      return NextResponse.json(
        { error: "Unauthenticated" },
        { status: 401 }
      );
    }

    const userId = (session.user as any).id;
    if (!userId) {
      return NextResponse.json(
        { error: "User ID not found in session" },
        { status: 401 }
      );
    }

    const { slug } = await params;
    const { searchParams } = new URL(request.url);
    
    const filters = {
      type: searchParams.get("type") || undefined,
      limit: clampLimit(searchParams.get("limit"), 20, 100),
      cursor: searchParams.get("cursor") || undefined,
      sort: (searchParams.get("sort") || "desc") as "asc" | "desc",
    };

    const media = await getUserMedia(userId, slug, filters);
    
    const mediaDTOs = media.map(mapToMediaItemDTO);
    
    const response: MediaListDTO = {
      items: mediaDTOs,
      nextCursor: media.length === filters.limit ? media[media.length - 1]?.id || null : null,
      total: mediaDTOs.length,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("Error fetching user media:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
