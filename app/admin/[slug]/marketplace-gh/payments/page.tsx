import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import React from "react";
import { notFound, redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { requirePlatformStaff } from "@/lib/auth/platformStaff";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import { getGhubaAdminMetrics } from "@/lib/payments/reportingService";
import GhubaPaymentsClient from "./GhubaPaymentsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function GhubaPaymentsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  if (!session?.user?.id) {
    redirect(
      "https://auth.salesmanpro.store/signin?callbackUrl=" +
        encodeURIComponent(`https://salesmanpro.store/admin/${slug}/marketplace-gh/payments`)
    );
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "marketplace-gh/payments");
  // Figures of the whole marketplace. A store sees its own under Payments.
  await requirePlatformStaff(session.user as any);

  const initialMetrics = await getGhubaAdminMetrics({ period: "30days" });

  return (
    <GhubaPaymentsClient
      slug={slug}
      initialMetrics={initialMetrics}
    />
  );
}
