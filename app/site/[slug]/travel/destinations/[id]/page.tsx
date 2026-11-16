import React from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import prisma from "@/server/db/prismadb";
import NewsletterSection from "@/components/site/NewsletterSection/NewsletterSection";
import { MapPinIcon, SunIcon, SparklesIcon, ClockIcon } from "@heroicons/react/24/outline";

export const revalidate = 60;

interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

export default async function DestinationDetailPage({ params }: PageProps) {
  const { slug, id } = await params;

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true, name: true, slug: true, currency: true },
  });
  if (!company) notFound();

  const isObjectId = /^[0-9a-fA-F]{24}$/.test(id);
  const destination = await prisma.destination.findFirst({
    where: {
      companyId: company.id,
      published: true,
      OR: [...(isObjectId ? [{ id }] : []), { slug: id }],
    },
    include: { location: true },
  });

  if (!destination) notFound();

  const packages = await prisma.tourPackage.findMany({
    where: {
      companyId: company.id,
      status: { in: ["ACTIVE", "FEATURED"] },
      OR: [
        ...(destination.tourPackageId ? [{ id: destination.tourPackageId }] : []),
        { destinationIds: { has: destination.id } },
        { destinations: { some: { id: destination.id } } },
      ],
    },
    orderBy: { createdAt: "desc" },
  });

  const heroImage =
    destination.bannerImage ||
    destination.images?.[0] ||
    "https://images.unsplash.com/photo-1516426122078-c23e76319801?q=80&w=1600";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Hero Banner */}
      <section className="relative h-[55vh] w-full overflow-hidden">
        <img src={heroImage} alt={destination.name} className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/30 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-end max-w-7xl mx-auto px-6 pb-12 text-white">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-widest mb-2">
            <MapPinIcon className="w-4 h-4" />
            <span>
              {destination.country} • {destination.continent}
            </span>
          </div>
          <h1 className="text-4xl md:text-6xl font-black tracking-tight">{destination.name}</h1>
          <p className="mt-3 max-w-2xl text-base md:text-lg text-slate-200">{destination.description}</p>
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-6 py-14 space-y-14">
        {/* Overview & Highlights */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          <div className="lg:col-span-2 space-y-6">
            <h2 className="text-2xl font-bold">About {destination.name}</h2>
            <p className="text-slate-600 leading-relaxed whitespace-pre-line">
              {destination.longDescription || destination.description}
            </p>

            {destination.images && destination.images.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 pt-4">
                {destination.images.map((img, i) => (
                  <img
                    key={i}
                    src={img}
                    alt={`${destination.name} ${i + 1}`}
                    className="h-44 w-full object-cover rounded-2xl shadow-sm"
                  />
                ))}
              </div>
            )}
          </div>

          <aside className="space-y-6">
            {destination.bestTimeToVisit && (
              <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-sm space-y-2">
                <div className="flex items-center gap-2 text-amber-600 font-bold text-sm">
                  <SunIcon className="w-5 h-5" />
                  <span>Best Time to Visit</span>
                </div>
                <p className="text-slate-700 text-sm">{destination.bestTimeToVisit}</p>
              </div>
            )}

            {destination.activities && destination.activities.length > 0 && (
              <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center gap-2 text-indigo-600 font-bold text-sm">
                  <SparklesIcon className="w-5 h-5" />
                  <span>Popular Activities</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {destination.activities.map((act, i) => (
                    <span
                      key={i}
                      className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold"
                    >
                      {act}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>

        {/* Linked Tour Packages */}
        <section className="space-y-6">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-2xl md:text-3xl font-black">Tour Packages in {destination.name}</h2>
              <p className="text-sm text-slate-500 mt-1">
                Book curated experiences with real-time departure availability.
              </p>
            </div>
            <Link href="/travel/listings" className="text-sm font-bold text-indigo-600 hover:underline">
              View All Tours
            </Link>
          </div>

          {packages.length === 0 ? (
            <div className="p-10 bg-white rounded-2xl border border-dashed border-slate-300 text-center text-slate-500">
              No tour packages are currently published for this destination.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {packages.map((pkg) => (
                <Link
                  key={pkg.id}
                  href={`/travel/listings/${pkg.id}`}
                  className="group bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-xl transition-all flex flex-col"
                >
                  <div className="relative h-52 w-full overflow-hidden bg-slate-200">
                    <img
                      src={pkg.imageUrl}
                      alt={pkg.name}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <h3 className="text-lg font-bold group-hover:text-indigo-600 transition-colors">
                        {pkg.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{pkg.description}</p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-sm">
                      <span className="inline-flex items-center gap-1 text-slate-500 text-xs font-medium">
                        <ClockIcon className="w-4 h-4" />
                        {pkg.duration}
                      </span>
                      <span className="font-black text-slate-900">
                        {pkg.currency || company.currency || "KES"} {pkg.price.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>

      <NewsletterSection />
    </div>
  );
}
