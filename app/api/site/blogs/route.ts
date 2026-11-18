import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { unstable_cache } from "next/cache";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getCorsHeaders } from "@/lib/cors";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With",
};

function withCors(json: any, status = 200, extraHeaders: Record<string, string> = {}) {
  return new NextResponse(JSON.stringify(json), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

const getCachedPublishedBlogs = (companyId: string) =>
  unstable_cache(
    async () => {
      const now = new Date();
      return await prisma.blog.findMany({
        where: {
          companyId,
          status: "PUBLISHED",
          isDeleted: false,
          visibility: "PUBLIC",
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        take: 100,
        orderBy: [{ isFeature: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          companyId: true,
          title: true,
          slug: true,
          excerpt: true,
          coverImage: true,
          categories: true,
          category: true,
          subCategory: true,
          tags: true,
          authorName: true,
          articleType: true,
          readingTimeMinutes: true,
          wordCount: true,
          isFeature: true,
          isPremium: true,
          price: true,
          currency: true,
          publishedAt: true,
          createdAt: true,
          updatedAt: true,
          seo: true,
          author: { select: { id: true, name: true, image: true } },
        },
      });
    },
    [`public-blogs-${companyId}`],
    {
      revalidate: 300,
      tags: [`blogs-${companyId}`, "all-blogs"],
    }
  )();

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return withCors({ error: "Missing id parameter" }, 400);
    }

    const blogs = await getCachedPublishedBlogs(id);

    return withCors(
      { data: blogs },
      200,
      {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
      }
    );
  } catch (error) {
    console.error("Error fetching public blogs:", error);
    return withCors({ error: "Failed to fetch blogs" }, 500);
  }
}
