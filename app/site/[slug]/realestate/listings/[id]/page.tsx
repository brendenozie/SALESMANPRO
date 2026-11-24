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

// 1. Optimized SEO Metadata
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

  return {
    title: `${listing.name} | Real Estate`,
    description: listing.description?.slice(0, 160),
    openGraph: {
      title: listing.name,
      description: listing.description || "",
      images: Array.isArray(listing.images)
        ? listing.images
          .filter(
            (img): img is string | { url: string } =>
              typeof img === "string" ||
              (typeof img === "object" &&
                img !== null &&
                "url" in img &&
                typeof (img as { url?: unknown }).url === "string")
          )
          .map((img) => (typeof img === "string" ? { url: img } : { url: img.url }))
        : [],
    },
  };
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

  // 3. Robust Serialization (strip sensitive internal cost fields)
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

    // Pass arrays directly (Next.js serializes simple arrays/objects automatically)
    bedrooms: listing.bedrooms || [],
    studios: listing.studios || [],
    amenities: listing.amenities || [],
    images: listing.images || [],

    // Ensure nested objects are handled
    location: listing.location && typeof listing.location === 'object'
      ? {
        ...(listing.location as Record<string, unknown>),
        // If location has its own dates, serialize them too
        createdAt:
          typeof (listing.location as { createdAt?: unknown }).createdAt === 'object'
            ? ((listing.location as { createdAt?: Date }).createdAt?.toISOString() ?? null)
            : (listing.location as { createdAt?: unknown }).createdAt,
      }
      : null,
  };

  return <PropertyDetailsClient data={serializedListing} />;
}