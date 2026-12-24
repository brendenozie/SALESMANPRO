import React from "react";
import { notFound, redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { clinicPolicies } from "@/lib/healthcare/appointments";
import { hasOpeningHours, readOpeningHours, WEEK } from "@/lib/healthcare/openingHours";
import HealthSettingsClient, { HealthSettings } from "./HealthSettingsClient";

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
  await requireAdminPage(company, "health-settings");

  const companyDetails = await prisma.company.findUnique({
    where: { id: company.id },
    select: {
      id: true,
      name: true,
      address: true,
      contactEmail: true,
      contactPhone: true,
      openingHours: true,
      serviceBookingPolicies: true,
      PaymentSettings: { select: { mpesaShortcode: true } },
    },
  });

  const saved = readOpeningHours(companyDetails?.openingHours);
  const policies = clinicPolicies(companyDetails?.serviceBookingPolicies);
  // Before a clinic saves its hours, bookings follow the general opening time, so start the form from that.
  const none = !hasOpeningHours(saved);
  const hours = Object.fromEntries(
    WEEK.map((d, i) => {
      const day = saved[d];
      const times = day && day !== "closed" ? day : { open: policies.openTime, close: policies.closeTime };
      return [d, { isOpen: none ? !policies.closedDays.includes(i) : Boolean(day && day !== "closed"), ...times }];
    }),
  ) as HealthSettings["hours"];

  const initialSettings: HealthSettings = {
    clinicName: companyDetails?.name || company.name || "",
    clinicAddress: companyDetails?.address || "",
    clinicEmail: companyDetails?.contactEmail || "",
    contactPhone: companyDetails?.contactPhone || "",
    hours,
    booking: {
      confirmationMode: policies.confirmationMode,
      slotIntervalMinutes: policies.slotIntervalMinutes,
      minNoticeMinutes: policies.minNoticeMinutes,
      changeCutoffHours: policies.changeCutoffHours,
      allowCustomerCancel: policies.allowCustomerCancel,
      allowCustomerReschedule: policies.allowCustomerReschedule,
      closedDates: policies.closedDates,
    },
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
