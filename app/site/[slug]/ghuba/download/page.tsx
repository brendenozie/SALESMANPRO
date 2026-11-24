import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Download Ghuba for Android | Kenya's Social Commerce Marketplace",
  description:
    "Download the official Ghuba Android app. Shop verified Kenyan stores with M-Pesa Escrow, watch commerce Reels, sell with 10 free slots, or deliver as a rider.",
};

export default async function GhubaDownloadPage() {
  let version = process.env.GHUBA_APP_VERSION || "2.2.0";
  try {
    const manifestUrl =
      process.env.GHUBA_APK_MANIFEST_URL ||
      "https://dozi4r4ug9739.cloudfront.net/releases/ghuba/latest.json";
    const res = await fetch(manifestUrl, { next: { revalidate: 300 } });
    if (res.ok) {
      const data = await res.json();
      if (data?.version) version = String(data.version);
    }
  } catch {
    // Use fallback version cleanly
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <section className="mx-auto max-w-4xl px-5 py-14">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm md:p-12">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-2xl font-extrabold text-white">
              G
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                Official Android App
              </p>
              <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
                Download Ghuba for Android
              </h1>
            </div>
          </div>

          <p className="mt-4 max-w-2xl text-slate-600">
            Shop verified Kenyan merchants with M-Pesa Escrow protection, discover products through
            data-friendly vertical Reels, manage your online store with 10 free listing slots, or
            deliver packages as a Ghuba Rider.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-4">
            <a
              href="/api/ghuba/download/latest?redirect=1"
              className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-7 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
            >
              Download Ghuba for Android (v{version})
            </a>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 p-5">
              <h2 className="text-base font-bold text-slate-900">How to Install</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600">
                <li>Tap <strong>Download Ghuba for Android</strong> above and wait for the download to finish.</li>
                <li>Open the downloaded file from your browser bar or <strong>Files → Downloads</strong>.</li>
                <li>If prompted, allow installation from your browser in Settings.</li>
                <li>Tap <strong>Install</strong>, open <strong>Ghuba</strong>, and start browsing right away.</li>
              </ol>
            </div>

            <div className="rounded-2xl border border-slate-200 p-5">
              <h2 className="text-base font-bold text-slate-900">Why Shop on Ghuba</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
                <li><strong>M-Pesa Escrow Protection:</strong> Your payment is held safely until you receive your order.</li>
                <li><strong>Data-Friendly Reels:</strong> Watch real product videos smoothly even on mobile data.</li>
                <li><strong>Browse Freely:</strong> Explore stores and listings immediately without forced sign-in.</li>
                <li><strong>Sell or Deliver:</strong> Open a store with 10 free slots or earn daily as a Ghuba Rider.</li>
              </ul>
            </div>
          </div>

          <div className="mt-8 border-t border-slate-200 pt-6">
            <div className="flex flex-wrap gap-5 text-xs">
              <Link href="/ghuba/productlist" className="font-semibold text-teal-700 hover:underline">
                Browse Ghuba on Web →
              </Link>
              <Link href="/ghuba/seller" className="font-semibold text-teal-700 hover:underline">
                Seller Portal →
              </Link>
              <Link href="/ghuba/rider/join" className="font-semibold text-teal-700 hover:underline">
                Become a Rider →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
