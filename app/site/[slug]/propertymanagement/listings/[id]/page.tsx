import { notFound } from "next/navigation";
import { Metadata } from "next";
import prisma from "@/server/db/prismadb";
import PropertyDetailsClient from "./PropertyDetailsClient";
import { extractListingId } from "@/lib/ghuba-slug";
import { findCompanyCached } from "@/lib/company-fetcher";

export const revalidate = 60;

interface PageProps {
  params: Promise<{ slug: string; id: string }> | { slug: string; id: string };
}

// 1. Dynamic SEO Metadata
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolved = (params as any) instanceof Promise ? await params : params;
  const realId = extractListingId(resolved.id);
  const company = resolved.slug ? await findCompanyCached(resolved.slug, "lean") : null;
  if (!company) return { title: "Property Not Found" };

  const listing = await prisma.marketplaceListings.findFirst({
    where: { id: realId, companyId: company.id },
    select: { name: true, description: true, images: true },
  });

  if (!listing) return { title: "Property Not Found" };

  // Ensure images are strings suitable for openGraph.images (OGImage | OGImage[])
  const images: string[] = Array.isArray(listing.images)
    ? listing.images.filter((img): img is string => typeof img === "string")
    : [];

  return {
    title: listing.name,
    description: listing.description?.slice(0, 160),
    openGraph: {
      images: images.length ? images : undefined,
    },
  };
}

// 2. Main Page Component
export default async function ListingPage({ params }: PageProps) {
  const resolved = (params as any) instanceof Promise ? await params : params;
  const realId = extractListingId(resolved.id);
  const company = resolved.slug ? await findCompanyCached(resolved.slug, "lean") : null;
  if (!company) return notFound();

  // Fetch with strict tenant isolation
  const listing = await prisma.marketplaceListings.findFirst({
    where: { id: realId, companyId: company.id },
  });

  if (!listing) return notFound();

  // 3. Serialize Data (strip sensitive internal cost fields)
  const serializedListing = {
    ...listing,
    finalPrice: Number(listing.finalPrice || 0),
    sellingPrice: Number(listing.sellingPrice || 0),
    buyingPrice: 0,
    costPrice: 0,
    createdAt: listing.createdAt?.toISOString(),
    updatedAt: listing.updatedAt?.toISOString(),
  };

  return <PropertyDetailsClient data={serializedListing} />;
}