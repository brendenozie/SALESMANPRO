import React from "react";
import { notFound } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";
import { roomAssignments } from "@/lib/properties/roomAssignments";
import RoomAssignmentsClient from "./RoomAssignmentsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function RoomAssignmentsPage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "property-room-assignments");

  const companyId = company.id;

  const { unassigned, rooms } = await roomAssignments(companyId);
  const canManage = hasAnyPermission(await resolveAuthorizationContext(session?.user as any, companyId), ["property.manage"]);

  return (
    <RoomAssignmentsClient
      initialUnassigned={unassigned}
      initialRooms={rooms}
      companyId={companyId}
      canManage={canManage}
    />
  );
}
