import React from "react";
import PodcastsClient from "./PodcastsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PodcastsAdminPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || session?.user?.id || "", "page");
  if (!company) return <div>Company not found</div>;
  return <PodcastsClient companyId={company.id} slug={company.slug || slug} />;
}
