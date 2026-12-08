import prisma from '@/server/db/prismadb';
import { loadStore } from '@/lib/loadStore';
import ProductsClient from './ProductsClient';
import { findCompanyCached } from '@/lib/company-fetcher';
import { notFound } from 'next/navigation';
import { fetchWithCache, buildTenantCacheKey } from '@/lib/cache';
import { applyDestinationQueryFilters } from '@/lib/website-builder/apply-list-destination-filters';

export const revalidate = 60;

export default async function ProductListPage({ params, searchParams }: {
  params: Promise<{ slug: string }> | { slug: string };
  searchParams: Promise<{ [key: string]: string | undefined }> | { [key: string]: string | undefined };
}) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;
  const { slug } = resolvedParams;
  const company = await findCompanyCached(slug, "lean");

  if (!company) notFound();

  const companyId = company.id;

  // get categories + initial products
  const pageSize = 12;
  const page = parseInt(resolvedSearchParams.page || "1", 10);
  const where: any = { companyId };
  const { idsFilter, collectionFilter } = applyDestinationQueryFilters(where, resolvedSearchParams);

  const cacheKey = buildTenantCacheKey(companyId, "products_page", { page, pageSize, ids: idsFilter, collection: collectionFilter });

  const { categories, initialListings, totalCount } = await fetchWithCache(
    cacheKey,
    async () => {
      const [categories, initialListings, totalCount] = await Promise.all([
        prisma.storeCategory.findMany({
          where: { companyId },
          orderBy: { displayName: "asc" },
          select: { id: true, displayName: true },
        }),

        prisma.marketplaceListings.findMany({
          where,
          skip: (page - 1) * pageSize,
          take: pageSize,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            name: true,
            finalPrice: true,
            sellingPrice: true,
            images: true,
            option: true,
          },
        }),

        prisma.marketplaceListings.count({ where }),
      ]);

      return { categories, initialListings, totalCount };
    },
    180 // 3 minute cache
  );


  const safeInitialListings = initialListings as any;

  return (
    <main>
      <ProductsClient
        companyId={companyId}
        slug={slug}
        initialListings={safeInitialListings}
        categories={categories}
        totalPages={Math.ceil(totalCount / pageSize)}
      />
    </main>
  );
}
