import React from "react";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import RecipesInventoryClient from "./RecipesInventoryClient";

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
  const companyId = company?.id || slug;

  const listings = await prisma.marketplaceListings
    .findMany({
      where: { companyId },
      select: { id: true, name: true, finalPrice: true, productId: true },
      orderBy: { name: "asc" },
      take: 250,
    })
    .catch(() => []);

  return (
    <RecipesInventoryClient
      companyId={companyId}
      companyName={company?.name || "Restaurant"}
      currency={company?.currency || "KES"}
      menuItems={listings}
    />
  );
}
