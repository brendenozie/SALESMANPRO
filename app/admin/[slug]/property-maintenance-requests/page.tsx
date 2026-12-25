import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";
import { assignableStaff, listTickets } from "@/lib/properties/maintenance";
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

  const access = await resolveAuthorizationContext(session?.user as any, companyId);
  const canManage = hasAnyPermission(access, ["property.manage"]);
  const userId = access?.userId || null;
  const [initialTickets, rooms, staff] = await Promise.all([
    listTickets(companyId, { access: access || undefined, id: userId }),
    canManage
      ? prisma.hostelRoom.findMany({ where: { block: { companyId } }, select: { id: true, roomNumber: true, block: { select: { name: true } } }, orderBy: { roomNumber: "asc" }, take: 500 })
      : [],
    canManage ? assignableStaff(companyId) : [],
  ]);

  return (
    <MaintenancePageClient
      initialTickets={JSON.parse(JSON.stringify(initialTickets))}
      rooms={JSON.parse(JSON.stringify(rooms))}
      staff={staff}
      canManage={canManage}
      userId={userId}
    />
  );
}
