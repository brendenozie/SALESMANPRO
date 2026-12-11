import prisma from "@/server/db/prismadb";
import Link from "next/link";
import { listStorePackages } from "@/lib/packages/packageService";
import {
  CubeIcon,
  ArrowRightIcon,
  SparklesIcon,
  TicketIcon,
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
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-8 space-y-2">
          <h1 className="text-lg font-extrabold">Store not found</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            The storefront you are looking for does not exist or is unavailable.
          </p>
        </div>
      </div>
    );
  }

  const packages = await listStorePackages(company.id, { publishedOnly: true });
  const currency = company.currency || "KES";

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 py-8 sm:py-12 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/25 text-[11px] font-extrabold uppercase tracking-wider">
                <SparklesIcon className="w-3.5 h-3.5" />
                <span>{company.name}</span>
              </span>
              <span className="text-xs font-mono font-bold text-zinc-400 dark:text-zinc-500">
                {packages.length}{" "}
                {packages.length === 1 ? "package" : "packages"}
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
              Packages &amp; Bundles
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-2xl">
              Explore curated bundles, recurring plans, prepaid session packs,
              and tiered offers tailored for easy redemption.
            </p>
          </div>

          <Link
            href={`/site/${slug}/my-packages`}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100 transition self-start md:self-auto shrink-0"
          >
            <TicketIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>My Purchased Packages</span>
          </Link>
        </div>

        {/* Empty State */}
        {packages.length === 0 ? (
          <div className="p-14 sm:p-20 text-center bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800">
            <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto mb-3">
              <CubeIcon className="w-6 h-6" />
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
              No packages published yet
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
              Check back soon for curated bundles, session packs, and special
              offers from {company.name}.
            </p>
          </div>
        ) : (
          /* Package Cards Grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {packages.map((pkg) => {
              const hasTiers =
                pkg.packageType === "TIERED_PACKAGE" &&
                Array.isArray(pkg.tiers) &&
                pkg.tiers.length > 0;

              const displayPrice = hasTiers
                ? Math.min(...pkg.tiers.map((t: any) => Number(t.price || 0)))
                : Number(pkg.basePrice || 0);

              const pkgCurrency = pkg.currency || currency;
              const typeLabel = String(pkg.packageType || "PACKAGE").replace(
                /_/g,
                " "
              );

              return (
                <Link
                  key={pkg.id}
                  href={`/site/${slug}/packages/${pkg.slug || pkg.id}`}
                  className="group bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/60 overflow-hidden transition flex flex-col justify-between"
                >
                  <div>
                    {/* Media Banner */}
                    <div className="aspect-[16/10] bg-zinc-100 dark:bg-zinc-950 border-b border-zinc-200/80 dark:border-zinc-800/80 relative overflow-hidden">
                      {pkg.images?.[0] ? (
                        <img
                          src={pkg.images[0]}
                          alt={pkg.name}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-indigo-50/70 dark:bg-indigo-500/5 text-indigo-600 dark:text-indigo-400">
                          <CubeIcon className="w-11 h-11 stroke-[1.6]" />
                        </div>
                      )}

                      <div className="absolute top-3 left-3 flex items-center gap-1.5">
                        <span className="px-2.5 py-1 rounded-lg bg-white/95 dark:bg-zinc-950/90 text-zinc-900 dark:text-zinc-100 border border-zinc-200/80 dark:border-zinc-800 text-[10px] font-extrabold uppercase tracking-wider">
                          {typeLabel}
                        </span>
                        {hasTiers && pkg.tiers.length > 1 && (
                          <span className="px-2 py-1 rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white dark:text-zinc-950 text-[10px] font-extrabold">
                            {pkg.tiers.length} Tiers
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-5 sm:p-6">
                      <h2 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
                        {pkg.name}
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">
                        {pkg.shortDescription || pkg.description}
                      </p>

                      <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-baseline gap-1.5">
                        {hasTiers && pkg.tiers.length > 1 && (
                          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                            From
                          </span>
                        )}
                        <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white">
                          {pkgCurrency} {displayPrice.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Footer */}
                  <div className="px-5 sm:px-6 py-3.5 bg-zinc-50/80 dark:bg-zinc-950/50 border-t border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between text-xs sm:text-sm font-bold text-indigo-600 dark:text-indigo-400">
                    <span>View &amp; Configure</span>
                    <ArrowRightIcon className="w-4 h-4 stroke-[2.2] group-hover:translate-x-1 transition" />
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