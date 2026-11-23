import React from "react";
import Link from "next/link";
import { VERIFIED_CAPABILITY_CATALOG } from "@/lib/crm/capabilityCatalog";

export const metadata = {
  title: "Get Started with SalesmanPro — All-in-One Business Platform",
  description:
    "Launch your business website, online store, POS, M-Pesa & Paystack payments, bookings, and customer CRM in one connected workspace.",
};

interface GetStartedProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function GetStartedLandingPage({ searchParams }: GetStartedProps) {
  const params = await searchParams;
  const utmCampaign = typeof params.utm_campaign === "string" ? params.utm_campaign : "";
  const utmSource = typeof params.utm_source === "string" ? params.utm_source : "";
  const signupQuery = new URLSearchParams({
    ...(utmCampaign ? { utm_campaign: utmCampaign } : {}),
    ...(utmSource ? { utm_source: utmSource } : {}),
    ref: "get-started",
  }).toString();

  const operationalCaps = VERIFIED_CAPABILITY_CATALOG.filter(
    (c) => c.status === "OPERATIONAL"
  ).slice(0, 8);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      {/* Hero */}
      <section className="mx-auto max-w-6xl px-6 pt-20 pb-16 text-center">
        <div className="inline-flex items-center rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-1.5 text-xs font-semibold text-indigo-300">
          Built for Growing Businesses Across Kenya &amp; Beyond
        </div>
        <h1 className="mt-6 text-4xl sm:text-5xl font-bold tracking-tight text-white max-w-3xl mx-auto">
          Run your website, sales, payments, and customers from one workspace
        </h1>
        <p className="mt-5 text-base sm:text-lg text-slate-300 max-w-2xl mx-auto">
          SalesmanPro brings together your business website, online storefront, in-store POS,
          M-Pesa and card payments, bookings, CRM, and built-in AI assistant — tailored to your
          business category.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link
            href={`/signup?${signupQuery}`}
            className="rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 transition"
          >
            Create Your Free Account
          </Link>
          <Link
            href="/contact"
            className="rounded-xl border border-slate-700 bg-slate-900 px-6 py-3.5 text-sm font-semibold text-slate-200 hover:bg-slate-800 transition"
          >
            Request Guided Setup
          </Link>
        </div>
      </section>

      {/* Verified Capabilities Grid */}
      <section className="mx-auto max-w-6xl px-6 py-12">
        <h2 className="text-center text-2xl font-bold text-white">
          Everything your business needs — ready today
        </h2>
        <p className="mt-2 text-center text-sm text-slate-400">
          No disconnected apps or messy spreadsheets. Turn on the modules that match your business.
        </p>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {operationalCaps.map((cap) => (
            <div
              key={cap.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col justify-between"
            >
              <div>
                <h3 className="text-sm font-semibold text-white">{cap.name}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  {cap.marketingSummary}
                </p>
              </div>
              <div className="mt-4 text-[11px] font-medium text-emerald-400">
                Available in your workspace
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Supported Verticals */}
      <section className="mx-auto max-w-5xl px-6 py-12 text-center">
        <h2 className="text-xl font-bold text-white">Tailored for Your Business Type</h2>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5 text-xs">
          {[
            "Retail & E-commerce",
            "Restaurants & Food Delivery",
            "Salons & Barbershops",
            "Service Providers & Bookings",
            "Schools & Online Courses",
            "Real Estate & Property",
            "Clinics & Wellness",
            "Wholesale & Logistics",
          ].map((v) => (
            <span
              key={v}
              className="rounded-full border border-slate-800 bg-slate-900 px-4 py-2 text-slate-300"
            >
              {v}
            </span>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-4xl px-6 py-16 text-center">
        <div className="rounded-3xl border border-indigo-500/30 bg-indigo-950/30 p-10">
          <h2 className="text-2xl font-bold text-white">Ready to launch your workspace?</h2>
          <p className="mt-2 text-sm text-slate-300">
            Create your account in minutes or reply to our team for hands-on onboarding assistance.
          </p>
          <div className="mt-6">
            <Link
              href={`/signup?${signupQuery}`}
              className="inline-block rounded-xl bg-white px-6 py-3 text-sm font-bold text-slate-950 hover:bg-slate-100 transition"
            >
              Get Started Now
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
