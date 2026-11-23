import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Download Ghuba for Android | Kenya's Social Commerce Marketplace",
  description:
    "Download the official Ghuba Android app. Shop verified Kenyan stores with M-Pesa Escrow, watch commerce Reels in Data Saver mode, sell with 10 free slots, or deliver as a rider.",
};

export default function GhubaDownloadPage() {
  const version = process.env.GHUBA_APP_VERSION || "2.0.0";
  const releaseDate = process.env.GHUBA_APP_RELEASE_DATE || "2026-11-23";
  const arm64Size = process.env.GHUBA_APK_ARM64_SIZE || "82.5 MB";
  const sha256 =
    process.env.GHUBA_APK_ARM64_SHA256 ||
    "54f1a5f43bfdb0eb4d96f17f60de9f7c5222789e8b00abcbb4995caffd3feebb";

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
              href="/api/ghuba/download/latest?redirect=1&arch=arm64"
              className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-teal-800"
            >
              Download Ghuba APK (v{version} • {arm64Size})
            </a>
            <a
              href="/api/ghuba/download/latest?redirect=1&arch=universal"
              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Older 32-bit Android (Universal APK)
            </a>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-4 text-xs text-slate-600 sm:grid-cols-4">
            <div>
              <p className="font-semibold text-slate-900">Version</p>
              <p>v{version}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">Released</p>
              <p>{releaseDate}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">Compatibility</p>
              <p>Android 7.0+ (API 24)</p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">Package ID</p>
              <p className="truncate font-mono">ke.co.tulivuapps.ghuba</p>
            </div>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 p-5">
              <h2 className="text-base font-bold text-slate-900">How to Install on Android</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600">
                <li>Tap <strong>Download Ghuba APK</strong> above and wait for the file to finish downloading.</li>
                <li>Open the downloaded APK from your browser bar or <strong>Files → Downloads</strong>.</li>
                <li>If prompted, tap <strong>Settings → Allow from this source</strong> for your browser.</li>
                <li>Tap <strong>Install</strong>, then open <strong>Ghuba</strong> and start browsing immediately.</li>
              </ol>
            </div>

            <div className="rounded-2xl border border-slate-200 p-5">
              <h2 className="text-base font-bold text-slate-900">Security &amp; Authenticity</h2>
              <p className="mt-2 text-sm text-slate-600">
                Only download Ghuba from the official <strong>ghuba.shop</strong> domain. Every
                release is signed with the official Tulivu Apps release certificate.
              </p>
              <p className="mt-3 text-xs font-semibold text-slate-700">SHA-256 Checksum:</p>
              <p className="mt-1 break-all rounded-lg bg-slate-100 p-2 font-mono text-[11px] text-slate-700">
                {sha256}
              </p>
            </div>
          </div>

          <div className="mt-8 border-t border-slate-200 pt-6 text-sm text-slate-600">
            <p className="font-semibold text-slate-900">What&apos;s New in v{version}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Native 5-tab marketplace experience: Home, Explore, Reels, Orders, and Account.</li>
              <li>Single-active-player Commerce Reels with automatic 480p Data Saver on mobile data.</li>
              <li>M-Pesa Escrow STK Push checkout, Paystack, Cash on Delivery, and live tracking.</li>
              <li>Built-in Seller Hub (10 free slots + S3 uploads) and Rider Dispatch Mode.</li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-4 text-xs">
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
