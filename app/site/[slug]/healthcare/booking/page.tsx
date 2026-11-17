import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { findCompanyCached } from "@/lib/company-fetcher";
import HealthcareBookingClient from "./HealthcareBookingClient";

export default async function HealthcareBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ service?: string; doctorId?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;

  const company = await findCompanyCached(slug);
  if (!company) {
    notFound();
  }

  const [services, doctors] = await Promise.all([
    prisma.service.findMany({
      where: { companyId: company.id, status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, description: true, price: true, duration: true },
    }),
    prisma.doctor.findMany({
      where: { companyId: company.id, status: "ACTIVE" },
      include: { User: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  return (
    <HealthcareBookingClient
      slug={company.slug}
      clinicName={company.name || "Clinic"}
      initialServices={services}
      initialDoctors={doctors.map((d) => ({
        id: d.id,
        name: d.User?.name || "Doctor",
        specialty: d.specialty || "General Practice",
      }))}
      defaultService={query.service}
      defaultDoctorId={query.doctorId}
    />
  );
}
