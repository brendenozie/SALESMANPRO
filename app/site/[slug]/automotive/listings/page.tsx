import { notFound } from "next/navigation";
import type { Metadata } from "next";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getVehicleFacets, searchVehicles } from "@/lib/automotive/publicVehicles";
import VehicleList from "@/components/site/automotive/VehicleList";
import { PAGE, WIDTH } from "@/components/site/automotive/ui";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const company = await findCompanyCached((await params).slug, "lean");
  return { title: company ? `Vehicles at ${company.name}` : "Vehicles" };
}

export default async function VehiclesPage({ params, searchParams }: PageProps) {
  const company = await findCompanyCached((await params).slug, "lean");
  if (!company) notFound();
  const query = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  // The header search sends "query"; older links send "q".
  query.search ||= query.query || query.q;
  delete query.query;
  delete query.q;
  const [result, facets, category] = await Promise.all([
    searchVehicles(company.id, query),
    getVehicleFacets(company.id),
    isValidObjectId(query.category as string) ? prisma.productCategory.findUnique({ where: { id: query.category }, select: { name: true } }) : null,
  ]);
  return (
    <div className={PAGE}>
      <div className={`${WIDTH} py-10`}>
        <h1 className="mb-8 text-3xl font-extrabold tracking-tight sm:text-4xl">{query.transactionType === "RENT" ? "Vehicles for rent" : "Our vehicles"}</h1>
        <VehicleList {...JSON.parse(JSON.stringify(result))} query={query} facets={facets} categoryName={category?.name} />
      </div>
    </div>
  );
}
