import React from "react";
import { notFound, redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import HealthQueueClient from "./HealthQueueClient";

export default async function HealthQueuePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getAuthSession();
  if (!session?.user) {
    redirect("/signin");
  }

  const company = await findCompanyCached(slug);
  if (!company) {
    notFound();
  }

  return <HealthQueueClient companyId={company.id} slug={company.slug} />;
}
