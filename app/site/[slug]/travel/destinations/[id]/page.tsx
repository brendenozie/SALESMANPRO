import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import prisma from '@/server/db/prismadb';
import { listPublicPackages } from '@/lib/travel/publicTravel';
import DestinationView from './DestinationView';

export const dynamic = 'force-dynamic';
interface PageProps { params: Promise<{ slug: string; id: string }> }

async function load(slug: string, id: string) {
  const company = await prisma.company.findUnique({ where: { slug }, select: { id: true } });
  if (!company) return null;
  const place = await prisma.destination.findFirst({
    where: { companyId: company.id, published: true, OR: [...(/^[0-9a-f]{24}$/i.test(id) ? [{ id }] : []), { slug: id }] },
    select: { id: true, name: true, country: true, description: true, longDescription: true, bannerImage: true, images: true, activities: true, bestTimeToVisit: true },
  });
  return place && { companyId: company.id, place };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, id } = await params;
  const found = await load(slug, id);
  return found ? { title: `${found.place.name}, ${found.place.country}`, description: found.place.description.slice(0, 160) } : { title: 'Destination not found' };
}

export default async function DestinationPage({ params }: PageProps) {
  const { slug, id } = await params;
  const found = await load(slug, id);
  if (!found) notFound();
  const { items } = await listPublicPackages(found.companyId, { destination: found.place.id });
  return <DestinationView slug={slug} place={found.place} trips={items as any} />;
}
