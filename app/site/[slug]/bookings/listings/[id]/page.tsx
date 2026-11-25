import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { extractListingId } from "@/lib/ghuba-slug";
import BookingListingDetailClient from "./BookingListingDetailClient";

interface PageProps {
  params: Promise<{ slug: string; productId?: string; id?: string }>;
}

export const revalidate = 60;

export default async function ProductPage({ params }: PageProps) {
  const resolved = await params;
  const slug = resolved.slug;
  const targetId = resolved.productId || resolved.id || "";
  const realId = extractListingId(targetId);

  if (!realId || !/^[0-9a-fA-F]{24}$/.test(realId)) {
    notFound();
  }

  const rawStore = await prisma.company.findUnique({
    where: { slug },
    select: { id: true, slug: true },
  });
  if (!rawStore) notFound();

  const product = await prisma.marketplaceListings.findFirst({
    where: { id: realId, companyId: rawStore.id },
  });
  if (!product) notFound();

  const related = await prisma.marketplaceListings.findMany({
    where: {
      companyId: rawStore.id,
      productCategoryId: product.productCategoryId,
      NOT: { id: product.id },
    },
    take: 4,
  });

  // Strip internal merchant cost fields before serializing to client
  const { buyingPrice: _bp, costPrice: _cp, ...safeProduct } = product as any;
  const safeRelated = related.map((r: any) => {
    const { buyingPrice: _rbp, costPrice: _rcp, ...safe } = r;
    return safe;
  });

  return (
    <BookingListingDetailClient
      product={JSON.parse(JSON.stringify(safeProduct))}
      related={JSON.parse(JSON.stringify(safeRelated))}
    />
  );
}
