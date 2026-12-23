import { fetchWithCache, buildTenantCacheKey } from '@/lib/cache';
// app/[slug]/products/page.tsx
import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { ListingMarketStatus, ListingSystemStatus, ListingTransactionType, MarketListingForm } from "@/types/typings";
import ProductListWrapper from "./components/ProductListWrapper/ProductListWrapper";
import { findCompanyCached } from "@/lib/company-fetcher";
import { applyDestinationQueryFilters } from "@/lib/website-builder/apply-list-destination-filters";

// --- Page Props ---
interface PageProps {
  params:Promise<{ slug: string }>
  searchParams: Promise<{
    search?: string;
    category?: string;
    sort?: string;
    minPrice?: string;
    maxPrice?: string;
    ids?: string;
    collection?: string;
  }>;
}

export const revalidate = 60;

export default async function ProductListPage({ params, searchParams }: PageProps) {
  const { slug } = await params; 
  const searchParamsResolved = await searchParams;

  // Ensure store exists
  const company = await findCompanyCached(slug, "lean");
  if (!company) notFound();

  // Extract filters
  const search = searchParamsResolved.search || "";
  const categoryId = searchParamsResolved.category || null;
  const sort = searchParamsResolved.sort || "newest";
  const minPrice = parseFloat(searchParamsResolved.minPrice || "0");
  const maxPrice = parseFloat(searchParamsResolved.maxPrice || "100000");

  // Build DB filters
  const where: any = { companyId: company.id, status: "ACTIVE" };
  if (search) where.name = { contains: search, mode: "insensitive" };
  if (categoryId) {
    if (/^[0-9a-fA-F]{24}$/.test(categoryId)) {
      where.productCategoryId = categoryId;
    } else {
      where.OR = [
        { category: { equals: categoryId, mode: "insensitive" } },
        { subCategoryName: { equals: categoryId, mode: "insensitive" } },
        { productCategory: { is: { OR: [{ slug: categoryId }, { name: { equals: categoryId, mode: "insensitive" } }] } } },
      ];
    }
  }
  if (minPrice || maxPrice) where.finalPrice = { gte: minPrice, lte: maxPrice };
  const { idsFilter, collectionFilter } = applyDestinationQueryFilters(where, searchParamsResolved);

  // Sorting
  let orderBy: any = { createdAt: "desc" };
  if (sort === "priceAsc") orderBy = { finalPrice: "asc" };
  if (sort === "priceDesc") orderBy = { finalPrice: "desc" };
  if (sort === "rating") orderBy = { rating: "desc" };

  // Fetch from DB
  const listCacheKey = buildTenantCacheKey(company.id, "products_catalog", {
    ids: idsFilter || "",
    collection: collectionFilter || "",
    search: search || "",
    categoryId: categoryId || "",
    minPrice: minPrice || 0,
    maxPrice: maxPrice || 0,
    sort: sort || "",
  });

  const { listings, categories } = await fetchWithCache(
    listCacheKey,
    async () => {
      const [listings, categories] = await Promise.all([
    prisma.marketplaceListings.findMany({
      where,
      orderBy,
      take: 200,
      select: {
        id: true,
        name: true,
        description: true,
        finalPrice: true,
        sellingPrice: true,
        images: true,
        productCategoryId: true,
        option: true,
        isAvailable: true,
        tags: true,
      },
    }),
    prisma.storeCategory.findMany({
      orderBy: { displayName: "asc" },
      where: { companyId: company.id },
      select: { id: true, displayName: true, categoryId: true, category: true },
    }),
  ]);
      return { listings, categories };
    },
    180
  );

  // --- Normalize DB results into MarketListingForm ---
  const normalizedListings: MarketListingForm[] = listings.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description || "",
    finalPrice: p.finalPrice || 0,
    sellingPrice: p.sellingPrice || 0,
    images: Array.isArray(p.images) ? p.images : [],
    productCategoryId: p.productCategoryId || '',
    option: p.option || [],

    // Fill in defaults for required fields
    category: "",
    color: [],
    isNewArrival: false,
    isOnOffer: false,
    isFeatured: false,
    isDiscounted: false,
    status: "ACTIVE",
    subCategory: undefined,
    tags: Array.isArray(p.tags) ? p.tags : [],
    size: [],
    weight: [],
    material: [],
    quantity: 0,
    buyingPrice: 0,
    pricingTiers: [],
    isAvailable: p.isAvailable ?? true,
    isFlashDeal: false,
    bedrooms: [],
    studios: [],
    features: [],
    bookingSlots: [],
    requiredClientInfo: [],
    amenities: [],
    delivery: false,
    paymentOption: "",
    duration: undefined,
    location: null,
  }));

  const products: MarketListingForm[] = normalizedListings;

  // Normalize categories
  const cats = categories.map((c) => ({
    id: c.id,
    displayName: c.displayName,
    categoryId: c.categoryId,
    category: c.category,
  }));

  return (
    <div className="flex min-h-screen bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-200 p-8 pt-24">
      <ProductListWrapper products={products} categories={cats} />
    </div>
  );
}
