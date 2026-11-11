// app/admin/[slug]/analytics/page.tsx

import React from "react";
import { findCompanyCached } from "@/lib/company-fetcher";
import { getAuthSession } from "@/lib/auth";
import AnalyticsViewWrapper from "./AnalyticsViewWrapper";

export const metadata = {
  title: "Analytics & Performance | Admin",
  description: "Revenue, sales operations, and marketing funnel telemetry",
};

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ tab?: string }>;
}

export default async function AnalyticsPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const initialTab = resolvedSearchParams.tab === "funnel" ? "funnel" : "revenue";

  const session = await getAuthSession();

  // Safely resolve the company identifier used in AdminStoreLayout
  const identifier = slug || session?.user?.id || "";

  // Retrieve the memoized company data
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center text-slate-500">
        <p className="text-lg font-bold">Store or Company not found</p>
        <p className="text-sm">Could not resolve analytics tenant for "{slug}"</p>
      </div>
    );
  }

  const companyId = company.id;
  const currency = company.currency || "KES";

  return (
    <AnalyticsViewWrapper
      companyId={companyId}
      slug={slug}
      storeName={company.name}
      currency={currency}
      initialTab={initialTab}
    />
  );
}
