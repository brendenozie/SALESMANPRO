import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

// GET /api/site/[slug]/travel/packages
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const company = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, name: true, slug: true },
    });

    if (!company) {
      return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();
    const category = searchParams.get("category")?.trim();
    const tourType = searchParams.get("tourType")?.trim();
    const sort = searchParams.get("sort") || "newest";
    const trackViewId = searchParams.get("trackViewId")?.trim();

    if (trackViewId && /^[0-9a-fA-F]{24}$/.test(trackViewId)) {
      prisma.tourPackage
        .updateMany({
          where: { id: trackViewId, companyId: company.id },
          data: { viewCount: { increment: 1 } },
        })
        .catch(() => {});
    }

    const where: any = {
      companyId: company.id,
      status: { in: ["ACTIVE", "FEATURED"] },
    };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { category: { contains: search, mode: "insensitive" } },
      ];
    }
    if (category) {
      where.category = { equals: category, mode: "insensitive" };
    }
    if (tourType) {
      where.tourType = { equals: tourType, mode: "insensitive" };
    }

    let orderBy: any = { createdAt: "desc" };
    if (sort === "priceAsc") orderBy = { price: "asc" };
    if (sort === "priceDesc") orderBy = { price: "desc" };

    const now = new Date();
    const packages = await prisma.tourPackage.findMany({
      take: 200,
      where,
      include: {
        destinations: {
          where: { published: true },
          select: { id: true, name: true, country: true, continent: true, slug: true },
        },
        departures: {
          where: {
            departureDate: { gte: now },
            status: { in: ["OPEN", "FULL"] },
          },
          orderBy: { departureDate: "asc" },
        },
      },
      orderBy,
    });

    const formatted = packages.map((pkg) => ({
      ...pkg,
      departures: pkg.departures.map((d) => ({
        ...d,
        remainingSeats: Math.max(0, d.totalCapacity - d.bookedSeats),
      })),
    }));

    return NextResponse.json({ success: true, data: formatted });
  } catch (error: any) {
    console.error("Error fetching public travel packages:", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch travel packages" },
      { status: 500 },
    );
  }
}
