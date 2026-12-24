import React from "react";
import { notFound } from "next/navigation";
import { findCompanyCached } from "@/lib/company-fetcher";
import { getPublicClinic } from "@/lib/healthcare/publicClinic";
import HealthcareBookingClient from "./HealthcareBookingClient";

export default async function HealthcareBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ service?: string; serviceId?: string; doctorId?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const company = await findCompanyCached(slug);
  if (!company) notFound();
  const clinic = await getPublicClinic(company.id);

  return (
    <HealthcareBookingClient
      slug={company.slug}
      clinicName={company.name || "The clinic"}
      clinic={clinic}
      defaultServiceId={query.serviceId || clinic.services.find((s) => s.name === query.service)?.id}
      defaultDoctorId={query.doctorId}
    />
  );
}
