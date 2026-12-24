import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import prisma from '@/server/db/prismadb';
import { extractListingId } from '@/lib/ghuba-slug';
import { getPublicPackage } from '@/lib/travel/publicTravel';
import TripView, { type TripDetails } from './TripView';

export const dynamic = 'force-dynamic';

interface PageProps { params: Promise<{ slug: string; id: string }> }

/** A live package, or something else the store sells. Drafts and archived ones are not found. */
async function load(slug: string, id: string) {
  const company = await prisma.company.findUnique({ where: { slug }, select: { id: true, currency: true, contactPhone: true } });
  if (!company) return null;
  const pkg = await getPublicPackage(company.id, id);
  if (pkg) return { company, pkg, trip: { id: pkg.id, name: pkg.name, description: pkg.description, images: pkg.images, price: pkg.price, currency: pkg.currency || company.currency || 'KES' } as TripDetails };
  const listingId = extractListingId(id);
  if (!/^[0-9a-f]{24}$/i.test(listingId)) return null;
  const listing = await prisma.marketplaceListings.findFirst({
    where: { id: listingId, companyId: company.id },
    select: { id: true, name: true, description: true, images: true, finalPrice: true, sellingPrice: true, status: true },
  });
  if (!listing || ['DRAFT', 'Draft', 'INACTIVE', 'REJECTED'].includes(String(listing.status))) return null;
  const images = (Array.isArray(listing.images) ? listing.images : []).map((i: any) => (typeof i === 'string' ? i : i?.url)).filter(Boolean) as string[];
  return { company, pkg: null, trip: { id: listing.id, name: listing.name, description: listing.description || '', images, price: Number(listing.finalPrice ?? listing.sellingPrice ?? 0), currency: company.currency || 'KES' } as TripDetails };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, id } = await params;
  const found = await load(slug, id);
  if (!found) return { title: 'Trip not found' };
  const description = found.trip.description.slice(0, 160);
  return { title: found.trip.name, description, openGraph: { title: found.trip.name, description, images: found.trip.images[0] ? [{ url: found.trip.images[0] }] : undefined } };
}

export default async function TripPage({ params }: PageProps) {
  const { slug, id } = await params;
  const found = await load(slug, id);
  if (!found) notFound();
  return <TripView slug={slug} trip={found.trip} pkg={(found.pkg as any) || undefined} contactPhone={found.company.contactPhone} />;
}
