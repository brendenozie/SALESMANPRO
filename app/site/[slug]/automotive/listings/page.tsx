// app/site/[slug]/automotive/listings/page.tsx
import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { loadStore } from "@/lib/loadStore";
import { Prisma } from "@prisma/client";
import { resolveProductMedia } from "@/lib/product-media-resolver";
import { applyDestinationQueryFilters } from "@/lib/website-builder/apply-list-destination-filters";

import Hero from "./ProductHero";
import CategoryBar from "./ProductCategoryBar";
import Filters from "./ProductFilters";
import CarGrid from "./ProductCarGrid";
import NewsletterSection from "@/components/site/NewsletterSection/NewsletterSection";

export const revalidate = 60;

interface SearchParamsShape {
  page?: string;
  search?: string;
  category?: string;
  sort?: string;
  minPrice?: string;
  maxPrice?: string;
  make?: string;
  model?: string;
  vehicleType?: string;
  fuelType?: string;
  transmission?: string;
  condition?: string;
  minYear?: string;
  maxYear?: string;
  location?: string;
}

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
  searchParams?: Promise<SearchParamsShape> | SearchParamsShape;
}

export default async function AutoMarketPage({
  params,
  searchParams = {},
}: PageProps) {
  const resolvedParams = (params as any) instanceof Promise ? await params : (params as { slug: string });
  const resolvedSearch =
    (searchParams as any) instanceof Promise
      ? await searchParams
      : (searchParams as SearchParamsShape);

  const { slug } = resolvedParams;
  const { raw: store } = await loadStore(slug);
  if (!store) notFound();

  const companyId = store.id;
  const currency = (store as any).currency || "KES";

  const page = Math.max(1, parseInt(resolvedSearch.page || "1", 10));
  const pageSize = 12;

  const search = resolvedSearch.search?.trim();
  const selectedCategory = resolvedSearch.category;
  const sort = resolvedSearch.sort || "newest";
  const minPrice = resolvedSearch.minPrice;
  const maxPrice = resolvedSearch.maxPrice;
  const make = resolvedSearch.make?.trim();
  const model = resolvedSearch.model?.trim();
  const vehicleType = resolvedSearch.vehicleType?.trim();
  const fuelType = resolvedSearch.fuelType?.trim();
  const transmission = resolvedSearch.transmission?.trim();
  const condition = resolvedSearch.condition?.trim();
  const minYear = resolvedSearch.minYear ? parseInt(resolvedSearch.minYear, 10) : undefined;
  const maxYear = resolvedSearch.maxYear ? parseInt(resolvedSearch.maxYear, 10) : undefined;
  const location = resolvedSearch.location?.trim();

    const productCategories = await prisma.productCategory.findMany({
      where: { companyId },
      orderBy: { name: "asc" },
      take: 24,
    });

    const subcategories = productCategories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      icon: null,
    }));

    const whereClause: Prisma.marketplaceListingsWhereInput = {
      companyId,
      ...(selectedCategory && {
        productCategoryId: selectedCategory,
      }),
      ...(make && { make: { equals: make, mode: "insensitive" } }),
      ...(model && { model: { contains: model, mode: "insensitive" } }),
      ...(vehicleType && { type: { equals: vehicleType, mode: "insensitive" } }),
      ...(fuelType && { fuelType: { equals: fuelType, mode: "insensitive" } }),
      ...(transmission && { transmission: { equals: transmission, mode: "insensitive" } }),
      ...(condition && { condition: { equals: condition, mode: "insensitive" } }),
      ...(location && { locationName: { contains: location, mode: "insensitive" } }),
      ...((minYear || maxYear) && {
        year: {
          ...(minYear && !isNaN(minYear) ? { gte: minYear } : {}),
          ...(maxYear && !isNaN(maxYear) ? { lte: maxYear } : {}),
        },
      }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { make: { contains: search, mode: "insensitive" } },
          { model: { contains: search, mode: "insensitive" } },
          { vin: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
        ],
      }),
      ...((minPrice || maxPrice) && {
        finalPrice: {
          ...(minPrice ? { gte: Number(minPrice) } : {}),
          ...(maxPrice ? { lte: Number(maxPrice) } : {}),
        },
      }),
    };
    applyDestinationQueryFilters(whereClause as any, resolvedSearchParams as any);

    let orderBy: Prisma.marketplaceListingsOrderByWithRelationInput = {
      createdAt: "desc",
    };
    if(sort === "priceAsc") orderBy = { finalPrice: "asc" };
  if (sort === "priceDesc") orderBy = { finalPrice: "desc" };
  if (sort === "yearDesc") orderBy = { year: "desc" };
  if (sort === "mileage") orderBy = { mileage: "asc" };

  const [listings, totalCount, allCompanyVehicles] = await Promise.all([
    prisma.marketplaceListings.findMany({
      where: whereClause,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy,
    }),
    prisma.marketplaceListings.count({ where: whereClause }),
    prisma.marketplaceListings.findMany({
      where: { companyId },
      select: { make: true, type: true, fuelType: true, transmission: true, condition: true },
      take: 250,
    }),
  ]);

  const uniq = (arr: (string | null | undefined)[]) =>
    Array.from(new Set(arr.map((v) => v?.trim()).filter(Boolean) as string[])).sort();

  const filterOptions = {
    makes: uniq(allCompanyVehicles.map((v) => v.make)),
    bodyTypes: uniq(allCompanyVehicles.map((v) => v.type)),
    fuelTypes: uniq(allCompanyVehicles.map((v) => v.fuelType)),
    transmissions: uniq(allCompanyVehicles.map((v) => v.transmission)),
    conditions: uniq(allCompanyVehicles.map((v) => v.condition)),
  };

  const cars = listings.map((p: any) => {
    const media = resolveProductMedia(p);
    return {
      id: p.id,
      make: p.make ?? p.name?.split(" ")[0] ?? "Vehicle",
      model: p.model ?? p.name ?? "",
      year: p.year ?? null,
      price: Number(p.finalPrice ?? p.sellingPrice ?? 0),
      mileage: Number(p.mileage ?? 0),
      option: p.option || [],
      transmission: p.transmission ?? "Automatic",
      fuel: p.fuelType ?? "Petrol",
      type: p.type ?? "Vehicle",
      drivetrain: p.drivetrain ?? null,
      condition: p.condition ?? null,
      previousOwners: p.previousOwners ?? null,
      financingAvailable: Boolean(p.financingAvailable),
      status: p.status ?? "ACTIVE",
      fulfillmentStatus: p.fulfillmentStatus ?? null,
      isAvailable: p.isAvailable ?? true,
      location: p.locationName ?? "Showroom",
      images: media.gallery.length > 0 ? media.gallery : media.cover ? [media.cover] : [],
      badges: [
        p.isFeatured && "Featured",
        p.isNewArrival && "New Arrival",
        p.isOnOffer && "Special Offer",
      ].filter(Boolean),
      productCategoryId: p.productCategoryId ?? null,
    };
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const buildPageHref = (targetPage: number) => {
    const q = new URLSearchParams();
    Object.entries(resolvedSearch).forEach(([k, v]) => {
      if (v) q.set(k, v);
    });
    q.set("page", String(targetPage));
    return `/automotive/listings?${q.toString()}`;
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Hero />

      <main className="max-w-7xl mx-auto px-4 py-12">
          <div className="flex flex-col gap-6 mb-8">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">
                Current Vehicle Inventory
              </h2>
              <p className="text-slate-500 mt-1">
                Showing {totalCount} {totalCount === 1 ? "vehicle" : "vehicles"} available.
              </p>
            </div>

            <Filters
              slug={slug}
              current={{
                page,
                search: search ?? "",
                category: selectedCategory ?? "",
                sort,
                minPrice: minPrice ?? "",
                maxPrice: maxPrice ?? "",
                make: make ?? "",
                vehicleType: vehicleType ?? "",
                fuelType: fuelType ?? "",
                transmission: transmission ?? "",
                condition: condition ?? "",
                minYear: resolvedSearch.minYear ?? "",
                maxYear: resolvedSearch.maxYear ?? "",
              }}
              filterOptions={filterOptions}
            />
          </div>

          <CategoryBar
            categories={subcategories}
            parent={null}
            currentCategory={selectedCategory}
            slug={slug}
          />

          <div className="mt-8">
            <CarGrid cars={cars} currency={currency} />
          </div>

          {totalPages > 1 && (
            <div className="flex justify-center mt-10 gap-2">
              {Array.from({ length: totalPages }, (_, i) => (
                <a
                  key={i}
                  href={buildPageHref(i + 1)}
                  className={`px-3.5 py-1.5 border rounded-lg text-sm font-medium ${i + 1 === page
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 hover:bg-gray-50"
                    }`}
                >
                  {i + 1}
                </a>
              ))}
            </div>
          )}
      </main>

      <NewsletterSection />
    </div>
  );
}
