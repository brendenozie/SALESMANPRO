import { notFound } from "next/navigation";
import { Metadata } from "next";
import { SEOService } from "@/lib/seo";
import { extractListingId } from "@/lib/ghuba-slug";
import { findCompanyCached } from "@/lib/company-fetcher";
import { findPublicVehicle, findSimilarVehicles } from "@/lib/automotive/publicVehicles";
import VehicleView from "@/components/site/automotive/VehicleView";
import type { FormKind } from "@/components/site/automotive/forms";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string; slug: string }>;
  searchParams: Promise<{ form?: string }>;
}
const FORMS: Record<string, FormKind> = { reserve: "RESERVE", "test-drive": "TEST_DRIVE", quote: "QUOTE", ask: "ENQUIRY" };

async function load(params: PageProps["params"]) {
  const { slug, id } = await params;
  const company = slug ? await findCompanyCached(slug, "lean") : null;
  const vehicle = company ? await findPublicVehicle(company.id, extractListingId(id)) : null;
  if (!company || !vehicle) return null;
  const path = `/automotive/listings/${id}`;
  const seo = SEOService.generate({
    siteType: "TENANT_STORE",
    pageType: "VEHICLE",
    tenant: { id: company.id, slug: company.slug || slug, domain: company.domain, name: company.name },
    entity: vehicle,
    currentPath: path,
    breadcrumbs: [{ name: "Home", url: "/" }, { name: "Vehicles", url: "/automotive/listings" }, { name: vehicle.name, url: path }],
  });
  return { company, vehicle, seo };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return (await load(params))?.seo.metadata || { title: "Vehicle not found" };
}

export default async function VehiclePage({ params, searchParams }: PageProps) {
  const found = await load(params);
  if (!found) return notFound();
  const { company, vehicle, seo } = found;
  const similar = await findSimilarVehicles(company.id, vehicle);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(seo.jsonLd).replace(/</g, "\\u003c") }} />
      <VehicleView key={vehicle.id} vehicle={JSON.parse(JSON.stringify(vehicle))} similar={JSON.parse(JSON.stringify(similar))} startWith={FORMS[(await searchParams).form || ""] || null} />
    </>
  );
}
