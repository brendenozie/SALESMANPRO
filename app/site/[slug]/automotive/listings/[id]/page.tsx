import { notFound } from "next/navigation";
import { Metadata } from "next";
import prisma from "@/server/db/prismadb";
import AutoDetailsClient from "./AutoDetailsClient";
import { SEOService } from "@/lib/seo";
import { extractListingId } from "@/lib/ghuba-slug";
import { findCompanyCached } from "@/lib/company-fetcher";

export const revalidate = 60;

interface PageProps {
  params: Promise<{ id: string; slug: string }> | { id: string; slug: string };
}

// 1. Optimized SEO Metadata
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolved = (params as any) instanceof Promise ? await params : params;
  const realId = extractListingId(resolved.id);
  const company = resolved.slug ? await findCompanyCached(resolved.slug, "lean") : null;
  if (!company) return { title: "Vehicle Not Found | Auto Deals" };

  const listing = await prisma.marketplaceListings.findFirst({
    where: { id: realId, companyId: company.id },
    select: {
      id: true,
      name: true,
      description: true,
      make: true,
      model: true,
      finalPrice: true,
      sellingPrice: true,
      images: true,
      transmission: true,
      fuelType: true,
      mileage: true,
    },
  });

  if (!listing) return { title: "Vehicle Not Found | Auto Deals" };

  const seoResult = SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "VEHICLE",
    tenant: {
      id: company.id,
      slug: company.slug || resolved.slug,
      domain: company.domain,
      name: company.name,
    },
    entity: listing,
    currentPath: `/automotive/listings/${resolved.id}`,
    breadcrumbs: [
      { name: "Home", url: "/" },
      { name: "Autos", url: "/automotive" },
      { name: listing.name, url: `/automotive/listings/${resolved.id}` },
    ],
  });

  return seoResult.metadata;
}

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

  const seoResult = SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "VEHICLE",
    tenant: {
      id: company.id,
      slug: company.slug || resolved.slug,
      domain: company.domain,
      name: company.name,
    },
    entity: listing,
    currentPath: `/automotive/listings/${resolved.id}`,
    breadcrumbs: [
      { name: "Home", url: "/" },
      { name: "Autos", url: "/automotive" },
      { name: listing.name, url: `/automotive/listings/${resolved.id}` },
    ],
  });

  // 3. Robust Serialization (strip internal cost fields)
  const serializedListing = {
    ...listing,
    createdAt: listing.createdAt?.toISOString(),
    updatedAt: listing.updatedAt?.toISOString(),
    finalPrice: Number(listing.finalPrice || 0),
    sellingPrice: Number(listing.sellingPrice || 0),
    buyingPrice: 0,
    costPrice: 0,
    quantity: Number(listing.quantity || 0),
    discount: Number(listing.discount || 0),
    images: listing.images || [],
    location: listing.location && typeof listing.location === "object"
      ? {
        ...(listing.location as Record<string, unknown>),
        createdAt:
          typeof (listing.location as { createdAt?: unknown }).createdAt === "object"
            ? ((listing.location as { createdAt?: Date }).createdAt?.toISOString() ?? null)
            : (listing.location as { createdAt?: unknown }).createdAt,
      }
      : null,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(seoResult.jsonLd) }}
      />
      <AutoDetailsClient data={serializedListing} />
    </>
  );
}