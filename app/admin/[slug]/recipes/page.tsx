import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { notFound } from "next/navigation";
import React from "react";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import RecipesInventoryClient from "./RecipesInventoryClient";
import { isUnset } from "@/lib/isUnset";

export const metadata = {
  title: "Recipes & Ingredient Inventory | Restaurant Operations",
};

export default async function RecipesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "recipes");
  const companyId = company.id;

  const [products, standaloneListings] = await Promise.all([
    prisma.product
      .findMany({
        where: { companyId },
        select: {
          id: true,
          name: true,
          finalPrice: true,
          sellingPrice: true,
          marketplaceListings: {
            select: { id: true },
            take: 1,
          },
        },
        orderBy: { name: "asc" },
        take: 250,
      })
      .catch(() => []),
    prisma.marketplaceListings
      .findMany({
        where: { companyId, AND: isUnset("productId") },
        select: { id: true, name: true, finalPrice: true, productId: true },
        orderBy: { name: "asc" },
        take: 100,
      })
      .catch(() => []),
  ]);

  const menuItems = [
    ...products.map((p) => ({
      id: p.id,
      name: p.name,
      finalPrice: Number(p.finalPrice ?? p.sellingPrice) || 0,
      productId: p.id,
      marketplaceListingId: p.marketplaceListings?.[0]?.id || null,
    })),
    ...standaloneListings.map((l) => ({
      id: l.id,
      name: l.name,
      finalPrice: Number(l.finalPrice) || 0,
      productId: null,
      marketplaceListingId: l.id,
    })),
  ];

  return (
    <RecipesInventoryClient
      companyId={companyId}
      companyName={company?.name || "Restaurant"}
      currency={company?.currency || "KES"}
      menuItems={menuItems}
    />
  );
}
