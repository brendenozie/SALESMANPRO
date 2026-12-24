import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getRealEstateDashboardData } from "@/lib/multi-vertical-dashboard-service";
import prisma from "@/server/db/prismadb";
import PropertyMapView from "@/components/site/PropertyMapView";
import {
  ChartBarIcon,
  BuildingOfficeIcon,
  CurrencyDollarIcon,
  KeyIcon,
  ArrowLeftIcon,
  DocumentTextIcon,
  MapPinIcon,
} from "@heroicons/react/24/outline";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PropertiesReportsPage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-rose-500 font-sans">Company not found</div>;
  }
  await requireAdminPage(company, "properties-reports");

  const [data, mapListingsRaw] = await Promise.all([
    getRealEstateDashboardData(company.id, (session?.user as any)?.id),
    prisma.marketplaceListings
      .findMany({
        where: { companyId: company.id },
        select: {
          id: true,
          name: true,
          locationName: true,
          latitude: true,
          longitude: true,
          finalPrice: true,
          sellingPrice: true,
          type: true,
        },
        orderBy: { createdAt: "desc" },
        take: 250,
      })
      .catch(() => []),
  ]);
  const { metrics, currency, categoryDistribution, locationDistribution, salesData, acquisitionData, topProperties } = data;
  const mapListings = mapListingsRaw.map((item) => ({
    id: item.id,
    name: item.name,
    locationName: item.locationName || undefined,
    latitude: item.latitude,
    longitude: item.longitude,
    finalPrice: item.finalPrice ?? undefined,
    sellingPrice: item.sellingPrice,
    currency,
    listingTransactionType: item.type || undefined,
  }));

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100 font-sans">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold flex items-center gap-3 text-slate-900 dark:text-white">
              <ChartBarIcon className="w-8 h-8 text-teal-600 dark:text-teal-400" />
              Real Estate Financial &amp; Portfolio Reports
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Verified database metrics separating closed property sales, invoiced payments, and recurring rental roll.
            </p>
          </div>
          <Link
            href={`/admin/${slug}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <ArrowLeftIcon className="w-4 h-4" /> Back to Dashboard
          </Link>
        </div>

        {/* Separated Financial Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Closed Sales (MTD)
              </span>
              <CurrencyDollarIcon className="w-5 h-5 text-teal-500" />
            </div>
            <p className="text-2xl font-extrabold mt-2 text-slate-900 dark:text-white">
              {currency} {(metrics.closedSalesThisMonth ?? 0).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              All-time: {currency} {(metrics.totalClosedSalesVolume ?? 0).toLocaleString()} ({metrics.closedDealsCount ?? 0} deals)
            </p>
          </div>

          <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Paid Invoices (MTD)
              </span>
              <DocumentTextIcon className="w-5 h-5 text-emerald-500" />
            </div>
            <p className="text-2xl font-extrabold mt-2 text-slate-900 dark:text-white">
              {currency} {(metrics.revenueThisMonth ?? 0).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Actual settled invoices this calendar month
            </p>
          </div>

          <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Monthly Rent Roll
              </span>
              <KeyIcon className="w-5 h-5 text-sky-500" />
            </div>
            <p className="text-2xl font-extrabold mt-2 text-slate-900 dark:text-white">
              {currency} {(metrics.monthlyExpectedRent ?? 0).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {metrics.activeLeasesCount ?? 0} active leases • {metrics.expiringLeasesCount ?? 0} expiring in 30d
            </p>
          </div>

          <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pending Offer Pipeline
              </span>
              <BuildingOfficeIcon className="w-5 h-5 text-amber-500" />
            </div>
            <p className="text-2xl font-extrabold mt-2 text-slate-900 dark:text-white">
              {currency} {(metrics.pendingOfferValue ?? 0).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {metrics.pendingOffersCount ?? 0} pending • {metrics.acceptedOffersCount ?? 0} accepted
            </p>
          </div>
        </div>

        {/* Pipeline & Inventory Breakdown Tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">6-Month Closed Sales Volume</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {salesData.map((m) => (
                <div key={m.name} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{m.name}</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {currency} {m.value.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Acquisition &amp; Conversion Funnel</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {acquisitionData.map((stage) => (
                <div key={stage.name} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{stage.name}</span>
                  <span className="font-bold text-teal-600 dark:text-teal-400">{stage.value.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Inventory by Category</h2>
            {categoryDistribution.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {categoryDistribution.map((cat) => (
                  <div key={cat.name} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{cat.name}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{cat.value} listings</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">No categories recorded yet.</p>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Inventory by Location</h2>
            {locationDistribution.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {locationDistribution.map((loc) => (
                  <div key={loc.name} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{loc.name}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{loc.value} listings</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">No locations recorded yet.</p>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <MapPinIcon className="w-5 h-5 text-teal-500" /> Portfolio Location Map
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Interactive geographic distribution of your listed properties with GPS coordinates.
              </p>
            </div>
            <Link
              href={`/admin/${slug}/properties`}
              className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
            >
              Manage Properties →
            </Link>
          </div>
          <PropertyMapView listings={mapListings} basePath="realestate" slug={slug} />
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Top Performing Properties by Views</h2>
          {topProperties.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4">Property</th>
                    <th className="py-2 pr-4">Location</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4">Price</th>
                    <th className="py-2 text-right">Views</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topProperties.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-white">{p.name}</td>
                      <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">{p.location}</td>
                      <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">{p.type}</td>
                      <td className="py-2.5 pr-4 text-slate-800 dark:text-slate-200">
                        {currency} {p.price.toLocaleString()}
                      </td>
                      <td className="py-2.5 text-right font-bold text-teal-600 dark:text-teal-400">
                        {p.views.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">No property view data recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
