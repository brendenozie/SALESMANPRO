import React from "react";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getStoreCategoriesByCompanyId } from "@/lib/store-category-service";
import MenuClient from "./MenuClient";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Server Component: Fetches menu categories, products (authoritative catalog),
 * marketplace publication status, and recipe availability for a restaurant.
 */
export default async function MenuPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || (session?.user as any)?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="p-8 text-center text-slate-500 dark:text-slate-400">
        Company not found
      </div>
    );
  }
  await requireAdminPage(company, "menu");

  const companyId = company.id;

  const [productsRaw, categoriesData, recipesRaw, outIngredientsRaw] = await Promise.all([
    prisma.product
      .findMany({
        where: { companyId },
        include: {
          productCategory: { select: { id: true, name: true } },
          marketplaceListings: {
            select: { id: true, isAvailable: true, finalPrice: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 300,
      })
      .catch(() => []),
    getStoreCategoriesByCompanyId(companyId).catch(() => []),
    prisma.recipeItem
      .findMany({
        where: { companyId },
        select: { productId: true, marketplaceListingId: true, ingredientId: true },
      })
      .catch(() => []),
    prisma.restaurantIngredient
      .findMany({
        where: { companyId, isActive: true, currentStock: { lte: 0 } },
        select: { id: true },
      })
      .catch(() => []),
  ]);

  const outIngSet = new Set(outIngredientsRaw.map((i) => i.id));
  const recipeCountMap: Record<string, number> = {};
  const missingStockSet = new Set<string>();

  for (const r of recipesRaw) {
    const keys = [r.productId, r.marketplaceListingId].filter(Boolean) as string[];
    for (const k of keys) {
      recipeCountMap[k] = (recipeCountMap[k] || 0) + 1;
      if (outIngSet.has(r.ingredientId)) {
        missingStockSet.add(k);
      }
    }
  }

  const productsData = productsRaw.map((p: any) => {
    const listing = p.marketplaceListings?.[0] || null;
    const recipeCount =
      (recipeCountMap[p.id] || 0) + (listing ? recipeCountMap[listing.id] || 0 : 0);
    const hasOutOfStockIngredient =
      missingStockSet.has(p.id) || (listing ? missingStockSet.has(listing.id) : false);

    return {
      id: p.id,
      name: p.name,
      description: p.description || "",
      images: Array.isArray(p.images) ? p.images : [],
      productCategoryId: p.productCategoryId || "",
      categoryName: p.productCategory?.name || p.category || "Uncategorized",
      costPrice: Number(p.costPrice) || 0,
      sellingPrice: Number(p.sellingPrice) || 0,
      finalPrice: Number(p.finalPrice ?? p.sellingPrice) || 0,
      discount: Number(p.discount) || 0,
      isAvailable: Boolean(p.isAvailable),
      portions: p.trackStock === false ? null : Number(p.quantity) || 0,
      isOnOffer: Boolean(p.isOnOffer),
      isFeatured: Boolean(p.isFeatured),
      ingredients: p.ingredients || "",
      option: Array.isArray(p.option) ? p.option : [],
      marketplaceListingId: listing?.id || null,
      isPublishedToMarketplace: Boolean(listing),
      recipeCount,
      hasOutOfStockIngredient,
      createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : null,
      updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : null,
    };
  });

  const serializedCategories = JSON.parse(JSON.stringify(categoriesData));

  return (
    <MenuClient
      categoriesData={serializedCategories}
      productsData={productsData}
      companyId={companyId}
      slug={company.slug || slug}
      currency={company.currency || "KES"}
    />
  );
}
