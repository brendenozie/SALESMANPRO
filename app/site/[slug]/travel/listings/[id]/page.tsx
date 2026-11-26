import { notFound } from "next/navigation";
import { Metadata } from "next";
import prisma from "@/server/db/prismadb";
import TravelDestinationView from "./PropertyDetailsClient";
import { extractListingId } from "@/lib/ghuba-slug";

export const revalidate = 60;

interface PageProps {
  params: Promise<{ slug: string; id: string }> | { slug: string; id: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolved = (params as any) instanceof Promise ? await params : params;
  const realId = extractListingId(resolved.id);

  const company = await prisma.company.findUnique({
    where: { slug: resolved.slug },
    select: { id: true },
  });
  if (!company) return { title: "Experience Not Found" };

  const tourPkg = await prisma.tourPackage.findFirst({
    where: { id: realId, companyId: company.id },
    select: { name: true, description: true, imageUrl: true, images: true },
  });

  if (tourPkg) {
    const firstImg = tourPkg.imageUrl || tourPkg.images?.[0];
    return {
      title: `${tourPkg.name} | Travel Package`,
      description: tourPkg.description?.slice(0, 160) || "Explore this curated travel package.",
      openGraph: {
        title: tourPkg.name,
        description: tourPkg.description?.slice(0, 160),
        images: firstImg ? [{ url: firstImg }] : undefined,
      },
    };
  }

  const listing = await prisma.marketplaceListings.findFirst({
    where: { id: realId, companyId: company.id },
    select: { name: true, description: true, images: true },
  });

  if (!listing) return { title: "Experience Not Found" };

  const images: string[] = Array.isArray(listing.images)
    ? listing.images
      .map((img: any) => (typeof img === "string" ? img : img?.url))
      .filter((src): src is string => typeof src === "string")
    : [];

  return {
    title: `${listing.name} | Premium Experience`,
    description: listing.description?.slice(0, 160) || "Explore this exclusive travel experience.",
    openGraph: {
      title: listing.name,
      description: listing.description?.slice(0, 160),
      images: images.length ? [{ url: images[0] }] : undefined,
    },
  };
}

export default async function ListingPage({ params }: PageProps) {
  const resolved = (params as any) instanceof Promise ? await params : params;
  const realId = extractListingId(resolved.id);

  const company = await prisma.company.findUnique({
    where: { slug: resolved.slug },
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      contactPhone: true,
      contactEmail: true,
      address: true,
      currency: true,
      themeSettings: true,
    },
  });

  if (!company) return notFound();

  const now = new Date();
  const tourPackage = await prisma.tourPackage.findFirst({
    where: {
      id: realId,
      companyId: company.id,
    },
    include: {
      destinations: true,
      departures: {
        where: { departureDate: { gte: now }, status: { in: ["OPEN", "FULL"] } },
        orderBy: { departureDate: "asc" },
      },
    },
  });

  if (tourPackage) {
    const serializedPkg = {
      ...tourPackage,
      finalPrice: tourPackage.price,
      sellingPrice: tourPackage.price,
      images:
        tourPackage.images && tourPackage.images.length > 0
          ? tourPackage.images
          : tourPackage.imageUrl
            ? [tourPackage.imageUrl]
            : [],
      departures: tourPackage.departures.map((d) => ({
        ...d,
        departureDate: d.departureDate.toISOString(),
        returnDate: d.returnDate ? d.returnDate.toISOString() : null,
        cutoffDate: d.cutoffDate ? d.cutoffDate.toISOString() : null,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
        remainingSeats: Math.max(0, d.totalCapacity - d.bookedSeats),
      })),
      createdAt: tourPackage.createdAt.toISOString(),
      updatedAt: tourPackage.updatedAt.toISOString(),
    };

    return (
      <TravelDestinationView
        product={serializedPkg as any}
        tourPackage={serializedPkg}
        company={{ company }}
      />
    );
  }

  const listing = await prisma.marketplaceListings.findFirst({
    where: {
      id: realId,
      companyId: company.id,
    },
  });

  if (!listing) return notFound();

  const { buyingPrice: _bp, costPrice: _cp, ...safeListing } = listing as any;
  const serializedListing = {
    ...safeListing,
    finalPrice: Number(listing.finalPrice || 0),
    sellingPrice: Number(listing.sellingPrice || 0),
    quantity: listing.quantity ? String(listing.quantity) : "0",
    createdAt: listing.createdAt instanceof Date ? listing.createdAt.toISOString() : null,
    updatedAt: listing.updatedAt instanceof Date ? listing.updatedAt.toISOString() : null,
  };

  return <TravelDestinationView product={serializedListing as any} company={{ company }} />;
}
