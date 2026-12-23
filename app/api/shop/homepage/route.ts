import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { NOT_WEBSITE_ONLY } from "@/lib/marketplace/websiteOnly";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { fetchWithCache } from "@/lib/cache";
import { ListingStatus } from "@prisma/client";
import { getCorsHeaders } from "@/lib/cors";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const JSON_HEADER = {
  "Content-Type": "application/json",
  "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
  ...CORS_HEADERS,
};

const listingSelect = {
  discount: true,
  isFeatured: true,
  isFlashDeal: true,
  isDiscounted: true,
  isNewArrival: true,
  category: true,
  subCategoryName: true,
  brand: true,
  productCategoryId: true,
  id: true,
  sellingPrice: true,
  finalPrice: true,
  createdAt: true,
  name: true,
  images: true,
  isAvailable: true,
  isOnOffer: true,
  option: true,
  product: {
    select: {
      id: true,
    },
  },
};

const listingWhere = {
  AND: [NOT_WEBSITE_ONLY],
  status: "ACTIVE" as ListingStatus,
  isAvailable: true,
  ghubaAdminApproved: true,
  ghubaStatus: "APPROVED",
};

async function getHandler() {
  try {
    const cacheKey = "shop:homepage:v5";

    const response = await fetchWithCache(
      cacheKey,
      async () => {
        // 0. Ghuba Hero Carousel Slides from DB (exact same source as Ghuba Web BannerSlider)
        const ghubaCompany = await prisma.company.findFirst({
          where: {
            OR: [
              { slug: "ghuba" },
              { domain: "ghuba.shop" },
              { domain: "www.ghuba.shop" },
            ],
          },
          select: { id: true, logoUrl: true },
        });

        let heroSlides: any[] = [];
        if (ghubaCompany) {
          heroSlides = await prisma.banner.findMany({
            where: { companyId: ghubaCompany.id },
            orderBy: { order: "asc" },
            take: 10,
            select: {
              id: true,
              type: true,
              headline: true,
              subline: true,
              badgeText: true,
              ctaText: true,
              ctaLink: true,
              imageUrl: true,
              productImageUrl: true,
              price: true,
              backgroundColor: true,
              textColor: true,
              order: true,
            },
          });
        }

        if (heroSlides.length === 0) {
          const fallbackBanners = await prisma.banners.findMany({
            where: { status: "active" },
            orderBy: { createdAt: "desc" },
            take: 8,
            select: {
              id: true,
              title: true,
              description: true,
              imageUrl: true,
              productImage: true,
              link: true,
              bannerType: true,
            },
          });
          heroSlides = fallbackBanners.map((b) => ({
            id: b.id,
            headline: b.title,
            subline: b.description,
            imageUrl: b.imageUrl,
            productImageUrl: b.productImage,
            ctaLink: b.link,
            ctaText: "Shop Now",
            type: b.bannerType,
          }));
        }

        // 1. Categories
        const categories = await prisma.productCategory.findMany({
          where: {
            visible: true,
          },
          orderBy: [
            { isFeatured: "desc" },
            { sortOrder: "asc" },
            { name: "asc" },
          ],
          take: 12,
          select: {
            id: true,
            name: true,
            slug: true,
            image: true,
            icon: true,
            isFeatured: true,
            allBrands: true,
          },
        });

        const featuredCategory = categories.find((c) => c.isFeatured) ?? null;

        // 2. Sections in Parallel
        const [
          flashDeals,
          newArrivals,
          discounts,
          featured,
          featuredCategoryProducts,
        ] = await Promise.all([
          prisma.marketplaceListings.findMany({
            where: {
              ...listingWhere,
              isFlashDeal: true,
            },
            take: 12,
            orderBy: { createdAt: "desc" },
            select: listingSelect,
          }),
          prisma.marketplaceListings.findMany({
            where: {
              ...listingWhere,
              isNewArrival: true,
            },
            take: 12,
            orderBy: { createdAt: "desc" },
            select: listingSelect,
          }),
          prisma.marketplaceListings.findMany({
            where: {
              ...listingWhere,
              isDiscounted: true,
            },
            take: 12,
            orderBy: { createdAt: "desc" },
            select: listingSelect,
          }),
          prisma.marketplaceListings.findMany({
            where: {
              ...listingWhere,
              isFeatured: true,
            },
            take: 12,
            orderBy: { createdAt: "desc" },
            select: listingSelect,
          }),
          featuredCategory
            ? prisma.marketplaceListings.findMany({
              where: {
                ...listingWhere,
                productCategoryId: featuredCategory.id,
              },
              take: 12,
              orderBy: { createdAt: "desc" },
              select: listingSelect,
            })
            : Promise.resolve([]),
        ]);

        return {
          brandLogoUrl: ghubaCompany?.logoUrl ?? null,
          heroSlides,
          categories,
          flashDeals,
          newArrivals,
          discounts,
          featured,
          featuredCategoryProducts,
        };
      },
      { ttlSeconds: 180, swrSeconds: 300 },
    );

    return NextResponse.json(response, {
      headers: JSON_HEADER,
    });
  } catch (error) {
    console.error("Homepage API Error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to load homepage." },
      { status: 500 },
    );
  }
}

export const GET = withApiHandler(getHandler, {
  requireAuth: false,
  requireRateLimit: true,
});
