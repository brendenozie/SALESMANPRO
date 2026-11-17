import React from "react";
import { notFound, redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import HealthSettingsClient from "./HealthSettingsClient";

export default async function HealthSettingsPage({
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

  const companyDetails = await prisma.company.findUnique({
    where: { id: company.id },
    select: {
      id: true,
      name: true,
      address: true,
      contactEmail: true,
      contactPhone: true,
      openingHours: true,
      AnalyticsConfig: { select: { isActive: true } },
      PaymentSettings: { select: { mpesaShortcode: true } },
    },
  });

  const initialSettings = {
    clinicName: companyDetails?.name || company.name || "",
    clinicAddress: companyDetails?.address || "",
    clinicEmail: companyDetails?.contactEmail || "",
    contactPhone: companyDetails?.contactPhone || "",
    openingHours:
      typeof companyDetails?.openingHours === "string"
        ? companyDetails.openingHours
        : companyDetails?.openingHours
          ? JSON.stringify(companyDetails.openingHours, null, 2)
          : "",
    notificationsEnabled: companyDetails?.AnalyticsConfig?.isActive || false,
    mpesaShortcode: companyDetails?.PaymentSettings?.mpesaShortcode || "",
  };

  return (
    <HealthSettingsClient
      companyId={company.id}
      slug={company.slug}
      initialSettings={initialSettings}
    />
  );
}
