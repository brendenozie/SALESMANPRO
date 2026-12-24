import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { listPublicMedia, toMediaKind } from "@/lib/media/catalogue";
import { resolveMediaProfile } from "@/lib/media/mediaProfile";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** What a visitor may browse: ?type=, ?search=, ?category=, ?featured=1, ?limit= (per kind). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const { searchParams } = new URL(req.url);
    const company = await findCompanyCached(slug, "lean");
    if (!company) return NextResponse.json({ success: false, error: "Store not found" }, { status: 404 });

    const [items, sponsors] = await Promise.all([
      listPublicMedia(company, {
        type: toMediaKind(searchParams.get("type")) || "ALL",
        search: (searchParams.get("search") || "").trim(),
        category: (searchParams.get("category") || "").trim(),
        featured: searchParams.get("featured") === "1",
        limit: Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "12", 10) || 12)),
      }),
      // Names, logos and links only. Contact details stay in the dashboard.
      prisma.sponsor.findMany({
        where: { companyId: company.id, status: "ACTIVE" },
        select: { id: true, companyName: true, logoUrl: true, websiteUrl: true },
        orderBy: { createdAt: "asc" },
        take: 30,
      }),
    ]);
    return NextResponse.json({
      success: true,
      data: items.map((item) => ({ ...item, createdAt: item.publishedAt })),
      sponsors: sponsors
        .filter((s) => /^https?:\/\//i.test(s.websiteUrl))
        .map((s) => ({ id: s.id, name: s.companyName, logoUrl: s.logoUrl, websiteUrl: s.websiteUrl })),
      mediaProfile: resolveMediaProfile(company.themeSettings),
    });
  } catch (error: any) {
    console.error("[PUBLIC_MEDIA_API_ERROR]", error);
    return NextResponse.json({ success: false, error: "Failed to load media catalog" }, { status: 500 });
  }
}
