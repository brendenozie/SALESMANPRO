import prisma from "@/server/db/prismadb";
import { loadStore } from "@/lib/loadStore";
import ListingsClient from "./ListingsClient";
// import HeroSection from "./HeroSection";
import { Prisma } from "@prisma/client";
import HeroSection from "./HeroSection";
import { findCompanyCached } from "@/lib/company-fetcher";
import { applyDestinationQueryFilters } from "@/lib/website-builder/apply-list-destination-filters";

import { notFound } from 'next/navigation';
// import notFound from "@/app/not-found";

export const revalidate = 60;

interface ProductListPageProps {
  params: { slug: string };
  searchParams: { [key: string]: string | undefined };
}

export default async function ProductListPage({
  params,
  searchParams,
}: ProductListPageProps) {
  const { slug } = params;
  
  // 1. Load Tenant Data
  const baseCompany = await findCompanyCached(slug, "lean");

  if (!baseCompany) notFound();

  const companyId = baseCompany.id;

  // 2. Parse Search Params
  const parsedPage = parseInt(searchParams.page || "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const pageSize = 12;
  const minPrice = searchParams.minPrice ? parseFloat(searchParams.minPrice) : NaN;
  const maxPrice = searchParams.maxPrice ? parseFloat(searchParams.maxPrice) : NaN;

  // Build Dynamic Filters
  const whereClause: Prisma.marketplaceListingsWhereInput = {
    companyId,
    // Filter by Product Category (ObjectId)
    ...(searchParams.categoryId &&
      /^[0-9a-fA-F]{24}$/.test(searchParams.categoryId) && {
        productCategoryId: searchParams.categoryId,
      }),
    // Filter by Category (ObjectId or name/slug)
    ...(searchParams.category &&
      (/^[0-9a-fA-F]{24}$/.test(searchParams.category)
        ? { productCategoryId: searchParams.category }
        : { category: { equals: searchParams.category, mode: "insensitive" } })),
    // Filter by Subcategory (by name – NOT subCategoryId, which does not exist on marketplaceListings)
    ...(searchParams.subcategory && {
      subCategoryName: {
        equals: searchParams.subcategory,
        mode: "insensitive",
      },
    }),
    // Filter by Price Range
    ...((Number.isFinite(minPrice) || Number.isFinite(maxPrice)) && {
      finalPrice: {
        ...(Number.isFinite(minPrice) ? { gte: minPrice } : {}),
        ...(Number.isFinite(maxPrice) ? { lte: maxPrice } : {}),
      },
    }),
    // Filter by Location (Case insensitive search)
    ...(searchParams.location && {
      locationName: { contains: searchParams.location, mode: "insensitive" },
    }),
  };
  applyDestinationQueryFilters(whereClause as any, searchParams);

  
  // 3. Parallel Data Fetching
  const [categories, listings, totalCount] = await Promise.all([
    prisma.storeCategory.findMany({
      where: { companyId, visible: true },
      // include: { ProductCategory: true }, // Include subs for the dropdown
      orderBy: { sortOrder: "asc" },
    }),

    prisma.marketplaceListings.findMany({
      where: whereClause,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      // Select only what we need for the card to be efficient
      select: {
        id: true,
        name: true,
        description: true,
        finalPrice: true,
        sellingPrice: true,
        duration: true,
        images: true,
        locationName: true,
        bedrooms: true,
        studios: true,
        bathrooms: true,
        area: true,
        // badge: true,
        isFeatured: true,
        createdAt: true,
      },
    }),

    prisma.marketplaceListings.count({ where: whereClause }),
  ]);

  return (
    <main className="w-full min-h-screen bg-gray-50">
      {/* Pass store data to Hero for slides */}
      {/* <HeroSection 
        store={store as any} 
        categories={categories} 
      /> */}

      {/* Client Component for the Grid & Pagination */}
      <div id="listings-section" className="scroll-mt-20">
        <ListingsClient
          initialListings={listings}
          totalCount={totalCount}
          pageSize={pageSize}
          currentPage={page}
        />
      </div>
    </main>
  );
}