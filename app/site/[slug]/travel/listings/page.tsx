import React from 'react';
import { notFound } from 'next/navigation';
import prisma from '@/server/db/prismadb';
import { listPublicPackages } from '@/lib/travel/publicTravel';
import TripList, { type Experience } from './TripList';

// Places and prices change with every booking, so the list is always fresh.
export const dynamic = 'force-dynamic';
const PAGE = 12;
/** Checked here, because a database filter would also drop records saved without a status. */
const HIDDEN = new Set(['DRAFT', 'Draft', 'INACTIVE', 'REJECTED']);

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function TripsPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const raw = await searchParams;
  const text = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string).slice(0, 100) : undefined) || undefined;
  const company = await prisma.company.findUnique({ where: { slug }, select: { id: true, name: true, currency: true } });
  if (!company) notFound();
  const query = { search: text('search') || text('location'), category: text('category'), destination: text('destination'), date: text('date'), guests: text('guests'), maxPrice: text('maxPrice'), sort: text('sort') };
  const [{ items, categories }, destinations, listings] = await Promise.all([
    listPublicPackages(company.id, { ...query, guests: Number(query.guests) || undefined, maxPrice: Number(query.maxPrice) || undefined }),
    prisma.destination.findMany({ where: { companyId: company.id, published: true }, select: { slug: true, name: true }, orderBy: { name: 'asc' }, take: 200 }),
    // Things the store sells that are not trips with dates. They are shown when nobody is filtering for dates or places.
    query.date || query.guests || query.destination || query.category
      ? []
      : prisma.marketplaceListings.findMany({
          where: { companyId: company.id, ...(query.search ? { name: { contains: query.search, mode: 'insensitive' as const } } : {}) },
          select: { id: true, name: true, description: true, finalPrice: true, sellingPrice: true, images: true, status: true, isAvailable: true }, orderBy: { createdAt: 'desc' }, take: 60,
        }),
  ]);
  const pages = Math.max(1, Math.ceil(items.length / PAGE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(text('page') || '1', 10) || 1));
  const experiences: Experience[] = listings.filter((l) => l.isAvailable !== false && !HIDDEN.has(String(l.status))).slice(0, 24).map((l) => {
    const first: any = Array.isArray(l.images) ? l.images[0] : null;
    return { id: l.id, name: l.name, description: l.description || '', price: Number(l.finalPrice ?? l.sellingPrice ?? 0), image: typeof first === 'string' ? first : first?.url || '' };
  });
  return (
    <TripList
      slug={slug} name={company.name} trips={items.slice((page - 1) * PAGE, page * PAGE) as any} experiences={page === 1 ? experiences : []} categories={categories}
      destinations={destinations} currency={company.currency || 'KES'} query={query} page={page} pages={pages} total={items.length}
    />
  );
}
