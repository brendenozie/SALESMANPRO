import type { Metadata } from "next";
import Link from "next/link";
import prisma from "@/server/db/prismadb";

export const metadata: Metadata = {
  title: "Download Ghuba for Android | Kenya's Social Commerce & Access Marketplace",
  description:
    "Download the official Ghuba Android app. Discover grants, scholarships & coupons, shop verified Kenyan stores with M-Pesa Escrow, watch commerce Reels, or sell with 10 free slots.",
};

async function getReleaseAndBrand() {
  let release = {
    version: process.env.GHUBA_APP_VERSION || "2.2.0",
    releaseDate: process.env.GHUBA_APP_RELEASE_DATE || "2026-11-25",
    sizeLabel: process.env.GHUBA_APK_ARM64_SIZE || "58.6 MB",
    sha256:
      process.env.GHUBA_APK_ARM64_SHA256 ||
      "6dad619690fac0358be731e41816bee471cfe8a9454e1be109742319ded2575d",
    releaseNotes: [
      "Unified Grants, Scholarships, Coupons & Sponsored Access with My Benefits & Opportunities screens",
      "Updated Ghuba Amber (#F59E0B) brand theme and dynamic Ghuba logo on Home header",
      "Improved Reels media gallery with uncropped framing and multi-image horizontal swipe",
      "Checkout coupon & grant/scholarship award code validation with server-verified pricing breakdown",
      "M-Pesa Escrow STK Push, Paystack, Cash on Delivery, Seller Hub & Rider Mode",
    ],
  };

  try {
    const manifestUrl =
      process.env.GHUBA_APK_MANIFEST_URL ||
      "https://dozi4r4ug9739.cloudfront.net/releases/ghuba/latest.json";
    const res = await fetch(manifestUrl, { next: { revalidate: 300 } });
    if (res.ok) {
      const data = await res.json();
      release = {
        version: data?.version ? String(data.version) : release.version,
        releaseDate: data?.releaseDate ? String(data.releaseDate) : release.releaseDate,
        sizeLabel: data?.arm64SizeLabel ? String(data.arm64SizeLabel) : release.sizeLabel,
        sha256: data?.arm64Sha256 ? String(data.arm64Sha256) : release.sha256,
        releaseNotes: Array.isArray(data?.releaseNotes) && data.releaseNotes.length > 0
          ? data.releaseNotes.map(String)
          : release.releaseNotes,
      };
    }
  } catch {
    // Use fallback manifest cleanly
  }

  let brandLogoUrl: string | null = null;
  try {
    const ghuba = await prisma.company.findFirst({
      where: { OR: [{ slug: "ghuba" }, { domain: "ghuba.shop" }, { domain: "www.ghuba.shop" }] },
      select: { logoUrl: true },
    });
    brandLogoUrl = ghuba?.logoUrl || null;
  } catch {
    // Ignore DB lookup fallback
  }

  return { release, brandLogoUrl };
}

export default async function SiteGhubaDownloadPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { release, brandLogoUrl } = await getReleaseAndBrand();
  const basePrefix = slug ? `/site/${slug}/ghuba` : "/ghuba";

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <section className="mx-auto max-w-4xl px-5 py-14">
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm md:p-12">
          <div className="flex flex-wrap items-center gap-4">
            {brandLogoUrl ? (
              <img
                src={brandLogoUrl}
                alt="Ghuba Logo"
                className="h-12 w-auto max-w-[140px] object-contain"
              />
            ) : (
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F59E0B] text-2xl font-extrabold text-slate-950">
                G
              </span>
            )}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Official Android App · v{release.version}
              </p>
              <h1 className="text-2xl font-black tracking-tight md:text-3xl">
                Download Ghuba for Android
              </h1>
            </div>
          </div>

          <p className="mt-4 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            Shop verified Kenyan merchants with M-Pesa Escrow protection, unlock Grants,
            Scholarships &amp; Coupons, swipe through multi-image Commerce Reels, manage your
            store with 10 free listing slots, or deliver as a Ghuba Rider.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a
              href="/api/ghuba/download/latest?redirect=1"
              className="inline-flex items-center justify-center rounded-xl bg-[#F59E0B] px-7 py-3.5 text-sm font-black text-slate-950 shadow-sm transition hover:bg-amber-400"
            >
              Download Ghuba APK (v{release.version} · {release.sizeLabel})
            </a>
            <a
              href="/api/ghuba/download/latest?redirect=1&arch=universal"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-3.5 text-xs font-bold text-slate-700 dark:text-slate-200 transition hover:border-amber-500"
            >
              Universal 32/64-bit APK
            </a>
          </div>

          <div className="mt-5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 space-y-1">
            <div>
              <strong>Release Date:</strong> {release.releaseDate} ·{" "}
              <strong>Android:</strong> 7.0+ (API 24) ·{" "}
              <strong>Size:</strong> {release.sizeLabel}
            </div>
            <div className="break-all font-mono text-[11px] text-slate-500 dark:text-slate-400">
              SHA-256: {release.sha256}
            </div>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
              <h2 className="text-base font-bold">How to Install</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-300">
                <li>Tap <strong>Download Ghuba APK</strong> above and wait for the download to finish.</li>
                <li>Open the downloaded file from your browser bar or <strong>Files → Downloads</strong>.</li>
                <li>If prompted, allow installation from your browser in Settings.</li>
                <li>Tap <strong>Install</strong>, open <strong>Ghuba</strong>, and start browsing right away.</li>
              </ol>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
              <h2 className="text-base font-bold">What&apos;s New in v{release.version}</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-300">
                {release.releaseNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-8 border-t border-slate-200 dark:border-slate-800 pt-6">
            <div className="flex flex-wrap gap-5 text-xs">
              <Link href={`${basePrefix}/opportunities`} className="font-bold text-amber-600 dark:text-amber-400 hover:underline">
                Grants &amp; Scholarships →
              </Link>
              <Link href={`${basePrefix}/my-benefits`} className="font-bold text-amber-600 dark:text-amber-400 hover:underline">
                My Benefits &amp; Access →
              </Link>
              <Link href={`${basePrefix}/productlist`} className="font-semibold text-slate-700 dark:text-slate-300 hover:underline">
                Browse Ghuba on Web →
              </Link>
              <Link href={`${basePrefix}/seller`} className="font-semibold text-slate-700 dark:text-slate-300 hover:underline">
                Seller Portal →
              </Link>
              <Link href={`${basePrefix}/rider/join`} className="font-semibold text-slate-700 dark:text-slate-300 hover:underline">
                Become a Rider →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
