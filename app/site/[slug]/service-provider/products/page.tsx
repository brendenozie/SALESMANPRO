import React from 'react';
import { notFound } from 'next/navigation';
import prisma from '@/server/db/prismadb';
import { findCompanyCached } from '@/lib/company-fetcher';
import { applyDestinationQueryFilters } from '@/lib/website-builder/apply-list-destination-filters';
import { notHidden } from '@/lib/marketplace/hiddenListings';
import ServiceList from '@/components/site/services/ServiceList';

export const revalidate = 60;

const PAGE_SIZE = 12;
const SORTS: Record<string, any> = {
  newest: { createdAt: 'desc' },
  priceAsc: { finalPrice: 'asc' },
  priceDesc: { finalPrice: 'desc' },
};

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function ServicesPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const company = await findCompanyCached(slug, 'lean');
  if (!company) notFound();

  const search = (sp.search || sp.query || '').trim().slice(0, 80);
  const category = (sp.category || '').trim();
  const sort = SORTS[sp.sort || ''] ? sp.sort! : 'newest';
  const page = Math.max(1, parseInt(sp.page || '1', 10) || 1);

  // Services that are not taking bookings are listed too: their card says so.
  const visible = { companyId: company.id, AND: [await notHidden(company.id)] as any[] };
  const where: any = { ...visible, AND: [...visible.AND] };
  if (search) {
    where.AND.push({
      OR: ['name', 'description', 'category'].map((field) => ({ [field]: { contains: search, mode: 'insensitive' } })),
    });
  }
  if (category) {
    where.AND.push(
      /^[0-9a-fA-F]{24}$/.test(category)
        ? { productCategoryId: category }
        : {
            OR: [
              { category: { equals: category, mode: 'insensitive' } },
              { subCategoryName: { equals: category, mode: 'insensitive' } },
              { productCategory: { is: { OR: [{ slug: category }, { name: { equals: category, mode: 'insensitive' } }] } } },
            ],
          }
    );
  }
  applyDestinationQueryFilters(where, sp);

  const [services, total, all] = await Promise.all([
    prisma.marketplaceListings.findMany({
      where,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      orderBy: SORTS[sort],
      select: { id: true, name: true, description: true, images: true, finalPrice: true, sellingPrice: true, duration: true, isAvailable: true, category: true },
    }),
    prisma.marketplaceListings.count({ where }),
    // Only categories this business actually has services in.
    prisma.marketplaceListings.findMany({ where: visible, select: { category: true, productCategory: { select: { name: true } } }, take: 500 }),
  ]);
  const categories = [...new Set(all.map((l: any) => l.productCategory?.name || l.category).filter(Boolean))].sort() as string[];

  return (
    <ServiceList
      services={JSON.parse(JSON.stringify(services))}
      categories={categories}
      filters={{ search, category, sort }}
      page={page}
      pages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
      total={total}
      currency={company.currency || 'KES'}
    />
  );
}
