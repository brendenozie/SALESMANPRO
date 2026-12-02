/**
 * app/api/admin/[slug]/blog-embeddables/route.ts
 * Tenant-scoped unified catalog endpoint for embedding store-specific
 * Products, Marketplace Listings, and Services inside blog articles (Blog.blocks).
 */
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

function extractFirstImage(images: any): string | null {
  if (!Array.isArray(images) || images.length === 0) return null;
  const first = images[0];
  if (typeof first === "string") return first;
  return first?.url || first?.cdnUrl || first?.coverPreviewUrl || first?.src || null;
}

export const GET = withApiHandler(
  async (request, context) => {
    try {
      const user = context.user as any;
      const { slug } = await context.params;
      const company = await findCompanyCached(slug, "api");
      if (!company) {
        return NextResponse.json({ error: "Store not found" }, { status: 404 });
      }

      const authRes = await resolveAuthorizedCompany(user, company.id);
      if (!authRes.authorized || !authRes.companyId) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }

      const companyId = authRes.companyId;
      const defaultCurrency = (company as any)?.currency || "KES";
      const { searchParams } = new URL(request.url);
      const type = (searchParams.get("type") || "ALL").toUpperCase();
      const search = (searchParams.get("search") || "").trim();
      const limit = Math.min(30, Math.max(1, parseInt(searchParams.get("limit") || "12", 10) || 12));

      const includeProducts = type === "ALL" || type === "PRODUCT";
      const includeListings = type === "ALL" || type === "LISTING";
      const includeServices = type === "ALL" || type === "SERVICE";

      const perSourceLimit = type === "ALL" ? Math.max(4, Math.ceil(limit / 3)) : limit;

      const [products, listings, services] = await Promise.all([
        includeProducts
          ? prisma.product
              .findMany({
                where: {
                  companyId,
                  ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
                },
                orderBy: { createdAt: "desc" },
                take: perSourceLimit,
                select: {
                  id: true,
                  name: true,
                  sellingPrice: true,
                  finalPrice: true,
                  images: true,
                  category: true,
                  subCategoryName: true,
                },
              })
              .catch(() => [])
          : Promise.resolve([]),

        includeListings
          ? prisma.marketplaceListings
              .findMany({
                where: {
                  companyId,
                  isAvailable: true,
                  ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
                },
                orderBy: { createdAt: "desc" },
                take: perSourceLimit,
                select: {
                  id: true,
                  name: true,
                  itemType: true,
                  sellingPrice: true,
                  finalPrice: true,
                  images: true,
                  category: true,
                  subCategoryName: true,
                  duration: true,
                },
              })
              .catch(() => [])
          : Promise.resolve([]),

        includeServices
          ? prisma.service
              .findMany({
                where: {
                  companyId,
                  status: "ACTIVE",
                  ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
                },
                orderBy: { createdAt: "desc" },
                take: perSourceLimit,
                select: {
                  id: true,
                  name: true,
                  price: true,
                  duration: true,
                  description: true,
                },
              })
              .catch(() => [])
          : Promise.resolve([]),
      ]);

      const normalizedProducts = (products as any[]).map((p) => ({
        id: p.id,
        itemType: "PRODUCT" as const,
        title: p.name,
        price: Number(p.finalPrice || p.sellingPrice || 0),
        currency: defaultCurrency,
        image: extractFirstImage(p.images),
        subtitle: p.subCategoryName || p.category || "Store Product",
        href: `/products/${p.id}`,
        ctaLabel: "View & Buy",
      }));

      const normalizedListings = (listings as any[]).map((l) => {
        const isServiceListing = String(l.itemType || "").toUpperCase() === "SERVICE";
        return {
          id: l.id,
          itemType: "LISTING" as const,
          title: l.name,
          price: Number(l.finalPrice || l.sellingPrice || 0),
          currency: defaultCurrency,
          image: extractFirstImage(l.images),
          subtitle: l.duration || l.subCategoryName || l.category || (isServiceListing ? "Service Listing" : "Marketplace Listing"),
          href: `/products/${l.id}`,
          ctaLabel: isServiceListing ? "Book / View" : "View Listing",
        };
      });

      const normalizedServices = (services as any[]).map((s) => ({
        id: s.id,
        itemType: "SERVICE" as const,
        title: s.name,
        price: Number(s.price || 0),
        currency: defaultCurrency,
        image: null as string | null,
        subtitle: s.duration ? `Duration: ${s.duration}` : "Store Service",
        href: `/services?serviceId=${s.id}`,
        ctaLabel: "Book Service",
      }));

      const items = [...normalizedProducts, ...normalizedListings, ...normalizedServices].slice(0, limit);

      return NextResponse.json({
        success: true,
        items,
        counts: {
          products: normalizedProducts.length,
          listings: normalizedListings.length,
          services: normalizedServices.length,
        },
      });
    } catch (error) {
      console.error("[BLOG_EMBEDDABLES_GET_ERROR]", error);
      return NextResponse.json({ error: "Failed to load store catalog items" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
