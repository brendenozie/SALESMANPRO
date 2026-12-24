import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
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

  const [unassigned, rooms] = await Promise.all([
    prisma.hostelMember
      .findMany({
        where: {
          companyId,
          status: "ACTIVE",
          allocations: { none: { status: "ACTIVE" } },
        },
        include: {
          student: { select: { firstName: true, lastName: true } },
          educator: { include: { user: { select: { name: true } } } },
          consumer: { include: { user: { select: { name: true } } } },
        },
        take: 200,
      })
      .catch(() => []),
    prisma.hostelRoom
      .findMany({
        where: { block: { companyId } },
        include: {
          block: { select: { name: true } },
          allocations: { where: { status: "ACTIVE" }, select: { id: true } },
        },
        orderBy: { roomNumber: "asc" },
        take: 200,
      })
      .catch(() => []),
  ]);

  return (
    <RoomAssignmentsClient
      initialUnassigned={JSON.parse(JSON.stringify(unassigned))}
      initialRooms={JSON.parse(JSON.stringify(rooms))}
      schoolId={companyId}
    />
  );
}
