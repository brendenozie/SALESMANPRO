import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { unstable_cache } from "next/cache";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getCorsHeaders } from "@/lib/cors";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { PUBLIC_CARD_SELECT, getArticleTotals, publicBlogWhere } from "@/lib/blog/contentService";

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
      const blogs = await prisma.blog.findMany({
        where: publicBlogWhere(companyId, { membersOnly: false }),
        take: 100,
        orderBy: [{ isFeature: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
        select: { ...PUBLIC_CARD_SELECT, seo: true },
      });
      const totals = await getArticleTotals(companyId, blogs.map((b) => b.id));
      return blogs.map((b) => ({ ...b, ...totals.get(b.id)! }));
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
    const id = searchParams.get("id") || searchParams.get("companyId");

    if (!isValidObjectId(id)) {
      return withCors({ error: "Missing or invalid id parameter" }, 400);
    }

    const blogs = await getCachedPublishedBlogs(id!);

    return withCors(
      { data: blogs },
      200,
      {
        "Cache-Control": "public, max-age=0, s-maxage=30",
      }
    );
  } catch (error) {
    console.error("Error fetching public blogs:", error);
    return withCors({ error: "Failed to fetch blogs" }, 500);
  }
}
