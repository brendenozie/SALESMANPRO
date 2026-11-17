import React from "react";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import SubscriptionsClient from "./SubscriptionsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function MediaSubscriptionsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-400">Store not found</div>;
  }

  return (
    <SubscriptionsClient
      companyId={company.id}
      slug={company.slug || slug}
      currency={company.currency || "KES"}
    />
  );
}
