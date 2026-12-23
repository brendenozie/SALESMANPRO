import prisma from "@/server/db/prismadb";
import { notFound } from "next/navigation";
import ListingsClient from "./ListingsClient";
import HeroSection from "./HeroSection";
import { findCompanyCached } from "@/lib/company-fetcher";
import { PAGE_SIZE, searchProperties } from "@/lib/properties/publicSearch";

interface ListingsPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ListingsPage({ params, searchParams }: ListingsPageProps) {
  const { slug } = await params;
  const company = await findCompanyCached(slug, "lean");
  if (!company) notFound();

  const query = Object.fromEntries(
    Object.entries(await searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );
  const [categories, companyLocations, found] = await Promise.all([
    prisma.storeCategory.findMany({ where: { companyId: company.id, visible: true }, orderBy: { sortOrder: "asc" } }),
    prisma.companyLocation.findMany({ where: { companyId: company.id }, include: { location: { select: { id: true, name: true, slug: true } } } }),
    searchProperties(company.id, query),
  ]);
  const locations = companyLocations.map((row) => row.location).filter((location) => Boolean(location?.name));

  return (
    <main className="w-full min-h-screen bg-gray-50 dark:bg-gray-900">
      <HeroSection store={company as any} categories={JSON.parse(JSON.stringify(categories))} initialLocations={locations} slug={slug} />
      <div id="listings-section" className="scroll-mt-20">
        <ListingsClient
          companyId={company.id}
          initialListings={JSON.parse(JSON.stringify(found.items))}
          totalCount={found.total}
          pageSize={PAGE_SIZE}
          currentPage={found.page}
        />
      </div>
    </main>
  );
}
