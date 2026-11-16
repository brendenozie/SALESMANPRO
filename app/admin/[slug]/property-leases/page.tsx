import React from "react";
import { notFound } from "next/navigation";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import PropertyLeasesClient from "./PropertyLeasesClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PropertyLeasesPage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const company = await findCompanyCached(slug, "page");
  if (!company) return <div className="p-8 text-center text-slate-500">Company not found</div>;

  const [leases, owners, rooms, members] = await Promise.all([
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
        consumer: { select: { name: true, email: true } },
        student: { select: { firstName: true, lastName: true } },
      },
    }),
  ]);

  return (
    <PropertyLeasesClient
      companyId={company.id}
      currency={company.currency || "KES"}
      initialLeases={JSON.parse(JSON.stringify(leases))}
      initialOwners={JSON.parse(JSON.stringify(owners))}
      rooms={JSON.parse(JSON.stringify(rooms))}
      members={JSON.parse(JSON.stringify(members))}
    />
  );
}
