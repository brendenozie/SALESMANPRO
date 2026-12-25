import { notFound } from "next/navigation";
import type { Metadata } from "next";
import PropertyDetailsClient from "./PropertyDetailsClient";
import { extractListingId } from "@/lib/ghuba-slug";
import { findCompanyCached } from "@/lib/company-fetcher";
import { findPublicProperty, findSimilarProperties } from "@/lib/properties/publicSearch";
import { isPropertyOpen } from "@/lib/properties/propertyStatus";
import { publicUnits } from "@/lib/properties/units";

export const revalidate = 60;

interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

async function loadProperty(params: PageProps["params"]) {
  const { slug, id } = await params;
  const company = slug ? await findCompanyCached(slug, "lean") : null;
  const property = company ? await findPublicProperty(company.id, extractListingId(id)) : null;
  return { company, property };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { company, property } = await loadProperty(params);
  if (!property) return { title: "Property Not Found" };
  const images = (property.images as any[]).map((image) => (typeof image === "string" ? image : image?.url)).filter(Boolean);
  return {
    title: `${property.name} | ${company?.name || "Property Management"}`,
    description: property.description?.slice(0, 160),
    openGraph: { title: property.name, description: property.description || "", images: images.map((url: string) => ({ url })) },
    // Sold and rented pages keep working for people with the link, but are not search results.
    ...(isPropertyOpen(property) ? {} : { robots: { index: false } }),
  };
}

export default async function PropertyPage({ params }: PageProps) {
  const { company, property } = await loadProperty(params);
  if (!company || !property) return notFound();
  const [similar, units] = await Promise.all([findSimilarProperties(company.id, property), publicUnits(company.id, property.id)]);
  return <PropertyDetailsClient data={JSON.parse(JSON.stringify(property))} similar={JSON.parse(JSON.stringify(similar))} units={units} />;
}
