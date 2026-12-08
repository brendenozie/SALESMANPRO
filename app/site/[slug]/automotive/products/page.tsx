// app/[slug]/products/page.tsx
import React from 'react';
import { notFound } from 'next/navigation';
import prisma from '@/server/db/prismadb';
import Link from 'next/link';
import Section from '@/components/site/Section/Section';
import ProductGrid from '@/components/site/productGrid/ProductGrid';
import NewsletterSection from '@/components/site/NewsletterSection/NewsletterSection';
import { findCompanyCached } from '@/lib/company-fetcher';
import { applyDestinationQueryFilters } from "@/lib/website-builder/apply-list-destination-filters";
import { resolveProductMedia } from '@/lib/product-media-resolver';

type Category = { id: string; name: string };
type Product = { id: string; name: string; price: number; imageUrl: string; slug?: string };

interface PageProps {
  params: Promise<{ slug: string }>
  searchParams: Promise<{
    page?: string;
    search?: string;
    category?: string;
    sort?: string;
    ids?: string;
    collection?: string;
  }>;
}

export const revalidate = 60;

export default async function ProductListPage({ params, searchParams }: PageProps) {
  const { slug } = await params;

  const resolvedSp = await searchParams;
  const { page, search, category, sort } = resolvedSp;

  let pageSize = 12;
  const pageNum = parseInt(page || '1', 10);
  const categoryId = category || undefined;
  const sortOption = sort || 'newest';
  // Ensure store exists

  const baseCompany = await findCompanyCached(slug, "lean");
  if (!baseCompany) notFound();

  // Build filters
  const where: any = { companyId: baseCompany.id };
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { make: { contains: search, mode: 'insensitive' } },
      { model: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
    ];
  }
  if (categoryId) {
    if (/^[0-9a-fA-F]{24}$/.test(categoryId)) {
      where.productCategoryId = categoryId;
    } else {
        where.AND = [
          ...(where.AND || []),
          {
            OR: [
              { category: { equals: categoryId, mode: "insensitive" } },
              { subCategoryName: { equals: categoryId, mode: "insensitive" } },
              { productCategory: { is: { OR: [{ slug: categoryId }, { name: { equals: categoryId, mode: "insensitive" } }] } } },
            ],
          },
        ];
    }
  }
  applyDestinationQueryFilters(where, resolvedSp);

  // Determine sort order
  let orderBy: any = { createdAt: 'desc' };
  if (sort === 'priceAsc') orderBy = { finalPrice: 'asc' };
  if (sort === 'priceDesc') orderBy = { finalPrice: 'desc' };
  if (sort === 'rating') orderBy = { rating: 'desc' };

  // Fetch data
  const [listings, totalCount, categories] = await Promise.all([
    prisma.marketplaceListings.findMany({
      where,
      skip: (pageNum - 1) * pageSize,
      take: pageSize,
      orderBy,
    }),
    prisma.marketplaceListings.count({ where }),
    prisma.productCategory.findMany({
      where: { companyId: baseCompany.id },
      orderBy: { name: 'asc' },
    }),
  ]);

  const products: Product[] = listings.map((p: any) => {
    const media = resolveProductMedia(p);
    return {
      id: p.id,
      name: p.name,
      price: p.finalPrice ?? p.sellingPrice ?? 0,
      imageUrl: media.cover || '/assets/placeholder.png',
      slug: p.slug || undefined,
    };
  });

  const cats: Category[] = categories.map(c => ({ id: c.id, name: c.name }));
  const totalPages = Math.ceil(totalCount / pageSize);

  return (
    <div className="bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-200">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <Section title="Products">
          <form method="get" className="flex flex-col lg:flex-row items-center justify-between mb-6 space-y-4 lg:space-y-0">
            <input
              name="search"
              defaultValue={search}
              placeholder="Search products..."
              className="border rounded-full px-4 py-2 w-full lg:w-1/3"
            />
            <select
              name="category"
              defaultValue={categoryId || ''}
              className="border rounded px-4 py-2 w-full lg:w-1/4"
            >
              <option value="">All Categories</option>
              {cats.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              name="sort"
              defaultValue={sort}
              className="border rounded px-4 py-2 w-full lg:w-1/4"
            >
              <option value="newest">Newest</option>
              <option value="priceAsc">Price: Low to High</option>
              <option value="priceDesc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
            </select>
            <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded">Apply</button>
          </form>

          <ProductGrid products={products} />

          <div className="flex justify-center items-center space-x-2 mt-8">
            <Link
              href={`/${slug}/products?page=${pageNum - 1}&search=${search}&category=${categoryId || ''}&sort=${sortOption}`}
              className={`px-3 py-1 border rounded ${pageNum <= 1 ? 'opacity-50 pointer-events-none' : ''}`}
            >Previous</Link>
            {Array.from({ length: totalPages }, (_, i) => (
              <Link
                key={i}
                href={`/${slug}/products?page=${i + 1}&search=${search}&category=${categoryId || ''}&sort=${sortOption}`}
                className={`px-3 py-1 border rounded ${i + 1 === pageNum ? 'bg-gray-200' : ''}`}
              >{i + 1}</Link>
            ))}
            <Link
              href={`/${slug}/products?page=${pageNum + 1}&search=${search}&category=${categoryId || ''}&sort=${sortOption}`}
              className={`px-3 py-1 border rounded ${pageNum >= totalPages ? 'opacity-50 pointer-events-none' : ''}`}
            >Next</Link>
          </div>
        </Section>
      </div>
      <NewsletterSection />
    </div>
  );
}
