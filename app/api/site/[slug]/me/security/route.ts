/**
 * app/api/site/[slug]/me/security/route.ts
 * 
 * GET /api/site/[slug]/me/security
 * Returns user's security services for a specific vertical/site.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { getUserSecurity } from "@/lib/db";
import { mapToSecurityServiceDTO, SecurityListDTO } from "@/types/dto";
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
      status: searchParams.get("status") || undefined,
      limit: clampLimit(searchParams.get("limit"), 20, 100),
      cursor: searchParams.get("cursor") || undefined,
      sort: (searchParams.get("sort") || "desc") as "asc" | "desc",
    };

    const services = await getUserSecurity(userId, slug, filters);
    
    const serviceDTOs = services.map(mapToSecurityServiceDTO);
    
    const response: SecurityListDTO = {
      items: serviceDTOs,
      nextCursor: services.length === filters.limit ? services[services.length - 1]?.id || null : null,
      total: serviceDTOs.length,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("Error fetching user security services:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
