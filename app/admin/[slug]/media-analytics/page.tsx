import React from "react";
import { notFound } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import AnalyticsClient from "./AnalyticsClient";

interface PageProps {
  params: Promise<{ slug?: string; adminSlug?: string }>;
}

export default async function AnalyticsPage({ params }: PageProps) {
  const resolvedParams = await params;
  const slug = resolvedParams.slug || resolvedParams.adminSlug || "";
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    notFound();
  }

  return (
    <AnalyticsClient
      companyId={company.id}
      currency={company.currency || "KES"}
      slug={company.slug || slug}
    />
  );
}
