import prisma from "@/server/db/prismadb";
import Link from "next/link";
import { listStorePackages } from "@/lib/packages/packageService";
import {
  CubeIcon as PackageIcon,
  ArrowRightIcon as ArrowRight,
  SparklesIcon as Sparkles,
} from "@heroicons/react/24/outline";

export default async function StorePackagesListingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true, name: true, slug: true, currency: true },
  });

  if (!company) {
    return <div className="p-12 text-center">Store not found.</div>;
  }

  const packages = await listStorePackages(company.id, { publishedOnly: true });
  const currency = company.currency || "KES";

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-10 px-4 md:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <Sparkles className="w-4 h-4" /> {company.name}
            </span>
            <h1 className="text-3xl md:text-4xl font-extrabold mt-1">Packages &amp; Bundles</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-1">
              Explore curated bundles, service plans, prepaid session packs, and tiered offers.
            </p>
          </div>
          <Link
            href={`/site/${slug}/my-packages`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            My Purchased Packages
          </Link>
        </div>

        {packages.length === 0 ? (
          <div className="p-16 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
            <PackageIcon className="w-12 h-12 mx-auto text-slate-400 mb-3" />
            <h2 className="text-lg font-bold">No packages published yet</h2>
            <p className="text-sm text-slate-500 mt-1">Check back soon for curated bundles and plans.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {packages.map((pkg) => {
              const displayPrice =
                pkg.packageType === "TIERED_PACKAGE" && pkg.tiers.length > 0
                  ? Math.min(...pkg.tiers.map((t) => t.price))
                  : pkg.basePrice;
              return (
                <Link
                  key={pkg.id}
                  href={`/site/${slug}/packages/${pkg.slug || pkg.id}`}
                  className="group bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm hover:shadow-xl transition flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[16/9] bg-gradient-to-br from-indigo-600 to-purple-700 relative overflow-hidden">
                      {pkg.images?.[0] ? (
                        <img
                          src={pkg.images[0]}
                          alt={pkg.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white/80">
                          <PackageIcon className="w-12 h-12" />
                        </div>
                      )}
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur text-white text-[11px] font-semibold">
                        {pkg.packageType.replace(/_/g, " ")}
                      </span>
                    </div>
                    <div className="p-5">
                      <h2 className="text-xl font-bold group-hover:text-indigo-600 transition">{pkg.name}</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2">
                        {pkg.shortDescription || pkg.description}
                      </p>
                      <div className="mt-4 flex items-baseline gap-2">
                        {pkg.packageType === "TIERED_PACKAGE" && pkg.tiers.length > 1 && (
                          <span className="text-xs text-slate-400">From</span>
                        )}
                        <span className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
                          {pkg.currency || currency} {Number(displayPrice).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                    <span>View &amp; Configure</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
