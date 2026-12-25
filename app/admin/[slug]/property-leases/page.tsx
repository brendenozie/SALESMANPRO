import React from "react";
import { notFound } from "next/navigation";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import { CONSUMER_CONTACT, flattenConsumer } from "@/lib/properties/tenants";
import PropertyLeasesClient from "./PropertyLeasesClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PropertyLeasesPage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const company = await findCompanyCached(slug, "page");
  if (!company) return <div className="p-8 text-center text-slate-500">Company not found</div>;
  await requireAdminPage(company, "property-leases");

  const [leases, owners, rooms, members, deposits, expenses, inspections] = await Promise.all([
    prisma.propertyLease.findMany({
      where: { companyId: company.id },
      include: { owner: { select: { id: true, name: true } }, deposits: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.propertyOwner.findMany({
      where: { companyId: company.id },
      orderBy: { name: "asc" },
    }),
    prisma.hostelRoom.findMany({
      where: { block: { companyId: company.id } },
      include: { block: { select: { name: true } } },
      orderBy: { roomNumber: "asc" },
    }),
    prisma.hostelMember.findMany({
      where: { companyId: company.id },
      include: {
        consumer: CONSUMER_CONTACT,
        student: { select: { firstName: true, lastName: true } },
      },
    }),
    prisma.propertyDeposit.findMany({
      where: { companyId: company.id },
      include: { lease: { select: { leaseNumber: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.propertyExpense.findMany({
      where: { companyId: company.id },
      include: { owner: { select: { name: true } } },
      orderBy: { incurredAt: "desc" },
    }),
    prisma.propertyInspection.findMany({
      where: { companyId: company.id },
      include: { lease: { select: { leaseNumber: true } } },
      orderBy: { scheduledDate: "desc" },
    }),
  ]);

  return (
    <PropertyLeasesClient
      companyId={company.id}
      currency={company.currency || "KES"}
      initialLeases={JSON.parse(JSON.stringify(leases))}
      initialOwners={JSON.parse(JSON.stringify(owners))}
      initialDeposits={JSON.parse(JSON.stringify(deposits))}
      initialExpenses={JSON.parse(JSON.stringify(expenses))}
      initialInspections={JSON.parse(JSON.stringify(inspections))}
      rooms={JSON.parse(JSON.stringify(rooms))}
      members={JSON.parse(JSON.stringify(members.map((m) => ({ ...m, consumer: flattenConsumer(m.consumer) }))))}
    />
  );
}
