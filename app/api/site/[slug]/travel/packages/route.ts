import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getPublicPackage, getTravelHome, listPublicPackages } from "@/lib/travel/publicTravel";

// GET /api/site/[slug]/travel/packages: the store's live packages. `home=1` adds what the home page shows.
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }
  try {
    const { slug } = await params;
    const company = await prisma.company.findUnique({ where: { slug }, select: { id: true } });
    if (!company) return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });

    const { searchParams } = new URL(request.url);
    const viewed = searchParams.get("trackViewId")?.trim();
    if (viewed && /^[0-9a-fA-F]{24}$/.test(viewed)) {
      await prisma.tourPackage.updateMany({ where: { id: viewed, companyId: company.id }, data: { viewCount: { increment: 1 } } }).catch(() => {});
      return NextResponse.json({ success: true });
    }
    const id = searchParams.get("id")?.trim();
    if (id) {
      const one = await getPublicPackage(company.id, id);
      return one ? NextResponse.json({ success: true, data: one }) : NextResponse.json({ success: false, message: "Package not found" }, { status: 404 });
    }
    if (searchParams.get("home")) return NextResponse.json({ success: true, data: await getTravelHome(company.id) });
    const text = (key: string) => searchParams.get(key)?.trim() || undefined;
    const { items, categories } = await listPublicPackages(company.id, {
      search: text("search"), category: text("category"), destination: text("destination"), date: text("date"),
      guests: Number(text("guests")) || undefined, maxPrice: Number(text("maxPrice")) || undefined, sort: text("sort"),
    });
    return NextResponse.json({ success: true, data: items, categories });
  } catch (error) {
    console.error("Error fetching public travel packages:", error);
    return NextResponse.json({ success: false, message: "Failed to fetch travel packages" }, { status: 500 });
  }
}
