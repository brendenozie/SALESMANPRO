import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import MaintenancePageClient from "./MaintenancePageClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function MaintenancePage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "property-maintenance-requests");

  const companyId = company.id;

  const [initialTickets, rooms] = await Promise.all([
    prisma.hostelMaintenanceRequest
      .findMany({
        where: { room: { block: { companyId } } },
        include: {
          room: { select: { id: true, roomNumber: true, block: { select: { name: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
      .catch(() => []),
    prisma.hostelRoom
      .findMany({
        where: { block: { companyId } },
        include: { block: { select: { name: true } } },
        orderBy: { roomNumber: "asc" },
        take: 200,
      })
      .catch(() => []),
  ]);

  return (
    <MaintenancePageClient
      initialTickets={JSON.parse(JSON.stringify(initialTickets))}
      rooms={JSON.parse(JSON.stringify(rooms))}
      companyId={companyId}
    />
  );
}
